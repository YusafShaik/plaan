package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.RecordIpqcRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.InProcessInspectionResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.InProcessInspectionService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/quality/ipqc")
@RequiredArgsConstructor
public class InProcessInspectionController {

    private final InProcessInspectionService ipqcService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<InProcessInspectionResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long productionOrderId) {
        return ResponseEntity.ok(ApiResponse.success(
                ipqcService.list(userDetails.getOrganizationId(), productionOrderId)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<InProcessInspectionResponse>> record(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody RecordIpqcRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "In-process inspection recorded",
                ipqcService.record(userDetails.getOrganizationId(), request, userDetails.getUsername())));
    }
}
