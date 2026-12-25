package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CompleteMaintenanceWorkOrderRequest;
import com.mandren.dto.request.CreateMaintenanceWorkOrderRequest;
import com.mandren.dto.request.IssueMaintenanceSpareRequest;
import com.mandren.dto.request.StartMaintenanceWorkOrderRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.EquipmentMaintenanceHistoryItemResponse;
import com.mandren.dto.response.MaintenanceWorkOrderResponse;
import com.mandren.dto.response.MaintenanceWorkOrderSpareResponse;
import com.mandren.dto.response.MaintenanceWorkOrderSummaryResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.MaintenanceWorkOrderStatus;
import com.mandren.entity.MaintenanceWorkOrderType;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.MaintenanceWorkOrderService;
import com.mandren.service.MaintenanceSpareService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/maintenance/work-orders")
@RequiredArgsConstructor
public class MaintenanceWorkOrderController {

    private final MaintenanceWorkOrderService workOrderService;
    private final MaintenanceSpareService spareService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<MaintenanceWorkOrderResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) MaintenanceWorkOrderStatus status,
            @RequestParam(required = false) MaintenanceWorkOrderType type,
            @RequestParam(required = false) Long equipmentId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "workOrderDate") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {

        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        return ResponseEntity.ok(ApiResponse.success(workOrderService.getWorkOrders(
                userDetails.getOrganizationId(), search, status, type, equipmentId, pageable)));
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderSummaryResponse>> summary(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                workOrderService.getSummary(userDetails.getOrganizationId())));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(workOrderService.getNextWorkOrderNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/history/by-equipment/{equipmentId}")
    public ResponseEntity<ApiResponse<List<EquipmentMaintenanceHistoryItemResponse>>> history(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long equipmentId) {
        return ResponseEntity.ok(ApiResponse.success(
                workOrderService.getHistoryByEquipment(userDetails.getOrganizationId(), equipmentId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                workOrderService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateMaintenanceWorkOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance work order created",
                workOrderService.create(userDetails.getOrganizationId(), request)));
    }

    @GetMapping("/{id}/spares")
    public ResponseEntity<ApiResponse<List<MaintenanceWorkOrderSpareResponse>>> listSpares(
            @AuthenticationPrincipal CustomUserDetails userDetails, @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(spareService.list(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/spares")
    @PreAuthorize("hasAuthority('MAINTENANCE_MANAGE') and "
            + "(principal.allowedModules == null or principal.allowedModules.contains('INVENTORY'))")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderSpareResponse>> issueSpare(
            @AuthenticationPrincipal CustomUserDetails userDetails, @PathVariable Long id,
            @Valid @RequestBody IssueMaintenanceSpareRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Spare issued",
                spareService.issue(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/start")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderResponse>> start(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) StartMaintenanceWorkOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance started",
                workOrderService.start(userDetails.getOrganizationId(), id,
                        request != null ? request : new StartMaintenanceWorkOrderRequest(null, null))));
    }

    @PostMapping("/{id}/complete")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderResponse>> complete(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody CompleteMaintenanceWorkOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance completed",
                workOrderService.complete(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<MaintenanceWorkOrderResponse>> cancel(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Work order cancelled",
                workOrderService.cancel(userDetails.getOrganizationId(), id)));
    }
}
