package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.WarehouseBinRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.BinStockBalanceResponse;
import com.mandren.dto.response.WarehouseBinResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.WarehouseBinService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/inventory/bins")
@RequiredArgsConstructor
public class WarehouseBinController {

    private final WarehouseBinService binService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<WarehouseBinResponse>>> listBins(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(defaultValue = "false") boolean activeOnly
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                binService.listBins(userDetails.getOrganizationId(), warehouseId, activeOnly)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<WarehouseBinResponse>> createBin(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody WarehouseBinRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Warehouse bin created",
                binService.createBin(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<WarehouseBinResponse>> updateBin(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody WarehouseBinRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Warehouse bin updated",
                binService.updateBin(userDetails.getOrganizationId(), id, request)));
    }

    @PatchMapping("/{id}/status")
    public ResponseEntity<ApiResponse<WarehouseBinResponse>> toggleStatus(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Bin status updated",
                binService.toggleBinStatus(userDetails.getOrganizationId(), id)));
    }

    @GetMapping("/balances")
    public ResponseEntity<ApiResponse<List<BinStockBalanceResponse>>> getBinBalances(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) Long binId,
            @RequestParam(required = false) String zone
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                binService.getBinBalances(userDetails.getOrganizationId(), warehouseId, binId, zone)));
    }
}
