package si.plaan.industry;

import si.plaan.dto.request.SaveCustomFieldRequest;
import si.plaan.dto.request.SaveCustomMetricRequest;
import si.plaan.entity.OrganizationConfig;

import java.util.List;

public record IndustryPackDefinition(
    String id,
    String label,
    String description,
    String flowPreset,
    OrganizationConfig.FlowPolicies policyOverrides,
    OrganizationConfig.WorkspaceSettings workspaceOverrides,
    List<SaveCustomFieldRequest> fields,
    List<SaveCustomMetricRequest> metrics
) {}
