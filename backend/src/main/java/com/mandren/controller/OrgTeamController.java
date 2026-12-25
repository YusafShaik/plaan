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
import com.mandren.dto.request.ChangeSubscriptionPlanRequest;
import com.mandren.dto.request.SaveOrgRoleRequest;
import com.mandren.dto.request.SaveOrgUserRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.OrgRoleResponse;
import com.mandren.dto.response.OrgSubscriptionResponse;
import com.mandren.dto.response.OrgUserResponse;
import com.mandren.entity.Role;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.OrgTeamService;
import com.mandren.service.SubscriptionService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/org")
@RequiredArgsConstructor
public class OrgTeamController {

    private final OrgTeamService orgTeamService;
    private final SubscriptionService subscriptionService;

    @GetMapping("/roles")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_MANAGER', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<List<OrgRoleResponse>>> getRoles(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId) {
        return ResponseEntity.ok(ApiResponse.success(
                orgTeamService.getRoles(resolveOrgId(userDetails, organizationId))
        ));
    }

    @PostMapping("/roles")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgRoleResponse>> createRole(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveOrgRoleRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Role created",
                orgTeamService.createRole(resolveOrgId(userDetails, organizationId), request)
        ));
    }

    @PutMapping("/roles/{roleId}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgRoleResponse>> updateRole(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long roleId,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveOrgRoleRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Role updated",
                orgTeamService.updateRole(resolveOrgId(userDetails, organizationId), roleId, request)
        ));
    }

    @DeleteMapping("/roles/{roleId}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteRole(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long roleId,
            @RequestParam(required = false) Long organizationId) {
        orgTeamService.deleteRole(resolveOrgId(userDetails, organizationId), roleId);
        return ResponseEntity.ok(ApiResponse.success("Role deleted", null));
    }

    @GetMapping("/users")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_MANAGER', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<List<OrgUserResponse>>> getUsers(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId) {
        return ResponseEntity.ok(ApiResponse.success(
                orgTeamService.getUsers(resolveOrgId(userDetails, organizationId))
        ));
    }

    @PostMapping("/users")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgUserResponse>> createUser(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveOrgUserRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "User created",
                orgTeamService.createUser(resolveOrgId(userDetails, organizationId), request)
        ));
    }

    @PutMapping("/users/{userId}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgUserResponse>> updateUser(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long userId,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveOrgUserRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "User updated",
                orgTeamService.updateUser(
                        resolveOrgId(userDetails, organizationId),
                        userId,
                        request,
                        userDetails.getId())
        ));
    }

    @GetMapping("/subscription")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_MANAGER', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgSubscriptionResponse>> getSubscription(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId) {
        return ResponseEntity.ok(ApiResponse.success(
                subscriptionService.getSubscription(resolveOrgId(userDetails, organizationId))
        ));
    }

    @PutMapping("/subscription")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<OrgSubscriptionResponse>> changePlan(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody ChangeSubscriptionPlanRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Subscription plan updated",
                subscriptionService.changePlan(resolveOrgId(userDetails, organizationId), request.planCode())
        ));
    }

    private Long resolveOrgId(CustomUserDetails userDetails, Long organizationId) {
        if (userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN && organizationId != null) {
            return organizationId;
        }
        return userDetails.getOrganizationId();
    }
}
