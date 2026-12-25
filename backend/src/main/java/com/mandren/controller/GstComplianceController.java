package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.GstComplianceService;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/finance/gst")
@RequiredArgsConstructor
public class GstComplianceController {

    private final GstComplianceService gstComplianceService;

    @GetMapping("/gstr1")
    public ResponseEntity<ApiResponse<Map<String, Object>>> exportGstr1(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String month) {
        return ResponseEntity.ok(ApiResponse.success(
                gstComplianceService.exportGstr1(userDetails.getOrganizationId(), month)));
    }

    @GetMapping("/gstr3b")
    public ResponseEntity<ApiResponse<Map<String, Object>>> exportGstr3b(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String month) {
        return ResponseEntity.ok(ApiResponse.success(
                gstComplianceService.exportGstr3b(userDetails.getOrganizationId(), month)));
    }

    @GetMapping("/gsp-config")
    public ResponseEntity<ApiResponse<GstComplianceService.GspConfigDto>> getGspConfig(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                gstComplianceService.getGspConfig(userDetails.getOrganizationId())));
    }

    @PutMapping("/gsp-config")
    @org.springframework.security.access.prepost.PreAuthorize("hasAnyRole('ADMIN', 'ORG_ADMIN')")
    public ResponseEntity<ApiResponse<GstComplianceService.GspConfigDto>> saveGspConfig(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody GstComplianceService.SaveGspConfigRequest request) {
        return ResponseEntity.ok(ApiResponse.success("GSP configuration saved",
                gstComplianceService.saveGspConfig(userDetails.getOrganizationId(), request)));
    }
}
