package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.ConvertMrpMoLineRequest;
import com.mandren.dto.request.ConvertMrpPoLineRequest;
import com.mandren.dto.request.ExecuteMrpRunRequest;
import com.mandren.dto.response.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.MrpPlanningService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/mrp")
@RequiredArgsConstructor
public class MrpController {

    private final MrpPlanningService mrpPlanningService;

    @PostMapping("/runs")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<MrpRunResponse>> executeRun(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody(required = false) ExecuteMrpRunRequest request
    ) {
        Integer horizon = request != null ? request.horizonDays() : 30;
        String user = userDetails != null ? userDetails.getUsername() : "System";
        return ResponseEntity.ok(ApiResponse.success(
                "MRP planning run completed",
                mrpPlanningService.executeRun(userDetails.getOrganizationId(), horizon, user)
        ));
    }

    @GetMapping("/runs")
    @PreAuthorize("hasAuthority('MO_VIEW')")
    public ResponseEntity<ApiResponse<List<MrpRunResponse>>> listRuns(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                mrpPlanningService.listRuns(userDetails.getOrganizationId())
        ));
    }

    @GetMapping("/runs/{id}")
    @PreAuthorize("hasAuthority('MO_VIEW')")
    public ResponseEntity<ApiResponse<MrpRunResponse>> getRunById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                mrpPlanningService.getRunById(userDetails.getOrganizationId(), id)
        ));
    }

    @PostMapping("/suggestions/convert-purchase-orders")
    @PreAuthorize("hasAuthority('PO_CREATE')")
    public ResponseEntity<ApiResponse<List<PurchaseOrderResponse>>> convertToPurchaseOrders(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody List<ConvertMrpPoLineRequest> lines
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Draft purchase orders generated",
                mrpPlanningService.convertSuggestionsToPurchaseOrders(userDetails.getOrganizationId(), lines)
        ));
    }

    @PostMapping("/suggestions/convert-production-orders")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<List<ProductionOrderResponse>>> convertToProductionOrders(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody List<ConvertMrpMoLineRequest> lines
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Planned production orders generated",
                mrpPlanningService.convertSuggestionsToProductionOrders(userDetails.getOrganizationId(), lines)
        ));
    }

    @PostMapping("/suggestions/{id}/dismiss")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<MrpSuggestionResponse>> dismiss(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Suggestion dismissed",
                mrpPlanningService.dismissSuggestion(userDetails.getOrganizationId(), id)
        ));
    }
}
