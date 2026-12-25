package com.mandren.service;

import com.mandren.entity.PortalType;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public interface PortalService {

    record CreatePortalTokenRequest(
            PortalType portalType,
            Long partyId,
            String label,
            Integer validDays,
            Boolean sendEmail,
            String inviteEmail
    ) {
        public CreatePortalTokenRequest(PortalType portalType, Long partyId, String label, Integer validDays) {
            this(portalType, partyId, label, validDays, false, null);
        }
    }

    record PortalTokenCreatedResponse(
            Long id,
            PortalType portalType,
            Long partyId,
            String partyName,
            String label,
            String rawToken,
            String portalPath,
            LocalDateTime expiresAt
    ) {}

    record PortalTokenSummary(
            Long id,
            PortalType portalType,
            Long partyId,
            String partyName,
            String label,
            LocalDateTime expiresAt,
            boolean revoked
    ) {}

    PortalTokenCreatedResponse createToken(Long orgId, CreatePortalTokenRequest request);

    List<PortalTokenSummary> listTokens(Long orgId);

    void revokeToken(Long orgId, Long tokenId);

    Map<String, Object> getVendorDashboard(String rawToken);

    Map<String, Object> getCustomerDashboard(String rawToken);

    Map<String, Object> respondToQuotation(String rawToken, Long quotationId, boolean accept);

    byte[] downloadCustomerInvoicePdf(String rawToken, Long invoiceId);
}
