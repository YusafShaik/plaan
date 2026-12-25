package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.GenerateCycleCountRequest;
import com.mandren.dto.request.UpdateCycleCountItemsRequest;
import com.mandren.dto.response.AbcClassificationRowResponse;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.CycleCountResponse;
import com.mandren.entity.CycleCountStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.CycleCountService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/cycle-counts")
@RequiredArgsConstructor
public class CycleCountController {

    private final CycleCountService cycleCountService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CycleCountResponse>>> listCycleCounts(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) CycleCountStatus status
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                cycleCountService.listCycleCounts(userDetails.getOrganizationId(), status)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<CycleCountResponse>> getCycleCount(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                cycleCountService.getCycleCount(userDetails.getOrganizationId(), id)));
    }

    @GetMapping("/abc-classification")
    public ResponseEntity<ApiResponse<List<AbcClassificationRowResponse>>> getAbcClassification(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long warehouseId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                cycleCountService.getAbcClassification(userDetails.getOrganizationId(), warehouseId)));
    }

    @PostMapping("/generate")
    public ResponseEntity<ApiResponse<CycleCountResponse>> generate(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody GenerateCycleCountRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Cycle count worksheet generated",
                cycleCountService.generateCycleCount(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}/counts")
    public ResponseEntity<ApiResponse<CycleCountResponse>> saveCounts(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateCycleCountItemsRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Cycle count entries saved",
                cycleCountService.saveCounts(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<ApiResponse<CycleCountResponse>> submitForApproval(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Cycle count submitted for approval",
                cycleCountService.submitForApproval(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/approve-post")
    @PreAuthorize("hasAnyRole('ORG_ADMIN', 'ADMIN', 'MANAGER', 'STORE_MANAGER')")
    public ResponseEntity<ApiResponse<CycleCountResponse>> approveAndPost(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Cycle count approved and stock adjustments posted",
                cycleCountService.approveAndPost(userDetails.getOrganizationId(), id, userDetails.getUsername())));
    }
}
