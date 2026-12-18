package si.plaan.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import si.plaan.dto.request.CreateNcrRequest;
import si.plaan.dto.request.UpdateNcrCapaRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.NonConformanceReportResponse;
import si.plaan.entity.NcrSourceType;
import si.plaan.entity.NcrStatus;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.NcrService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/quality/ncrs")
@RequiredArgsConstructor
public class NcrController {

    private final NcrService ncrService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<NonConformanceReportResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) NcrStatus status,
            @RequestParam(required = false) NcrSourceType sourceType) {
        return ResponseEntity.ok(ApiResponse.success(
                ncrService.list(userDetails.getOrganizationId(), status, sourceType)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<NonConformanceReportResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                ncrService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<NonConformanceReportResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateNcrRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Non-Conformance Report created",
                ncrService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}/capa")
    public ResponseEntity<ApiResponse<NonConformanceReportResponse>> updateCapa(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody UpdateNcrCapaRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "CAPA updated",
                ncrService.updateCapa(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/close")
    public ResponseEntity<ApiResponse<NonConformanceReportResponse>> close(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "NCR closed with verification sign-off",
                ncrService.close(userDetails.getOrganizationId(), id, userDetails.getUsername())));
    }
}
