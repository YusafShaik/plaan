package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.*;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.PurchaseOrderRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.AiCopilotService;
import com.mandren.service.OrganizationConfigService;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

@Service
@RequiredArgsConstructor
public class AiCopilotServiceImpl implements AiCopilotService {

    private static final Pattern PRODUCTION_TOPIC =
            Pattern.compile("\\b(mos?|production|scrap|costs?|costing|margins?)\\b");
    private static final Pattern PROCUREMENT_TOPIC =
            Pattern.compile("\\b(suppliers?|vendors?|pos?|purchase|delivery|deliveries|lead)\\b");

    private final ProductionOrderRepository productionOrderRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final OrganizationConfigService organizationConfigService;

    @Override
    @Transactional(readOnly = true)
    public CopilotAnswer query(Long orgId, String question) {
        requireOrg(orgId);
        String q = question != null ? question.trim() : "";
        String lower = q.toLowerCase(Locale.ROOT);
        LocalDate today = LocalDate.now();

        if (PRODUCTION_TOPIC.matcher(lower).find()) {
            requireDomainAccess(orgId, "MANUFACTURING", "MO_VIEW");
            List<ProductionOrder> mos = productionOrderRepository.findByOrganizationId(orgId);
            List<CitedRecord> cited = new ArrayList<>();
            for (ProductionOrder mo : mos) {
                BigDecimal qty = mo.getProductionQuantity() != null ? mo.getProductionQuantity() : BigDecimal.ZERO;
                BigDecimal scrap = mo.getScrapQuantity() != null ? mo.getScrapQuantity() : BigDecimal.ZERO;
                BigDecimal scrapPct = qty.signum() > 0
                        ? scrap.multiply(BigDecimal.valueOf(100)).divide(qty, 1, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO;
                if (scrapPct.compareTo(BigDecimal.valueOf(5)) > 0 || mo.getStatus() == ProductionOrderStatus.IN_PROGRESS) {
                    cited.add(new CitedRecord(
                            "PRODUCTION_ORDER",
                            mo.getOrderNumber(),
                            scrapPct + "% scrap",
                            mo.getProduct().getName() + " · Status: " + mo.getStatus().name(),
                            "manufacturing"
                    ));
                }
            }
            String summary = mos.isEmpty()
                    ? "No production orders found for your organization."
                    : "Reviewed " + mos.size() + " production order(s); found " + cited.size() + " active or high-scrap order(s).";
            return new CopilotAnswer(q, summary, cited.stream().limit(10).toList());
        }

        if (PROCUREMENT_TOPIC.matcher(lower).find()) {
            requireDomainAccess(orgId, "PROCUREMENT", "PO_VIEW");
            List<PurchaseOrder> overduePos = purchaseOrderRepository
                    .findByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.ISSUED).stream()
                    .filter(po -> po.getExpectedDeliveryDate() != null
                            && po.getExpectedDeliveryDate().isBefore(today))
                    .toList();
            List<CitedRecord> cited = overduePos.stream()
                    .map(po -> new CitedRecord(
                            "PURCHASE_ORDER",
                            po.getPoNumber(),
                            "Due " + po.getExpectedDeliveryDate(),
                            po.getSupplier().getName() + " · Total " + po.getTotalAmount(),
                            "procurement"
                    ))
                    .limit(10)
                    .toList();
            String summary = overduePos.isEmpty()
                    ? "All issued purchase orders are within their expected delivery dates."
                    : "Found " + overduePos.size() + " overdue purchase order(s) indicating supplier lead-time drift.";
            return new CopilotAnswer(q, summary, cited);
        }

        if (lower.contains("invoice") || lower.contains("overdue") || lower.contains("receivable") || lower.contains("cash") || lower.contains("unpaid")) {
            requireDomainAccess(orgId, "FINANCE", "FINANCE_VIEW");
            List<SalesInvoice> unpaid = salesInvoiceRepository
                    .findByOrganizationIdAndStatus(orgId, SalesInvoiceStatus.POSTED).stream()
                    .filter(inv -> inv.getOutstandingAmount() != null
                            && inv.getOutstandingAmount().signum() > 0)
                    .toList();
            BigDecimal totalOutstanding = unpaid.stream()
                    .map(SalesInvoice::getOutstandingAmount)
                    .reduce(BigDecimal.ZERO, BigDecimal::add);
            List<CitedRecord> cited = unpaid.stream()
                    .map(inv -> new CitedRecord(
                            "SALES_INVOICE",
                            inv.getInvoiceNumber(),
                            "Due " + inv.getOutstandingAmount(),
                            inv.getCustomer().getName() + (inv.getPaymentDueDate() != null ? " · Due " + inv.getPaymentDueDate() : ""),
                            "finance"
                    ))
                    .limit(10)
                    .toList();
            String summary = "Found " + unpaid.size() + " unpaid posted invoice(s) totaling " + totalOutstanding + " outstanding.";
            return new CopilotAnswer(q, summary, cited);
        }

        // Default executive brief backed by live anomaly scan
        List<AnomalyAlert> alerts = detectAnomalies(orgId);
        List<CitedRecord> cited = alerts.stream()
                .map(a -> new CitedRecord(a.category(), a.reference(), a.severity(), a.title() + " — " + a.detail(), a.navTab()))
                .limit(10)
                .toList();
        String summary = alerts.isEmpty()
                ? "Operations look healthy — no active margin, scrap, lead-time, or overdue AR anomalies detected."
                : "Detected " + alerts.size() + " active operational exception(s) across manufacturing, procurement, and receivables.";
        return new CopilotAnswer(q, summary, cited);
    }

