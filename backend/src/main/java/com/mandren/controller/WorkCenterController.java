package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateWorkCenterRequest;
import com.mandren.dto.request.UpdateWorkCenterRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.WorkCenterLoadRowResponse;
import com.mandren.dto.response.WorkCenterResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.WorkCenterService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/manufacturing/work-centers")
@RequiredArgsConstructor
public class WorkCenterController {

    private final WorkCenterService workCenterService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<WorkCenterResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        Pageable pageable = PageRequest.of(
                Math.max(0, page), Math.max(1, size), Sort.by("code").ascending());
        return ResponseEntity.ok(ApiResponse.success(
                workCenterService.getWorkCenters(
                        userDetails.getOrganizationId(), search, active, pageable)));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<List<WorkCenterResponse>>> listActive(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                workCenterService.listActive(userDetails.getOrganizationId())));
    }

    @GetMapping("/load-report")
    public ResponseEntity<ApiResponse<List<WorkCenterLoadRowResponse>>> loadReport(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(defaultValue = "7") int days) {
        return ResponseEntity.ok(ApiResponse.success(
                workCenterService.getLoadReport(userDetails.getOrganizationId(), days)));
    }

    @GetMapping("/next-code")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextCode(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(workCenterService.getNextCode(userDetails.getOrganizationId()))));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<WorkCenterResponse>> get(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                workCenterService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<WorkCenterResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateWorkCenterRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Work center created",
                workCenterService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<WorkCenterResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateWorkCenterRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Work center updated",
                workCenterService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<WorkCenterResponse>> toggle(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                workCenterService.toggleStatus(userDetails.getOrganizationId(), id)));
    }
}
