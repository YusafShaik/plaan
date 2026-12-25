package com.mandren.service;

import com.mandren.dto.request.UpdateOrganizationConfigRequest;
import com.mandren.dto.response.OrganizationConfigResponse;
import com.mandren.entity.OrganizationConfig;

public interface OrganizationConfigService {

    OrganizationConfigResponse getConfig(Long orgId);

    OrganizationConfigResponse updateConfig(Long orgId, UpdateOrganizationConfigRequest request, boolean isPlatformAdmin);

    OrganizationConfigResponse applyPreset(Long orgId, String preset, boolean allowOrgAdminCustomization);

    boolean isModuleEnabled(Long orgId, String moduleKey);

    OrganizationConfig.FlowPolicies getFlowPolicies(Long orgId);
}
