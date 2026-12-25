package com.mandren.service.impl;

import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.service.PortalService;
import com.mandren.service.SalesInvoiceService;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.*;

@Service
@RequiredArgsConstructor
public class PortalServiceImpl implements PortalService {

    private static final SecureRandom RANDOM = new SecureRandom();

    private final PortalAccessTokenRepository tokenRepository;
    private final OrganizationRepository organizationRepository;
    private final SupplierRepository supplierRepository;
    private final CustomerRepository customerRepository;
    private final PurchaseOrderRepository purchaseOrderRepository;
    private final SupplierRfqRepository supplierRfqRepository;
    private final QuotationRepository quotationRepository;
    private final SalesOrderRepository salesOrderRepository;
    private final DispatchOrderRepository dispatchOrderRepository;
    private final SalesInvoiceRepository salesInvoiceRepository;
    private final SalesInvoiceService salesInvoiceService;
    private final ObjectProvider<com.mandren.service.ResendEmailClient> resendEmailClient;

    @Override
    @Transactional
    public PortalTokenCreatedResponse createToken(Long orgId, CreatePortalTokenRequest request) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        if (request == null || request.portalType() == null || request.partyId() == null) {
            throw new IllegalArgumentException("portalType and partyId are required");
        }
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found"));

        Supplier supplier = null;
        Customer customer = null;
        String partyName;
        if (request.portalType() == PortalType.VENDOR) {
            if (!org.isActive()) {
                throw new AccessDeniedException("Organization is inactive");
            }
            supplier = supplierRepository.findByIdAndOrganizationId(request.partyId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Supplier not found"));
            if (!supplier.isActive()) {
                throw new AccessDeniedException("Supplier is inactive");
            }
            partyName = supplier.getName();
        } else {
            if (!org.isActive()) {
                throw new AccessDeniedException("Organization is inactive");
            }
            customer = customerRepository.findByIdAndOrganizationId(request.partyId(), orgId)
                    .orElseThrow(() -> new ResourceNotFoundException("Customer not found"));
            if (!customer.isActive()) {
                throw new AccessDeniedException("Customer is inactive");
            }
            partyName = customer.getName();
        }

        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        int days = request.validDays() != null && request.validDays() > 0 ? Math.min(request.validDays(), 365) : 30;
        LocalDateTime expiresAt = LocalDateTime.now().plusDays(days);

        PortalAccessToken saved = tokenRepository.save(PortalAccessToken.builder()
                .organization(org)
                .portalType(request.portalType())
                .supplier(supplier)
                .customer(customer)
                .tokenHash(sha256Hex(rawToken))
                .label(request.label())
                .expiresAt(expiresAt)
                .revoked(false)
                .build());

        String path = (request.portalType() == PortalType.VENDOR ? "/portal/vendor?token=" : "/portal/customer?token=") + rawToken;
        if (Boolean.TRUE.equals(request.sendEmail())) {
            com.mandren.service.ResendEmailClient resend = resendEmailClient.getIfAvailable();
            if (resend == null || !resend.isConfigured()) {
                throw new IllegalStateException("Resend email is not configured (set RESEND_API_KEY and MAIL_FROM).");
            }
            String targetEmail = request.inviteEmail() != null && !request.inviteEmail().isBlank()
                    ? request.inviteEmail().trim()
                    : (supplier != null ? supplier.getEmail() : customer.getEmail());
            if (targetEmail == null || targetEmail.isBlank()) {
                throw new IllegalArgumentException("Recipient email is required to send a portal invitation.");
            }
            resend.sendPortalInvite(targetEmail.trim(), partyName, request.portalType(), rawToken, expiresAt);
        }
        return new PortalTokenCreatedResponse(
                saved.getId(), saved.getPortalType(), request.partyId(), partyName,
                saved.getLabel(), rawToken, path, saved.getExpiresAt()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public List<PortalTokenSummary> listTokens(Long orgId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        return tokenRepository.findByOrganizationIdOrderByCreatedAtDesc(orgId).stream()
                .map(t -> new PortalTokenSummary(
                        t.getId(),
                        t.getPortalType(),
                        t.getPortalType() == PortalType.VENDOR ? t.getSupplier().getId() : t.getCustomer().getId(),
                        t.getPortalType() == PortalType.VENDOR ? t.getSupplier().getName() : t.getCustomer().getName(),
                        t.getLabel(),
                        t.getExpiresAt(),
                        t.isRevoked()
                ))
                .toList();
    }

    @Override
    @Transactional
    public void revokeToken(Long orgId, Long tokenId) {
        if (orgId == null) throw new AccessDeniedException("Organization context required");
        PortalAccessToken token = tokenRepository.findByIdAndOrganizationId(tokenId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Portal token not found"));
        token.setRevoked(true);
        tokenRepository.save(token);
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getVendorDashboard(String rawToken) {
        PortalAccessToken token = resolveToken(rawToken, PortalType.VENDOR);
        Long orgId = token.getOrganization().getId();
        Long supplierId = token.getSupplier().getId();

        List<Map<String, Object>> pos = purchaseOrderRepository.findByOrganizationIdAndSupplierId(orgId, supplierId).stream()
                .map(po -> Map.<String, Object>of(
                        "id", po.getId(),
                        "orderNumber", po.getPoNumber(),
                        "orderDate", po.getOrderDate().toString(),
                        "status", po.getStatus().name(),
                        "totalAmount", po.getTotalAmount()
                ))
                .toList();

        List<Map<String, Object>> rfqs = supplierRfqRepository.findByOrganizationIdOrderByCreatedAtDescIdDesc(orgId).stream()
                .filter(r -> r.getVendors().stream().anyMatch(v -> v.getSupplier().getId().equals(supplierId)))
                .map(r -> Map.<String, Object>of(
                        "id", r.getId(),
                        "rfqNumber", r.getRfqNumber(),
                        "status", r.getStatus().name(),
                        "dueDate", r.getResponseDeadline() != null ? r.getResponseDeadline().toString() : ""
                ))
                .toList();

        return Map.of(
                "organizationName", token.getOrganization().getName(),
                "supplierName", token.getSupplier().getName(),
                "supplierCode", token.getSupplier().getSupplierCode(),
                "purchaseOrders", pos,
                "rfqs", rfqs
        );
    }

    @Override
    @Transactional(readOnly = true)
    public Map<String, Object> getCustomerDashboard(String rawToken) {
        PortalAccessToken token = resolveToken(rawToken, PortalType.CUSTOMER);
        Long orgId = token.getOrganization().getId();
        Long customerId = token.getCustomer().getId();

        List<Map<String, Object>> quotations = quotationRepository.findByOrganizationIdAndCustomerId(orgId, customerId).stream()
                .map(q -> Map.<String, Object>of(
                        "id", q.getId(),
                        "quotationNumber", q.getQuoteNumber(),
                        "quotationDate", q.getQuoteDate() != null ? q.getQuoteDate().toString() : "",
                        "status", q.getStatus().name(),
                        "totalAmount", q.getTotalAmount() != null ? q.getTotalAmount() : 0
                ))
                .toList();

        List<Map<String, Object>> orders = salesOrderRepository.findByOrganizationIdAndCustomerId(orgId, customerId).stream()
                .map(so -> Map.<String, Object>of(
                        "id", so.getId(),
                        "orderNumber", so.getOrderNumber(),
                        "orderDate", so.getOrderDate().toString(),
                        "status", so.getStatus().name(),
                        "totalAmount", so.getTotalAmount()
                ))
                .toList();

        List<Map<String, Object>> dispatches = dispatchOrderRepository.findByOrganizationIdAndCustomerId(orgId, customerId).stream()
                .map(d -> Map.<String, Object>of(
                        "id", d.getId(),
                        "dispatchNumber", d.getDispatchNumber(),
                        "dispatchDate", d.getDispatchDate().toString(),
                        "status", d.getStatus().name(),
                        "vehicleNumber", d.getVehicleNumber() != null ? d.getVehicleNumber() : "",
                        "ewayBillNumber", d.getEwayBillNumber() != null ? d.getEwayBillNumber() : ""
                ))
                .toList();

        List<Map<String, Object>> invoices = salesInvoiceRepository
                .findByOrganizationIdAndCustomerIdAndStatus(orgId, customerId, SalesInvoiceStatus.POSTED).stream()
                .map(inv -> Map.<String, Object>of(
                        "id", inv.getId(),
                        "invoiceNumber", inv.getInvoiceNumber(),
                        "invoiceDate", inv.getInvoiceDate().toString(),
                        "totalAmount", inv.getTotalAmount(),
                        "outstandingAmount", inv.getOutstandingAmount(),
                        "einvoiceStatus", inv.getEinvoiceStatus() != null ? inv.getEinvoiceStatus().name() : "NONE"
                ))
                .toList();

        return Map.of(
                "organizationName", token.getOrganization().getName(),
                "customerName", token.getCustomer().getName(),
                "customerCode", token.getCustomer().getCustomerCode(),
                "quotations", quotations,
                "salesOrders", orders,
                "dispatches", dispatches,
                "invoices", invoices
        );
    }

    @Override
    @Transactional
    public Map<String, Object> respondToQuotation(String rawToken, Long quotationId, boolean accept) {
        PortalAccessToken token = resolveToken(rawToken, PortalType.CUSTOMER);
        Long orgId = token.getOrganization().getId();
        Long customerId = token.getCustomer().getId();

        Quotation q = quotationRepository.findByIdAndOrganizationId(quotationId, orgId)
                .orElseThrow(() -> new AccessDeniedException("Quotation not accessible"));
        if (q.getCustomer() == null || !q.getCustomer().getId().equals(customerId)) {
            throw new AccessDeniedException("Cross-customer access denied");
        }
        if (q.getStatus() != QuotationStatus.SENT) {
            throw new IllegalArgumentException("Only sent quotations can be accepted or rejected");
        }
        q.setStatus(accept ? QuotationStatus.ACCEPTED : QuotationStatus.REJECTED);
        quotationRepository.save(q);
        return Map.of("id", q.getId(), "status", q.getStatus().name());
    }

    @Override
    @Transactional(readOnly = true)
    public byte[] downloadCustomerInvoicePdf(String rawToken, Long invoiceId) {
        PortalAccessToken token = resolveToken(rawToken, PortalType.CUSTOMER);
        Long orgId = token.getOrganization().getId();
        Long customerId = token.getCustomer().getId();

        SalesInvoice inv = salesInvoiceRepository.findByIdAndOrganizationId(invoiceId, orgId)
                .orElseThrow(() -> new AccessDeniedException("Invoice not accessible"));
        if (inv.getCustomer() == null || !inv.getCustomer().getId().equals(customerId)) {
            throw new AccessDeniedException("Cross-customer invoice access denied");
        }
        if (inv.getStatus() != SalesInvoiceStatus.POSTED) {
            throw new AccessDeniedException("Only posted invoices are available in the customer portal");
        }
        return salesInvoiceService.generateInvoicePdf(orgId, invoiceId);
    }

    private PortalAccessToken resolveToken(String rawToken, PortalType expectedType) {
        if (rawToken == null || rawToken.isBlank()) {
            throw new AccessDeniedException("Portal token is required");
        }
        PortalAccessToken token = tokenRepository.findByTokenHash(sha256Hex(rawToken.trim()))
                .orElseThrow(() -> new AccessDeniedException("Invalid portal token"));
        if (token.isRevoked() || token.getExpiresAt().isBefore(LocalDateTime.now())) {
            throw new AccessDeniedException("Portal token is expired or revoked");
        }
        if (token.getPortalType() != expectedType) {
            throw new AccessDeniedException("Portal token scope mismatch");
        }
        if (token.getOrganization() == null || !token.getOrganization().isActive()) {
            throw new AccessDeniedException("Organization is inactive");
        }
        if (expectedType == PortalType.VENDOR && (token.getSupplier() == null || !token.getSupplier().isActive())) {
            throw new AccessDeniedException("Supplier is inactive");
        }
        if (expectedType == PortalType.CUSTOMER && (token.getCustomer() == null || !token.getCustomer().isActive())) {
            throw new AccessDeniedException("Customer is inactive");
        }
        return token;
    }

    private static String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(input.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }
}
