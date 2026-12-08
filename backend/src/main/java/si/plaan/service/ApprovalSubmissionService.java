package si.plaan.service;

import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.ApprovalRequest;

import java.math.BigDecimal;
import java.util.Map;
import java.util.Optional;

public interface ApprovalSubmissionService {

    boolean requiresApproval(Long orgId, ApprovalEntityType entityType, BigDecimal amount, Map<String, Object> customFields);

    Optional<ApprovalRequest> submitIfRequired(
            Long orgId,
            ApprovalEntityType entityType,
            Long entityId,
            String entityCode,
            String summary,
            BigDecimal amount,
            Map<String, Object> customFields);
}
