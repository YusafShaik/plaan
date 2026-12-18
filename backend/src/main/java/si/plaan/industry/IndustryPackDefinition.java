package si.plaan.industry;

import si.plaan.dto.request.SaveCustomFieldRequest;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.entity.ApprovalEntityType;
import si.plaan.entity.OrganizationConfig;
import si.plaan.entity.Role;

import java.util.List;

public record IndustryPackDefinition(
    String id,
    String label,
    String description,
    String flowPreset,
    OrganizationConfig.FlowPolicies policyOverrides,
    OrganizationConfig.WorkspaceSettings workspaceOverrides,
    List<SaveCustomFieldRequest> fields,
    List<SaveCustomMetricRequest> metrics,
    List<String> recommendedModules,
    List<ApprovalRuleSeed> approvalRules
) {
    public record ApprovalRuleSeed(
        ApprovalEntityType entityType,
        String name,
        String conditionField,
        String conditionOperator,
        String conditionValue,
        Role approverRole,
        String stepName
    ) {}

    public IndustryPackDefinition(
            String id,
            String label,
            String description,
            String flowPreset,
            OrganizationConfig.FlowPolicies policyOverrides,
            OrganizationConfig.WorkspaceSettings workspaceOverrides,
            List<SaveCustomFieldRequest> fields,
            List<SaveCustomMetricRequest> metrics) {
        this(id, label, description, flowPreset, policyOverrides, workspaceOverrides, fields, metrics, null, List.of());
    }
}
