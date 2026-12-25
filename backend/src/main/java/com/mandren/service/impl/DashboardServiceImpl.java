package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.response.CustomerOutstandingReportResponse;
import com.mandren.dto.response.DashboardAttentionResponse;
import com.mandren.dto.response.DashboardEquipmentStatusResponse;
import com.mandren.dto.response.DashboardMetricsResponse;
import com.mandren.dto.response.DashboardOverviewResponse;
import com.mandren.dto.response.DashboardOverviewResponse.InvoiceDay;
import com.mandren.dto.response.DashboardProductionOrdersResponse;
import com.mandren.dto.response.DashboardTrendMonthResponse;
import com.mandren.dto.response.DueOverdueMaintenanceReportResponse;
import com.mandren.dto.response.InspectionSummaryReportResponse;
import com.mandren.dto.response.PendingDispatchReportResponse;
import com.mandren.dto.response.PendingPurchaseOrderReportResponse;
import com.mandren.dto.response.ProductionOrderAvailabilityResponse;
import com.mandren.dto.response.SupplierOutstandingReportResponse;
import com.mandren.entity.DeliveryScheduleStatus;
import com.mandren.entity.EquipmentOperationalStatus;
import com.mandren.entity.EquipmentRecordStatus;
import com.mandren.entity.Organization;
import com.mandren.entity.ProductionOrder;
import com.mandren.entity.ProductionOrderStatus;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.EquipmentRepository;
import com.mandren.repository.OrganizationRepository;
import com.mandren.repository.ProductionOrderRepository;
import com.mandren.repository.PurchaseInvoiceRepository;
import com.mandren.repository.SalesInvoiceRepository;
import com.mandren.service.CustomerOutstandingReportService;
import com.mandren.service.DashboardService;
import com.mandren.service.DueOverdueMaintenanceReportService;
import com.mandren.service.InspectionSummaryReportService;
import com.mandren.service.PendingDispatchReportService;
import com.mandren.service.PendingPurchaseOrderReportService;
import com.mandren.service.ProductionOrderService;
import com.mandren.service.SupplierOutstandingReportService;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.YearMonth;
import java.time.ZoneId;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

@Service
@RequiredArgsConstructor
public class DashboardServiceImpl implements DashboardService {

    private static final PageRequest SUMMARY_PAGE = PageRequest.of(0, 1);

    private final OrganizationRepository organizationRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final ProductionOrderRepository productionOrderRepository;
    private final EquipmentRepository equipmentRepository;
    private final com.mandren.repository.StockMovementRepository stockMovementRepository;
    private final CustomerOutstandingReportService customerOutstandingReportService;
    private final SupplierOutstandingReportService supplierOutstandingReportService;
    private final PendingPurchaseOrderReportService pendingPurchaseOrderReportService;
    private final PendingDispatchReportService pendingDispatchReportService;
    private final DueOverdueMaintenanceReportService dueOverdueMaintenanceReportService;
    private final InspectionSummaryReportService inspectionSummaryReportService;
    private final ProductionOrderService productionOrderService;