    @Override
    @Transactional(readOnly = true)
    public List<AnomalyAlert> detectAnomalies(Long orgId) {
        requireOrg(orgId);
        LocalDate today = LocalDate.now();
        List<AnomalyAlert> alerts = new ArrayList<>();

        // 1. Scrap rate spikes (>5% of planned qty)
        if (hasDomainAccess(orgId, "MANUFACTURING", "MO_VIEW")) {
        productionOrderRepository.findByOrganizationId(orgId).forEach(mo -> {
                    BigDecimal qty = mo.getProductionQuantity() != null ? mo.getProductionQuantity() : BigDecimal.ZERO;
                    BigDecimal scrap = mo.getScrapQuantity() != null ? mo.getScrapQuantity() : BigDecimal.ZERO;
                    if (qty.signum() > 0 && scrap.signum() > 0) {
                        BigDecimal pct = scrap.multiply(BigDecimal.valueOf(100)).divide(qty, 1, RoundingMode.HALF_UP);
                        if (pct.compareTo(BigDecimal.valueOf(5)) > 0) {
                            alerts.add(new AnomalyAlert(
                                    "SCRAP-" + mo.getId(),
                                    "SCRAP_SPIKE",
                                    pct.compareTo(BigDecimal.valueOf(15)) > 0 ? "HIGH" : "MEDIUM",
                                    "Abnormal scrap on " + mo.getOrderNumber(),
                                    "Scrap rate is " + pct + "% (" + scrap + " / " + qty + ") for " + mo.getProduct().getName(),
                                    mo.getOrderNumber(),
                                    "manufacturing"
                            ));
                        }
                    }
                });
        }

        // 2. Supplier lead-time drift (overdue issued POs)
        if (hasDomainAccess(orgId, "PROCUREMENT", "PO_VIEW")) {
        purchaseOrderRepository.findByOrganizationIdAndStatus(orgId, PurchaseOrderStatus.ISSUED).stream()
                .filter(po -> po.getExpectedDeliveryDate() != null
                        && po.getExpectedDeliveryDate().isBefore(today))
                .forEach(po -> alerts.add(new AnomalyAlert(
                        "LEAD-" + po.getId(),
                        "LEAD_TIME_DRIFT",
                        "HIGH",
                        "Overdue PO " + po.getPoNumber(),
                        "Supplier " + po.getSupplier().getName() + " missed expected delivery date " + po.getExpectedDeliveryDate(),
                        po.getPoNumber(),
                        "procurement"
                )));
        }

        // 3. Overdue AR / cash-flow risk
        if (hasDomainAccess(orgId, "FINANCE", "FINANCE_VIEW")) {
        salesInvoiceRepository.findByOrganizationIdAndStatus(orgId, SalesInvoiceStatus.POSTED).stream()
                .filter(inv -> inv.getOutstandingAmount() != null && inv.getOutstandingAmount().signum() > 0
                        && inv.getPaymentDueDate() != null && inv.getPaymentDueDate().isBefore(today))
                .forEach(inv -> alerts.add(new AnomalyAlert(
                        "AR-" + inv.getId(),
                        "MARGIN_EROSION",
                        "MEDIUM",
                        "Overdue invoice " + inv.getInvoiceNumber(),
                        inv.getCustomer().getName() + " owes " + inv.getOutstandingAmount() + " (due " + inv.getPaymentDueDate() + ")",
                        inv.getInvoiceNumber(),
                        "finance"
                )));
        }

        return alerts;
    }

    private boolean hasDomainAccess(Long orgId, String moduleKey, String permission) {
        if (!organizationConfigService.isModuleEnabled(orgId, moduleKey)) {
            return false;
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails details)) {
            return false;
        }
        if (details.getAllowedModules() != null && !details.getAllowedModules().contains(moduleKey)) {
            return false;
        }
        return details.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals(permission));
    }

    private void requireDomainAccess(Long orgId, String moduleKey, String permission) {
        if (!hasDomainAccess(orgId, moduleKey, permission)) {
            throw new AccessDeniedException("Access denied for module " + moduleKey + " (" + permission + ")");
        }
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
