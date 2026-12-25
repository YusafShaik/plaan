package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.BackwardTraceResponse;
import com.mandren.dto.response.ForwardTraceResponse;
import com.mandren.dto.response.StockSerialResponse;
import com.mandren.entity.StockSerialStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.SerialGenealogyService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/traceability")
@RequiredArgsConstructor
public class SerialGenealogyController {

    private final SerialGenealogyService serialGenealogyService;

    @GetMapping("/serials")
    public ResponseEntity<ApiResponse<List<StockSerialResponse>>> listSerials(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long itemId,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) StockSerialStatus status) {
        return ResponseEntity.ok(ApiResponse.success(
                serialGenealogyService.listSerials(userDetails.getOrganizationId(), itemId, warehouseId, status)));
    }

    @PostMapping("/serials/generate")
    public ResponseEntity<ApiResponse<List<String>>> generateSerials(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam Long itemId,
            @RequestParam(required = false) String prefix,
            @RequestParam(defaultValue = "1") int count) {
        return ResponseEntity.ok(ApiResponse.success(
                serialGenealogyService.generateSerials(userDetails.getOrganizationId(), itemId, prefix, count)));
    }

    @GetMapping("/backward")
    public ResponseEntity<ApiResponse<BackwardTraceResponse>> backwardTrace(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam String serialNumber,
            @RequestParam(required = false) Long itemId) {
        return ResponseEntity.ok(ApiResponse.success(
                serialGenealogyService.backwardTrace(userDetails.getOrganizationId(), serialNumber, itemId)));
    }

    @GetMapping("/forward")
    public ResponseEntity<ApiResponse<ForwardTraceResponse>> forwardTrace(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String lotCode,
            @RequestParam(required = false) String serialNumber) {
        return ResponseEntity.ok(ApiResponse.success(
                serialGenealogyService.forwardTrace(userDetails.getOrganizationId(), lotCode, serialNumber)));
    }
}
