package si.plaan.service;

import si.plaan.dto.request.UpdateOrganizationConfigRequest;
import si.plaan.dto.response.OrganizationConfigResponse;
import si.plaan.entity.OrganizationConfig;

public interface OrganizationConfigService {

    OrganizationConfigResponse getConfig(Long orgId);

    OrganizationConfigResponse updateConfig(Long orgId, UpdateOrganizationConfigRequest request, boolean isPlatformAdmin);

    OrganizationConfigResponse applyPreset(Long orgId, String preset, boolean allowOrgAdminCustomization);

    boolean isModuleEnabled(Long orgId, String moduleKey);

    OrganizationConfig.FlowPolicies getFlowPolicies(Long orgId);
}
