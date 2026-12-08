package si.plaan.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import si.plaan.dto.request.UpdateOrganizationConfigRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.OrganizationConfigResponse;
import si.plaan.entity.Role;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.OrganizationConfigService;

@RestController
@RequestMapping("/api/v1/org/config")
@RequiredArgsConstructor
public class OrgConfigController {

    private final OrganizationConfigService organizationConfigService;

    @GetMapping
    public ResponseEntity<ApiResponse<OrganizationConfigResponse>> getOwnConfig(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                organizationConfigService.getConfig(userDetails.getOrganizationId())
        ));
    }

    @PutMapping
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrganizationConfigResponse>> updateOwnConfig(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody UpdateOrganizationConfigRequest request) {
        boolean isPlatformAdmin = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Workspace configuration updated",
                organizationConfigService.updateConfig(userDetails.getOrganizationId(), request, isPlatformAdmin)
        ));
    }
}
