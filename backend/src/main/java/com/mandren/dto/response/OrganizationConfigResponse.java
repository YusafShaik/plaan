package com.mandren.dto.response;

import com.mandren.entity.OrganizationConfig;

import java.util.Map;
import java.util.Set;

public record OrganizationConfigResponse(
    Long organizationId,
    String organizationName,
    String flowPreset,
    boolean allowOrgAdminCustomization,
    Set<String> enabledModules,
    OrganizationConfig.FlowPolicies flowPolicies,
    Map<String, Object> flowGraph,
    OrganizationConfig.WorkspaceSettings workspaceSettings
) {}
