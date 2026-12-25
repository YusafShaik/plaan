package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.EngineeringProjectResponse;
import com.mandren.dto.response.SalesInvoiceResponse;
import com.mandren.entity.EngineeringProjectStatus;
import com.mandren.entity.WbsTaskStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.EtoProjectService;
import com.mandren.service.OrganizationConfigService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/projects")
@RequiredArgsConstructor
public class EtoProjectController {

    private final EtoProjectService projectService;
    private final OrganizationConfigService organizationConfigService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<EngineeringProjectResponse>>> listProjects(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) EngineeringProjectStatus status
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                projectService.listProjects(userDetails.getOrganizationId(), status)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> getProject(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                projectService.getProject(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('MO_CREATE') and "
            + "(#request.milestones() == null or #request.milestones().isEmpty() or hasAuthority('INVOICE_CREATE'))")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> createProject(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateEngineeringProjectRequest request
    ) {
        if (request.milestones() != null && !request.milestones().isEmpty()) {
            requireModule(userDetails, "FINANCE");
        }
        return ResponseEntity.ok(ApiResponse.success(
                "Engineering project created",
                projectService.createProject(userDetails.getOrganizationId(), request)));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> updateStatus(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam EngineeringProjectStatus status
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Project status updated",
                projectService.updateProjectStatus(userDetails.getOrganizationId(), id, status)));
    }

    @PostMapping("/{id}/wbs")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> addWbsTask(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody WbsTaskRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "WBS task added",
                projectService.addWbsTask(userDetails.getOrganizationId(), id, request)));
    }

    @PatchMapping("/{id}/wbs/{taskId}/status")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> updateWbsStatus(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long taskId,
            @RequestParam WbsTaskStatus status
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "WBS task status updated",
                projectService.updateWbsTaskStatus(userDetails.getOrganizationId(), id, taskId, status)));
    }

    @PostMapping("/{id}/milestones")
    @PreAuthorize("hasAuthority('MO_CREATE') and hasAuthority('INVOICE_CREATE')")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> addMilestone(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody BillingMilestoneRequest request
    ) {
        requireModule(userDetails, "FINANCE");
        return ResponseEntity.ok(ApiResponse.success(
                "Billing milestone added",
                projectService.addMilestone(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/milestones/{milestoneId}/bill")
    @PreAuthorize("hasAuthority('INVOICE_CREATE') and (!#postImmediately or hasAuthority('INVOICE_POST'))")
    public ResponseEntity<ApiResponse<SalesInvoiceResponse>> billMilestone(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long milestoneId,
            @RequestParam(defaultValue = "true") boolean postImmediately
    ) {
        requireModule(userDetails, "FINANCE");
        return ResponseEntity.ok(ApiResponse.success(
                "Milestone GST Sales Invoice generated",
                projectService.completeAndBillMilestone(
                        userDetails.getOrganizationId(), id, milestoneId, postImmediately)));
    }

    @PostMapping("/{id}/link")
    @PreAuthorize("hasAuthority('MO_CREATE') and "
            + "((#request.orderType() == 'SALES_ORDER' and hasAuthority('SO_CREATE')) or "
            + "(#request.orderType() == 'PURCHASE_ORDER' and hasAuthority('PO_CREATE')) or "
            + "#request.orderType() == 'PRODUCTION_ORDER' or "
            + "(#request.orderType() == 'EXPENSE' and hasAuthority('EXPENSE_POST')))")
    public ResponseEntity<ApiResponse<EngineeringProjectResponse>> linkOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody LinkOrderToProjectRequest request
    ) {
        String module = switch (request.orderType()) {
            case "SALES_ORDER" -> "SALES";
            case "PURCHASE_ORDER" -> "PROCUREMENT";
            case "PRODUCTION_ORDER" -> "MANUFACTURING";
            case "EXPENSE" -> "FINANCE";
            default -> throw new IllegalArgumentException("Unsupported project document type");
        };
        requireModule(userDetails, module);
        return ResponseEntity.ok(ApiResponse.success(
                "Document linked to project",
                projectService.linkOrderToProject(userDetails.getOrganizationId(), id, request)));
    }

    private void requireModule(CustomUserDetails user, String module) {
        if (!organizationConfigService.isModuleEnabled(user.getOrganizationId(), module)
                || (user.getAllowedModules() != null && !user.getAllowedModules().contains(module))) {
            throw new AccessDeniedException("The " + module + " module is unavailable to this user.");
        }
    }
}
