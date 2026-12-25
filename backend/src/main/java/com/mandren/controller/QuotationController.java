package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateQuotationRequest;
import com.mandren.dto.request.UpdateQuotationRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.QuotationStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.QuotationService;
import com.mandren.util.DownloadHeaders;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/sales/quotations")
@RequiredArgsConstructor
public class QuotationController {

    private final QuotationService quotationService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<QuotationResponse>>> getQuotations(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) QuotationStatus status,
            @RequestParam(required = false) Long customerId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction
    ) {
        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);
        return ResponseEntity.ok(ApiResponse.success(
                quotationService.getQuotations(userDetails.getOrganizationId(), search, status, customerId, pageable)
        ));
    }

    @GetMapping("/summary")
    public ResponseEntity<ApiResponse<QuotationSummaryResponse>> getSummary(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        return ResponseEntity.ok(ApiResponse.success(quotationService.getSummary(userDetails.getOrganizationId())));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> getNextNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails
    ) {
        return ResponseEntity.ok(ApiResponse.success(new NextCodeResponse(quotationService.getNextQuoteNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<QuotationResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(quotationService.getQuotationById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('SO_CREATE')")
    public ResponseEntity<ApiResponse<QuotationResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateQuotationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Quotation created successfully",
                quotationService.createQuotation(userDetails.getOrganizationId(), request)
        ));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('SO_CREATE')")
    public ResponseEntity<ApiResponse<QuotationResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateQuotationRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Quotation updated successfully",
                quotationService.updateQuotation(userDetails.getOrganizationId(), id, request)
        ));
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasAuthority('SO_CREATE')")
    public ResponseEntity<ApiResponse<QuotationResponse>> updateStatus(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody Map<String, String> body
    ) {
        QuotationStatus status = QuotationStatus.valueOf(String.valueOf(body.get("status")).trim().toUpperCase());
        return ResponseEntity.ok(ApiResponse.success(
                "Quotation status updated",
                quotationService.updateStatus(userDetails.getOrganizationId(), id, status)
        ));
    }

    @PostMapping("/{id}/revise")
    @PreAuthorize("hasAuthority('SO_CREATE')")
    public ResponseEntity<ApiResponse<QuotationResponse>> revise(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Created new quotation revision",
                quotationService.createRevision(userDetails.getOrganizationId(), id)
        ));
    }

    @PostMapping("/{id}/convert-to-sales-order")
    @PreAuthorize("hasAuthority('SO_CONFIRM')")
    public ResponseEntity<ApiResponse<SalesOrderResponse>> convertToSalesOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(required = false) Long dispatchWarehouseId
    ) {
        return ResponseEntity.ok(ApiResponse.success(
                "Quotation converted to Sales Order",
                quotationService.convertToSalesOrder(userDetails.getOrganizationId(), id, dispatchWarehouseId)
        ));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> delete(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        quotationService.deleteDraftQuotation(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Quotation deleted successfully", null));
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> downloadPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id
    ) {
        byte[] pdf = quotationService.generateQuotationPdf(userDetails.getOrganizationId(), id);
        QuotationResponse q = quotationService.getQuotationById(userDetails.getOrganizationId(), id);
        String fname = q.quoteNumber() + "-rev" + q.revisionNumber() + ".pdf";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, DownloadHeaders.contentDisposition(fname))
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdf.length)
                .body(pdf);
    }
}
