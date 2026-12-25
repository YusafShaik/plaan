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
import com.mandren.dto.request.ApprovalDecisionRequest;
import com.mandren.dto.request.SaveApprovalRuleRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.ApprovalRequestResponse;
import com.mandren.dto.response.ApprovalRuleResponse;
import com.mandren.entity.ApprovalEntityType;
import com.mandren.entity.ApprovalRequestStatus;
import com.mandren.entity.Role;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.ApprovalService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/approvals")
@RequiredArgsConstructor
public class ApprovalController {

    private final ApprovalService approvalService;

    @GetMapping("/rules")
    public ResponseEntity<ApiResponse<List<ApprovalRuleResponse>>> getRules(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        return ResponseEntity.ok(ApiResponse.success(approvalService.getRules(orgId)));
    }

    @PostMapping("/rules")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<ApprovalRuleResponse>> createRule(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveApprovalRuleRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Approval rule created",
                approvalService.createRule(orgId, request, isPlatform)
        ));
    }

    @PutMapping("/rules/{ruleId}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<ApprovalRuleResponse>> updateRule(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long ruleId,
            @RequestParam(required = false) Long organizationId,
            @Valid @RequestBody SaveApprovalRuleRequest request) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        return ResponseEntity.ok(ApiResponse.success(
                "Approval rule updated",
                approvalService.updateRule(orgId, ruleId, request, isPlatform)
        ));
    }

    @DeleteMapping("/rules/{ruleId}")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<Void>> deleteRule(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long ruleId,
            @RequestParam(required = false) Long organizationId) {
        Long orgId = resolveOrgId(userDetails, organizationId);
        boolean isPlatform = userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN;
        approvalService.deleteRule(orgId, ruleId, isPlatform);
        return ResponseEntity.ok(ApiResponse.success("Approval rule deleted", null));
    }

    @GetMapping("/inbox")
    public ResponseEntity<ApiResponse<List<ApprovalRequestResponse>>> getInbox(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                approvalService.getInbox(
                        userDetails.getOrganizationId(),
                        userDetails.getId(),
                        userDetails.getRole(),
                        userDetails.getOrgRoleId())
        ));
    }

    @GetMapping("/requests")
    public ResponseEntity<ApiResponse<List<ApprovalRequestResponse>>> getRequests(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) ApprovalRequestStatus status,
            @RequestParam(required = false) ApprovalEntityType entityType) {
        return ResponseEntity.ok(ApiResponse.success(
                approvalService.getRequests(userDetails.getOrganizationId(), status, entityType)
        ));
    }

    @PostMapping("/requests/{requestId}/approve")
    public ResponseEntity<ApiResponse<ApprovalRequestResponse>> approve(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long requestId,
            @RequestBody(required = false) ApprovalDecisionRequest request) {
        String comments = request != null ? request.comments() : null;
        Long stepId = request != null ? request.stepId() : null;
        return ResponseEntity.ok(ApiResponse.success(
                "Approval step recorded",
                approvalService.approveStep(
                        userDetails.getOrganizationId(),
                        userDetails.getId(),
                        userDetails.getRole(),
                        userDetails.getOrgRoleId(),
                        requestId,
                        stepId,
                        comments)
        ));
    }

    @PostMapping("/requests/{requestId}/reject")
    public ResponseEntity<ApiResponse<ApprovalRequestResponse>> reject(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long requestId,
            @RequestBody(required = false) ApprovalDecisionRequest request) {
        String comments = request != null ? request.comments() : null;
        Long stepId = request != null ? request.stepId() : null;
        return ResponseEntity.ok(ApiResponse.success(
                "Request rejected",
                approvalService.rejectStep(
                        userDetails.getOrganizationId(),
                        userDetails.getId(),
                        userDetails.getRole(),
                        userDetails.getOrgRoleId(),
                        requestId,
                        stepId,
                        comments)
        ));
    }

    private Long resolveOrgId(CustomUserDetails userDetails, Long organizationId) {
        if (userDetails.getRole() == Role.ROLE_PLATFORM_ADMIN && organizationId != null) {
            return organizationId;
        }
        return userDetails.getOrganizationId();
    }
}
