package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateSubcontractOrderRequest;
import com.mandren.dto.request.ReceiveSubcontractOrderRequest;
import com.mandren.dto.request.UpdateSubcontractOrderRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.SubcontractOrderResponse;
import com.mandren.dto.response.VendorStockAgingRowResponse;
import com.mandren.entity.SubcontractOrderStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.SubcontractOrderService;
import com.mandren.util.DownloadHeaders;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/manufacturing/subcontract-orders")
@RequiredArgsConstructor
public class SubcontractOrderController {

    private final SubcontractOrderService subcontractOrderService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<SubcontractOrderResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) SubcontractOrderStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), Sort.by("createdAt").descending());
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.list(userDetails.getOrganizationId(), search, status, pageable)));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(subcontractOrderService.getNextJobNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> get(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.get(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/issue")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> issue(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.issue(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/receive")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> receive(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody ReceiveSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.receive(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<Void>> cancel(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        subcontractOrderService.cancel(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }

    @PostMapping("/{id}/service-po")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> generateServicePo(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, BigDecimal> body) {
        BigDecimal rate = body != null ? body.get("serviceChargePerUnit") : null;
        return ResponseEntity.ok(ApiResponse.success(
                "Service Purchase Order generated and linked",
                subcontractOrderService.generateServicePurchaseOrder(userDetails.getOrganizationId(), id, rate)));
    }

    @GetMapping("/vendor-aging")
    public ResponseEntity<ApiResponse<List<VendorStockAgingRowResponse>>> vendorAging(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.getVendorAgingReport(userDetails.getOrganizationId())));
    }

    @GetMapping("/{id}/challan-pdf")
    public ResponseEntity<byte[]> challanPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        byte[] pdf = subcontractOrderService.generateSec143ChallanPdf(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        DownloadHeaders.contentDisposition("sec143-challan-" + id + ".pdf"))
                .contentType(MediaType.APPLICATION_PDF)
                .body(pdf);
    }
}
