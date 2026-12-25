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
import com.mandren.dto.response.PendingDispatchReportResponse;
import com.mandren.entity.DeliveryScheduleStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.PendingDispatchReportService;
import com.mandren.util.DownloadHeaders;

import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/reports/pending-dispatches")
@RequiredArgsConstructor
public class PendingDispatchReportController {

    private final PendingDispatchReportService pendingDispatchReportService;

    @GetMapping
    public ResponseEntity<ApiResponse<PendingDispatchReportResponse>> getReport(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) Long itemId,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) DeliveryScheduleStatus deliveryStatus,
            @RequestParam(required = false) LocalDate expectedFrom,
            @RequestParam(required = false) LocalDate expectedTo,
            @RequestParam(required = false) String stockAvailability,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {

        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size));
        return ResponseEntity.ok(ApiResponse.success(pendingDispatchReportService.getReport(
                userDetails.getOrganizationId(),
                customerId,
                itemId,
                warehouseId,
                deliveryStatus,
                expectedFrom,
                expectedTo,
                stockAvailability,
                pageable)));
    }

    @GetMapping("/export")
    public ResponseEntity<byte[]> exportCsv(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) Long itemId,
            @RequestParam(required = false) Long warehouseId,
            @RequestParam(required = false) DeliveryScheduleStatus deliveryStatus,
            @RequestParam(required = false) LocalDate expectedFrom,
            @RequestParam(required = false) LocalDate expectedTo,
            @RequestParam(required = false) String stockAvailability) {

        byte[] csv = pendingDispatchReportService.exportCsv(
                userDetails.getOrganizationId(),
                customerId,
                itemId,
                warehouseId,
                deliveryStatus,
                expectedFrom,
                expectedTo,
                stockAvailability);

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        DownloadHeaders.contentDisposition("pending_dispatches.csv"))
                .contentType(new MediaType("text", "csv"))
                .body(csv);
    }
}