    @Override
    @Transactional(readOnly = true)
    public DashboardOverviewResponse getOverview(Long orgId) {
        Organization org = requireOrg(orgId);
        ZoneId zone = resolveOrgZone(org);
        LocalDate today = LocalDate.now(zone);
        LocalDate monthStart = today.withDayOfMonth(1);
        YearMonth currentMonth = YearMonth.from(today);

        BigDecimal salesInvoiced = nz(salesInvoiceRepository.sumPostedTotalBetween(orgId, monthStart, today));
        BigDecimal purchasesInvoiced = nz(purchaseInvoiceRepository.sumPostedTotalBetween(orgId, monthStart, today));

        CustomerOutstandingReportResponse customerOutstanding =
                customerOutstandingReportService.getReport(
                        orgId, null, null, null, null, null, null, null, SUMMARY_PAGE);
        SupplierOutstandingReportResponse supplierOutstanding =
                supplierOutstandingReportService.getReport(
                        orgId, null, null, null, null, null, null, null, SUMMARY_PAGE);

        DashboardMetricsResponse metrics = new DashboardMetricsResponse(
                salesInvoiced,
                purchasesInvoiced,
                nz(customerOutstanding.summary().totalReceivable()),
                nz(supplierOutstanding.summary().totalOutstanding())
        );

        List<DashboardTrendMonthResponse> trend = buildTrend(orgId, currentMonth);

        DashboardProductionOrdersResponse productionOrders = new DashboardProductionOrdersResponse(
                productionOrderRepository.countByOrganizationIdAndStatus(orgId, ProductionOrderStatus.RELEASED),
                productionOrderRepository.countByOrganizationIdAndStatus(orgId, ProductionOrderStatus.IN_PROGRESS),
                productionOrderRepository.countByOrganizationIdAndStatus(orgId, ProductionOrderStatus.COMPLETED),
                productionOrderRepository.countByOrganizationIdAndStatus(orgId, ProductionOrderStatus.CLOSED)
        );

        long operational = equipmentRepository.countByOrganizationIdAndRecordStatusAndOperationalStatus(
                orgId, EquipmentRecordStatus.ACTIVE, EquipmentOperationalStatus.OPERATIONAL);
        long breakdown = equipmentRepository.countByOrganizationIdAndRecordStatusAndOperationalStatus(
                orgId, EquipmentRecordStatus.ACTIVE, EquipmentOperationalStatus.BREAKDOWN);
        long underMaintenance = equipmentRepository.countByOrganizationIdAndRecordStatusAndOperationalStatus(
                orgId, EquipmentRecordStatus.ACTIVE, EquipmentOperationalStatus.UNDER_MAINTENANCE);
        long activeMachines = equipmentRepository.countByOrganizationIdAndRecordStatus(
                orgId, EquipmentRecordStatus.ACTIVE);

        DashboardEquipmentStatusResponse equipmentStatus = new DashboardEquipmentStatusResponse(
                breakdown, operational, underMaintenance, activeMachines);

        DashboardAttentionResponse attention = buildAttention(orgId, breakdown);

        String periodLabel = today.getMonth().getDisplayName(TextStyle.FULL, Locale.ENGLISH)
                + " " + today.getYear();

        return new DashboardOverviewResponse(
                org.getBaseCurrency() != null ? org.getBaseCurrency() : "INR",
                periodLabel,
                monthStart,
                today,
                metrics,
                trend,
                buildInvoiceActivity(orgId, today),
                productionOrders,
                equipmentStatus,
                attention
        );
    }

    private List<InvoiceDay> buildInvoiceActivity(Long orgId, LocalDate today) {
        LocalDate from = today.minusDays(365);
        Map<LocalDate, InvoiceDay> activity = new TreeMap<>();
        for (Object[] row : salesInvoiceRepository.sumPostedTotalGroupedByDay(orgId, from, today)) {
            LocalDate date = (LocalDate) row[0];
            activity.put(date, new InvoiceDay(date, nz((BigDecimal) row[1]), BigDecimal.ZERO));
        }
        for (Object[] row : purchaseInvoiceRepository.sumPostedTotalGroupedByDay(orgId, from, today)) {
            LocalDate date = (LocalDate) row[0];
            InvoiceDay sales = activity.get(date);
            activity.put(date, new InvoiceDay(date, sales == null ? BigDecimal.ZERO : sales.salesInvoiced(),
                    nz((BigDecimal) row[1])));
        }
        return List.copyOf(activity.values());
    }

