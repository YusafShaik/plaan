package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.request.CreateSalesInquiryRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.service.PlatformSalesInquiryService;

@RestController
@RequestMapping("/api/v1/public/sales-inquiries")
@RequiredArgsConstructor
public class PublicSalesInquiryController {

    private final PlatformSalesInquiryService salesInquiryService;

    @PostMapping
    public ResponseEntity<ApiResponse<Void>> submitInquiry(
            @Valid @RequestBody CreateSalesInquiryRequest request) {
        salesInquiryService.submitInquiry(request);
        return ResponseEntity.ok(ApiResponse.success("Sales inquiry submitted successfully", null));
    }
}
