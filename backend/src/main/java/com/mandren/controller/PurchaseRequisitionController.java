package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreatePurchaseRequisitionRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.PurchaseRequisitionResponse;
import com.mandren.entity.PurchaseRequisitionStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.PurchaseRequisitionService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/procurement/requisitions")
@RequiredArgsConstructor
public class PurchaseRequisitionController {

    private final PurchaseRequisitionService requisitionService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<PurchaseRequisitionResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) PurchaseRequisitionStatus status) {
        return ResponseEntity.ok(ApiResponse.success(
                requisitionService.list(userDetails.getOrganizationId(), status)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                requisitionService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreatePurchaseRequisitionRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Purchase requisition created",
                requisitionService.create(userDetails.getOrganizationId(), request, userDetails.getUsername())));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody CreatePurchaseRequisitionRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Purchase requisition updated",
                requisitionService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> submit(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Purchase requisition submitted",
                requisitionService.submitForApproval(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> reject(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Purchase requisition rejected",
                requisitionService.rejectDirect(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<PurchaseRequisitionResponse>> cancel(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Purchase requisition cancelled",
                requisitionService.cancel(userDetails.getOrganizationId(), id)));
    }
}
