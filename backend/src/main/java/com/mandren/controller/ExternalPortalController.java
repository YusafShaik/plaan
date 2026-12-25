package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.service.PortalService;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/public/portal")
@RequiredArgsConstructor
public class ExternalPortalController {

    private final PortalService portalService;

    @GetMapping("/vendor/dashboard")
    public ResponseEntity<ApiResponse<Map<String, Object>>> vendorDashboard(
            @RequestHeader("X-Portal-Token") String token) {
        return ResponseEntity.ok(ApiResponse.success(portalService.getVendorDashboard(token)));
    }

    @GetMapping("/customer/dashboard")
    public ResponseEntity<ApiResponse<Map<String, Object>>> customerDashboard(
            @RequestHeader("X-Portal-Token") String token) {
        return ResponseEntity.ok(ApiResponse.success(portalService.getCustomerDashboard(token)));
    }

    @PostMapping("/customer/quotations/{id}/respond")
    public ResponseEntity<ApiResponse<Map<String, Object>>> respondToQuotation(
            @RequestHeader("X-Portal-Token") String token,
            @PathVariable Long id,
            @RequestParam boolean accept) {
        return ResponseEntity.ok(ApiResponse.success(portalService.respondToQuotation(token, id, accept)));
    }

    @GetMapping("/customer/invoices/{id}/pdf")
    public ResponseEntity<byte[]> customerInvoicePdf(
            @RequestHeader("X-Portal-Token") String token,
            @PathVariable Long id) {
        byte[] pdf = portalService.downloadCustomerInvoicePdf(token, id);
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"invoice-" + id + ".pdf\"")
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdf.length)
                .body(pdf);
    }
}
