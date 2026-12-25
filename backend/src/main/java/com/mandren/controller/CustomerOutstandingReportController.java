package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.CustomerOutstandingReportResponse;
import com.mandren.entity.DeliveryScheduleStatus;
import com.mandren.entity.InvoicePaymentStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.CustomerOutstandingReportService;
import com.mandren.util.DownloadHeaders;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/reports/customer-outstanding")
@RequiredArgsConstructor
public class CustomerOutstandingReportController {

    private final CustomerOutstandingReportService customerOutstandingReportService;

    @GetMapping
    public ResponseEntity<ApiResponse<CustomerOutstandingReportResponse>> getReport(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) LocalDate invoiceFrom,
            @RequestParam(required = false) LocalDate invoiceTo,
            @RequestParam(required = false) LocalDate dueFrom,
            @RequestParam(required = false) LocalDate dueTo,
            @RequestParam(required = false) InvoicePaymentStatus paymentStatus,
            @RequestParam(required = false) DeliveryScheduleStatus dueStatus,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size));
        return ResponseEntity.ok(ApiResponse.success(customerOutstandingReportService.getReport(
                userDetails.getOrganizationId(),
                customerId,
                invoiceFrom,
                invoiceTo,
                dueFrom,
                dueTo,
                paymentStatus,
                dueStatus,
                pageable)));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportCsv(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) LocalDate invoiceFrom,
            @RequestParam(required = false) LocalDate invoiceTo,
            @RequestParam(required = false) LocalDate dueFrom,
            @RequestParam(required = false) LocalDate dueTo,
            @RequestParam(required = false) InvoicePaymentStatus paymentStatus,
            @RequestParam(required = false) DeliveryScheduleStatus dueStatus) {

        byte[] csv = customerOutstandingReportService.exportCsv(
                userDetails.getOrganizationId(),
                customerId,
                invoiceFrom,
                invoiceTo,
                dueFrom,
                dueTo,
                paymentStatus,
                dueStatus);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        DownloadHeaders.contentDisposition("customer_outstanding.csv"))
                .contentType(new MediaType("text", "csv"))
                .body(csv);
    }
}
