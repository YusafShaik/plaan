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
import com.mandren.dto.request.CreateSalesCreditNoteRequest;
import com.mandren.dto.request.UpdateSalesCreditNoteRequest;
import com.mandren.dto.response.*;
import com.mandren.entity.SalesCreditNoteStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.SalesCreditNoteService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/finance/sales-credit-notes")
@RequiredArgsConstructor
public class SalesCreditNoteController {

    private final SalesCreditNoteService salesCreditNoteService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<SalesCreditNoteResponse>>> getCreditNotes(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) SalesCreditNoteStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);
        return ResponseEntity.ok(ApiResponse.success(
                salesCreditNoteService.getCreditNotes(userDetails.getOrganizationId(), search, status, pageable)));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> getNextCreditNoteNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(salesCreditNoteService.getNextCreditNoteNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/eligible-invoices")
    public ResponseEntity<ApiResponse<List<EligibleCreditInvoiceResponse>>> getEligibleInvoices(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                salesCreditNoteService.getEligibleInvoices(userDetails.getOrganizationId())));
    }

    @GetMapping("/invoice-details/{invoiceId}")
    public ResponseEntity<ApiResponse<EligibleCreditInvoiceResponse>> getInvoiceDetails(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long invoiceId) {
        return ResponseEntity.ok(ApiResponse.success(
                salesCreditNoteService.getInvoiceDetailsForCredit(userDetails.getOrganizationId(), invoiceId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<SalesCreditNoteResponse>> getCreditNoteById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                salesCreditNoteService.getCreditNoteById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<SalesCreditNoteResponse>> createCreditNote(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateSalesCreditNoteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Sales credit note created successfully",
                salesCreditNoteService.createCreditNote(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<SalesCreditNoteResponse>> updateCreditNote(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateSalesCreditNoteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Sales credit note updated successfully",
                salesCreditNoteService.updateCreditNote(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/post")
    @PreAuthorize("hasAuthority('CREDIT_NOTE_POST')")
    public ResponseEntity<ApiResponse<SalesCreditNoteResponse>> postCreditNote(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Sales credit note posted successfully",
                salesCreditNoteService.postCreditNote(userDetails.getOrganizationId(), id)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteCreditNote(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        salesCreditNoteService.deleteCreditNote(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Sales credit note deleted successfully", null));
    }
}
