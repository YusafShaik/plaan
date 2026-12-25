package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.request.UpdateSalesInquiryRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.SalesInquiryResponse;
import com.mandren.service.PlatformSalesInquiryService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/platform/sales-inquiries")
@RequiredArgsConstructor
public class PlatformSalesInquiryController {

    private final PlatformSalesInquiryService salesInquiryService;

    @GetMapping
    @PreAuthorize("hasRole('ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<List<SalesInquiryResponse>>> getAllInquiries() {
        return ResponseEntity.ok(ApiResponse.success(salesInquiryService.getAllInquiries()));
    }

    @PatchMapping("/{id}")
    @PreAuthorize("hasRole('ROLE_PLATFORM_ADMIN')")
    public ResponseEntity<ApiResponse<SalesInquiryResponse>> updateInquiry(
            @PathVariable Long id,
            @Valid @RequestBody UpdateSalesInquiryRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Sales inquiry updated successfully",
                salesInquiryService.updateInquiry(id, request)
        ));
    }
}
