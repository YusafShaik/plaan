package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateMaintenancePlanRequest;
import com.mandren.dto.request.UpdateMaintenancePlanRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.MaintenancePlanResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.MaintenancePlanStatus;
import com.mandren.entity.MaintenanceScheduleStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.MaintenancePlanService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/maintenance/plans")
@RequiredArgsConstructor
public class MaintenancePlanController {

    private final MaintenancePlanService maintenancePlanService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<MaintenancePlanResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) MaintenancePlanStatus status,
            @RequestParam(required = false) MaintenanceScheduleStatus scheduleStatus,
            @RequestParam(required = false) Long equipmentId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {

        Sort sort = "asc".equalsIgnoreCase(direction)
                ? Sort.by(sortBy).ascending().and(Sort.by("id").ascending())
                : Sort.by(sortBy).descending().and(Sort.by("id").descending());
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        return ResponseEntity.ok(ApiResponse.success(maintenancePlanService.getPlans(
                userDetails.getOrganizationId(), search, status, scheduleStatus, equipmentId, pageable)));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(maintenancePlanService.getNextPlanNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/by-equipment/{equipmentId}")
    public ResponseEntity<ApiResponse<List<MaintenancePlanResponse>>> byEquipment(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long equipmentId) {
        return ResponseEntity.ok(ApiResponse.success(
                maintenancePlanService.getPlansByEquipment(userDetails.getOrganizationId(), equipmentId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<MaintenancePlanResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                maintenancePlanService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<MaintenancePlanResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateMaintenancePlanRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance plan created",
                maintenancePlanService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<MaintenancePlanResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateMaintenancePlanRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance plan updated",
                maintenancePlanService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/activate")
    public ResponseEntity<ApiResponse<MaintenancePlanResponse>> activate(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance plan activated",
                maintenancePlanService.activate(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/deactivate")
    public ResponseEntity<ApiResponse<MaintenancePlanResponse>> deactivate(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Maintenance plan deactivated",
                maintenancePlanService.deactivate(userDetails.getOrganizationId(), id)));
    }
}
