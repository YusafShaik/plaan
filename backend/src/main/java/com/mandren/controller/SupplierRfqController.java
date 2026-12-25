package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.AwardRfqLinesRequest;
import com.mandren.dto.request.CreateRfqRequest;
import com.mandren.dto.request.RecordSupplierQuoteRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.RfqComparisonMatrixResponse;
import com.mandren.dto.response.SupplierRfqResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.SupplierRfqService;
import com.mandren.util.DownloadHeaders;

import java.util.List;

@RestController
@RequestMapping("/api/v1/procurement/rfqs")
@RequiredArgsConstructor
public class SupplierRfqController {

    private final SupplierRfqService rfqService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<SupplierRfqResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(rfqService.list(userDetails.getOrganizationId())));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<SupplierRfqResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(rfqService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<SupplierRfqResponse>> createFromRequisition(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateRfqRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "RFQ generated and sent to suppliers",
                rfqService.createFromRequisition(userDetails.getOrganizationId(), request)));
    }

    public record InviteRfqVendorsRequest(List<Long> supplierIds) {}

    @PostMapping("/{id}/vendors")
    public ResponseEntity<ApiResponse<SupplierRfqResponse>> inviteVendors(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody InviteRfqVendorsRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Vendors invited to RFQ",
                rfqService.inviteVendors(userDetails.getOrganizationId(), id, request.supplierIds())));
    }

    @PostMapping("/{id}/quotes")
    public ResponseEntity<ApiResponse<SupplierRfqResponse>> recordQuote(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody RecordSupplierQuoteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Supplier quote recorded",
                rfqService.recordQuote(userDetails.getOrganizationId(), id, request)));
    }

    @GetMapping("/{id}/matrix")
    public ResponseEntity<ApiResponse<RfqComparisonMatrixResponse>> comparisonMatrix(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                rfqService.getComparisonMatrix(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/award")
    public ResponseEntity<ApiResponse<List<PurchaseOrderResponse>>> awardLines(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody AwardRfqLinesRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Draft Purchase Order(s) generated from awarded quote lines",
                rfqService.awardLines(userDetails.getOrganizationId(), id, request)));
    }

    @GetMapping("/{id}/suppliers/{supplierId}/pdf")
    public ResponseEntity<byte[]> downloadVendorRfqPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long supplierId) {
        byte[] pdf = rfqService.generateRfqPdf(userDetails.getOrganizationId(), id, supplierId);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        DownloadHeaders.contentDisposition("rfq-" + id + "-vendor-" + supplierId + ".pdf"))
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
