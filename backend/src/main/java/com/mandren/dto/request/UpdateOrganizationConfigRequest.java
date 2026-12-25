package com.mandren.dto.request;

import com.mandren.entity.OrganizationConfig;

import java.util.Map;
import java.util.Set;

public record UpdateOrganizationConfigRequest(
    String flowPreset,
    Boolean allowOrgAdminCustomization,
    Set<String> enabledModules,
    OrganizationConfig.FlowPolicies flowPolicies,
    Map<String, Object> flowGraph,
    OrganizationConfig.WorkspaceSettings workspaceSettings
) {}
