package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CreateEcoRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.EcoResponse;
import com.mandren.entity.EcoStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.EcoService;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/v1/manufacturing/ecos")
@RequiredArgsConstructor
public class EcoController {

    private final EcoService ecoService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<EcoResponse>>> listEcos(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) EcoStatus status) {
        return ResponseEntity.ok(ApiResponse.success(
                ecoService.listEcos(userDetails.getOrganizationId(), status)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<EcoResponse>> getEcoById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                ecoService.getEcoById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<EcoResponse>> createEco(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateEcoRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Engineering Change Order created",
                ecoService.createEco(userDetails.getOrganizationId(), request)));
    }

    @PostMapping("/{id}/submit")
    public ResponseEntity<ApiResponse<EcoResponse>> submitForReview(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "ECO submitted for review",
                ecoService.submitForReview(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/approve")
    public ResponseEntity<ApiResponse<EcoResponse>> approveEco(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "ECO approved",
                ecoService.approveEco(userDetails.getOrganizationId(), id, userDetails.getUsername())));
    }

    @PostMapping("/{id}/reject")
    public ResponseEntity<ApiResponse<EcoResponse>> rejectEco(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        String reason = body != null ? body.get("reason") : null;
        return ResponseEntity.ok(ApiResponse.success(
                "ECO rejected",
                ecoService.rejectEco(userDetails.getOrganizationId(), id, reason)));
    }

    @PostMapping("/{id}/implement")
    public ResponseEntity<ApiResponse<EcoResponse>> implementEco(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) Map<String, String> body) {
        LocalDate effDate = (body != null && body.get("effectiveDate") != null && !body.get("effectiveDate").isBlank())
                ? LocalDate.parse(body.get("effectiveDate"))
                : null;
        return ResponseEntity.ok(ApiResponse.success(
                "ECO implemented — new BOM revision promoted",
                ecoService.implementEco(userDetails.getOrganizationId(), id, effDate, userDetails.getUsername())));
    }
}
