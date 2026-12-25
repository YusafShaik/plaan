package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.response.ApiResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.PortalService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/portal-tokens")
@PreAuthorize("hasAnyRole('ADMIN', 'ORG_ADMIN')")
@RequiredArgsConstructor
public class PortalAdminController {

    private final PortalService portalService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<PortalService.PortalTokenSummary>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(portalService.listTokens(userDetails.getOrganizationId())));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<PortalService.PortalTokenCreatedResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestBody PortalService.CreatePortalTokenRequest request) {
        return ResponseEntity.ok(ApiResponse.success("Portal link created",
                portalService.createToken(userDetails.getOrganizationId(), request)));
    }

    @PostMapping("/{id}/revoke")
    public ResponseEntity<ApiResponse<Void>> revoke(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        portalService.revokeToken(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Portal link revoked", null));
    }
}
