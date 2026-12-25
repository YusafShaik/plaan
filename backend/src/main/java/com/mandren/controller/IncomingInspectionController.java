package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import com.mandren.util.DownloadHeaders;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.UpdateIncomingInspectionRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.IncomingInspectionResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.IncomingInspectionStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.IncomingInspectionService;

@RestController
@RequestMapping("/api/v1/quality/incoming-inspections")
@RequiredArgsConstructor
public class IncomingInspectionController {

    private final IncomingInspectionService incomingInspectionService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<IncomingInspectionResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) IncomingInspectionStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {

        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        return ResponseEntity.ok(ApiResponse.success(incomingInspectionService.getInspections(
                userDetails.getOrganizationId(), search, status, pageable)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<IncomingInspectionResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                incomingInspectionService.getById(userDetails.getOrganizationId(), id)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<IncomingInspectionResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateIncomingInspectionRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Incoming inspection saved",
                incomingInspectionService.update(
                        userDetails.getOrganizationId(), id, userDetails.getId(), request)));
    }

    @PostMapping("/{id}/complete")
    public ResponseEntity<ApiResponse<IncomingInspectionResponse>> complete(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateIncomingInspectionRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Incoming inspection completed",
                incomingInspectionService.complete(
                        userDetails.getOrganizationId(), id, userDetails.getId(), request)));
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> downloadInspectionPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        byte[] pdfBytes = incomingInspectionService.generateInspectionPdf(userDetails.getOrganizationId(), id);
        IncomingInspectionResponse inspection = incomingInspectionService.getById(userDetails.getOrganizationId(), id);
        String filename = (inspection.inspectionNumber() != null ? inspection.inspectionNumber() : ("incoming-qc-" + id)) + ".pdf";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, DownloadHeaders.contentDisposition(filename))
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdfBytes.length)
                .body(pdfBytes);
    }
}
