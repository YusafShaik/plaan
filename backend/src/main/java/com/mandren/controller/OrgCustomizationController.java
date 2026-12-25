package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.request.SaveCustomFieldRequest;
import com.mandren.dto.request.SaveCustomMetricRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.CustomFieldDefinitionResponse;
import com.mandren.dto.response.CustomMetricDefinitionResponse;
import com.mandren.dto.response.CustomMetricValueResponse;
import com.mandren.entity.Role;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.CustomFieldService;
import com.mandren.service.CustomMetricService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/org")
@RequiredArgsConstructor
public class OrgCustomizationController {

    private final CustomFieldService customFieldService;
    private final CustomMetricService customMetricService;

    @GetMapping("/custom-fields")
    public ResponseEntity<ApiResponse<List<CustomFieldDefinitionResponse>>> getCustomFields(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String entityType,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        return ResponseEntity.ok(ApiResponse.success(customFieldService.getDefinitions(orgId, entityType)));
    }

    @PostMapping("/custom-fields")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<CustomFieldDefinitionResponse>> createCustomField(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveCustomFieldRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Custom field created",
                customFieldService.createDefinition(orgId, request, isPlatform)
        ));
    }

    @PutMapping("/custom-fields/{id}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<CustomFieldDefinitionResponse>> updateCustomField(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveCustomFieldRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Custom field updated",
                customFieldService.updateDefinition(orgId, id, request, isPlatform)
        ));
    }

    @DeleteMapping("/custom-fields/{id}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteCustomField(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        customFieldService.deleteDefinition(orgId, id, isPlatform);
        return ResponseEntity.ok(ApiResponse.success("Custom field deleted", null));
    }

    @GetMapping("/custom-metrics")
    public ResponseEntity<ApiResponse<List<CustomMetricDefinitionResponse>>> getCustomMetrics(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        return ResponseEntity.ok(ApiResponse.success(customMetricService.getDefinitions(orgId)));
    }

    @GetMapping("/custom-metrics/values")
    public ResponseEntity<ApiResponse<List<CustomMetricValueResponse>>> evaluateCustomMetrics(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                customMetricService.evaluateMetrics(userDetails.getOrganizationId())
        ));
    }

    @PostMapping("/custom-metrics")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<CustomMetricDefinitionResponse>> createCustomMetric(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveCustomMetricRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Custom metric created",
                customMetricService.createDefinition(orgId, request, isPlatform)
        ));
    }

    @PutMapping("/custom-metrics/{id}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<CustomMetricDefinitionResponse>> updateCustomMetric(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveCustomMetricRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Custom metric updated",
                customMetricService.updateDefinition(orgId, id, request, isPlatform)
        ));
    }

    @DeleteMapping("/custom-metrics/{id}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteCustomMetric(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        customMetricService.deleteDefinition(orgId, id, isPlatform);
        return ResponseEntity.ok(ApiResponse.success("Custom metric deleted", null));
    }

    private Long resolveOrgId(CustomUserDetails userDetails, Long organizationId) {
        if (userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN && organizationId != null) {
            return organizationId;
        }
        return userDetails.getOrganizationId();
    }
}
