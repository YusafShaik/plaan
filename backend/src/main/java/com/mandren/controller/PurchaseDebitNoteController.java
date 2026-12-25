package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateRtvDebitNoteRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.PurchaseDebitNoteResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.PurchaseDebitNoteService;
import com.mandren.util.DownloadHeaders;

import java.util.List;

@RestController
@RequestMapping("/api/v1/procurement/debit-notes")
@RequiredArgsConstructor
public class PurchaseDebitNoteController {

    private final PurchaseDebitNoteService debitNoteService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<PurchaseDebitNoteResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                debitNoteService.list(userDetails.getOrganizationId())));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PurchaseDebitNoteResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                debitNoteService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PurchaseDebitNoteResponse>> createRtv(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateRtvDebitNoteRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "RTV Purchase Debit Note posted",
                debitNoteService.createRtvDebitNote(userDetails.getOrganizationId(), request)));
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> pdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        byte[] bytes = debitNoteService.generatePdf(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        DownloadHeaders.contentDisposition("debit-note-" + id + ".pdf"))
                .contentType(MediaType.APPLICATION_PDF)
                .body(bytes);
    }
}
