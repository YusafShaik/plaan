package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.response.*;
import com.mandren.entity.StockReservationRefType;
import com.mandren.entity.ValuationMethod;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.InventoryService;
import com.mandren.service.InventoryValuationService;
import com.mandren.service.StockReservationService;
import com.mandren.util.DownloadHeaders;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/inventory")
@RequiredArgsConstructor
public class InventoryController {

    private final InventoryService inventoryService;
    private final InventoryValuationService inventoryValuationService;
    private final StockReservationService stockReservationService;

    @GetMapping("/stock-overview")
    public ResponseEntity<ApiResponse<PageResponse<StockOverviewItemResponse>>> getStockOverview(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction
    ) {
        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        PageResponse<StockOverviewItemResponse> response = inventoryService.getStockOverview(
                userDetails.getOrganizationId(),
                search,
                warehouseId,
                null,
                null,
                pageable
        );

        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/stock-overview/summary")
    public ResponseEntity<ApiResponse<StockOverviewSummaryResponse>> getStockOverviewSummary(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        StockOverviewSummaryResponse summary = inventoryService.getStockOverviewSummary(
                userDetails.getOrganizationId()
        );

        return ResponseEntity.ok(ApiResponse.success(summary));
    }

    @GetMapping("/stock-ledger")
    public ResponseEntity<ApiResponse<StockLedgerResponse>> getStockLedger(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long itemId,
            @RequestParam(required = false) Long warehouseId
    ) {
        StockLedgerResponse response = inventoryService.getStockLedger(
                userDetails.getOrganizationId(),
                itemId,
                warehouseId
        );

        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/valuation-report")
    public ResponseEntity<ApiResponse<InventoryValuationReportResponse>> getValuationReport(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) Long itemTypeId,
            @RequestParam(required = false) String search
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                inventoryValuationService.getValuationReport(userDetails.getOrganizationId(), warehouseId, itemTypeId, search)
        ));
    }

    @GetMapping("/valuation-report/pdf")
    public ResponseEntity<byte[]> downloadValuationReportPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) Long itemTypeId,
            @RequestParam(required = false) String search
    ) {
        byte[] pdf = inventoryValuationService.generateValuationReportPdf(
                userDetails.getOrganizationId(), warehouseId, itemTypeId, search);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, DownloadHeaders.contentDisposition("inventory-valuation.pdf"))
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdf.length)
                .body(pdf);
    }

    @PatchMapping("/valuation-method")
    @PreAuthorize("hasAnyRole('ROLE_ORG_ADMIN', 'ROLE_ADMIN', 'ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<ValuationMethod>> updateValuationMethod(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody Map<String, String> body
    ) {
        ValuationMethod method = ValuationMethod.valueOf(String.valueOf(body.get("valuationMethod")).trim().toUpperCase());
        return ResponseEntity.ok(ApiResponse.success(
                "Valuation method updated",
                inventoryValuationService.updateOrganizationValuationMethod(userDetails.getOrganizationId(), method)
        ));
    }

    @GetMapping("/reservations")
    public ResponseEntity<ApiResponse<List<StockReservationResponse>>> getActiveReservations(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) StockReservationRefType referenceType,
            @RequestParam(required = false) Long referenceId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                stockReservationService.getActiveReservations(userDetails.getOrganizationId(), referenceType, referenceId)
        ));
    }

    @GetMapping("/reorder-alerts")
    public ResponseEntity<ApiResponse<List<LowStockAlertResponse>>> getReorderAlerts(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                stockReservationService.getLowStockAlerts(userDetails.getOrganizationId())
        ));
    }
}