    private DashboardAttentionResponse buildAttention(Long orgId, long equipmentBreakdowns) {
        PendingPurchaseOrderReportResponse pendingPos = pendingPurchaseOrderReportService.getReport(
                orgId, null, null, null, null, null, null, SUMMARY_PAGE);
        PendingDispatchReportResponse pendingDispatches = pendingDispatchReportService.getReport(
                orgId, null, null, null, null, null, null, null, SUMMARY_PAGE);
        DueOverdueMaintenanceReportResponse maintenance =
                dueOverdueMaintenanceReportService.getReport(
                        orgId, null, null, null, null, null, SUMMARY_PAGE);
        // All-time pending/draft inspections — not limited to current month.
        InspectionSummaryReportResponse inspections = inspectionSummaryReportService.getReport(
                orgId, null, null, null, null, null, null, SUMMARY_PAGE);

        CustomerOutstandingReportResponse overdueCustomerInvoices =
                customerOutstandingReportService.getReport(
                        orgId, null, null, null, null, null, null,
                        DeliveryScheduleStatus.OVERDUE, SUMMARY_PAGE);
        SupplierOutstandingReportResponse overdueSupplierInvoices =
                supplierOutstandingReportService.getReport(
                        orgId, null, null, null, null, null, null,
                        DeliveryScheduleStatus.OVERDUE, SUMMARY_PAGE);

        LocalDate expiryHorizon = LocalDate.now().plusDays(30);
        long lotsExpiringSoon = stockMovementRepository.aggregateStockOverview(orgId).stream()
                .filter(row -> row.expiryDate() != null && !row.expiryDate().isAfter(expiryHorizon))
                .filter(row -> row.onHandQuantity() != null && row.onHandQuantity().signum() > 0)
                .count();

        return new DashboardAttentionResponse(
                pendingPos.summary().overduePos(),
                pendingDispatches.summary().overdueOrders(),
                countMaterialShortages(orgId),
                inspections.summary().awaitingCompletion(),
                overdueCustomerInvoices.summary().outstandingInvoices(),
                overdueSupplierInvoices.summary().outstandingInvoices(),
                maintenance.summary().overdue(),
                equipmentBreakdowns,
                lotsExpiringSoon
        );
    }

    private long countMaterialShortages(Long orgId) {
        List<ProductionOrder> openOrders = productionOrderRepository.findByOrganizationIdAndStatusIn(
                orgId,
                EnumSet.of(ProductionOrderStatus.RELEASED, ProductionOrderStatus.IN_PROGRESS));
        long count = 0;
        for (ProductionOrder order : openOrders) {
            ProductionOrderAvailabilityResponse availability =
                    productionOrderService.checkMaterialAvailability(orgId, order.getId());
            if ("MATERIAL_SHORTAGE".equals(availability.getOverallAvailability())) {
                count++;
            }
        }
        return count;
    }

    private List<DashboardTrendMonthResponse> buildTrend(Long orgId, YearMonth currentMonth) {
        YearMonth startMonth = currentMonth.minusMonths(5);
        LocalDate from = startMonth.atDay(1);
        LocalDate to = currentMonth.atEndOfMonth();

        Map<String, BigDecimal> salesByMonth = toMonthMap(
                salesInvoiceRepository.sumPostedTotalGroupedByMonth(orgId, from, to));
        Map<String, BigDecimal> purchasesByMonth = toMonthMap(
                purchaseInvoiceRepository.sumPostedTotalGroupedByMonth(orgId, from, to));

        List<DashboardTrendMonthResponse> trend = new ArrayList<>(6);
        for (int i = 0; i < 6; i++) {
            YearMonth month = startMonth.plusMonths(i);
            String key = month.toString();
            String label = month.getMonth().getDisplayName(TextStyle.SHORT, Locale.ENGLISH);
            trend.add(new DashboardTrendMonthResponse(
                    key,
                    label,
                    salesByMonth.getOrDefault(key, BigDecimal.ZERO),
                    purchasesByMonth.getOrDefault(key, BigDecimal.ZERO)
            ));
        }
        return trend;
    }

    private static Map<String, BigDecimal> toMonthMap(List<Object[]> rows) {
        Map<String, BigDecimal> map = new HashMap<>();
        for (Object[] row : rows) {
            int year = ((Number) row[0]).intValue();
            int month = ((Number) row[1]).intValue();
            BigDecimal amount = row[2] instanceof BigDecimal bd ? bd : new BigDecimal(row[2].toString());
            map.put(YearMonth.of(year, month).toString(), nz(amount));
        }
        return map;
    }

    private ZoneId resolveOrgZone(Organization org) {
        if (org.getTimeZone() == null || org.getTimeZone().isBlank()) {
            return ZoneId.systemDefault();
        }
        try {
            return ZoneId.of(org.getTimeZone());
        } catch (Exception ex) {
            return ZoneId.systemDefault();
        }
    }

    private Organization requireOrg(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        return organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
    }

    private static BigDecimal nz(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }
}
