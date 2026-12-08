package si.plaan.service;

import si.plaan.dto.request.SaveApprovalRuleRequest;
import si.plaan.dto.response.ApprovalRequestResponse;
import si.plaan.dto.response.ApprovalRuleResponse;
import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.ApprovalRequestStatus;
import si.plaan.entity.Role;

import java.util.List;

public interface ApprovalService {

    List<ApprovalRuleResponse> getRules(Long orgId);

    ApprovalRuleResponse createRule(Long orgId, SaveApprovalRuleRequest request, boolean isPlatformAdmin);

    ApprovalRuleResponse updateRule(Long orgId, Long ruleId, SaveApprovalRuleRequest request, boolean isPlatformAdmin);

    void deleteRule(Long orgId, Long ruleId, boolean isPlatformAdmin);

    default List<ApprovalRequestResponse> getInbox(Long orgId, Long userId, Role role) {
        return getInbox(orgId, userId, role, null);
    }

    List<ApprovalRequestResponse> getInbox(Long orgId, Long userId, Role role, Long orgRoleId);

    List<ApprovalRequestResponse> getRequests(Long orgId, ApprovalRequestStatus status, ApprovalEntityType entityType);

    default ApprovalRequestResponse approveStep(Long orgId, Long userId, Role role, Long requestId, String comments) {
        return approveStep(orgId, userId, role, null, requestId, null, comments);
    }

    ApprovalRequestResponse approveStep(
            Long orgId, Long userId, Role role, Long orgRoleId, Long requestId, Long stepId, String comments);

    default ApprovalRequestResponse rejectStep(Long orgId, Long userId, Role role, Long requestId, String comments) {
        return rejectStep(orgId, userId, role, null, requestId, null, comments);
    }

    ApprovalRequestResponse rejectStep(
            Long orgId, Long userId, Role role, Long orgRoleId, Long requestId, Long stepId, String comments);
}
