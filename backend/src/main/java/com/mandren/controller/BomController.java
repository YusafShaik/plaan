package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import com.mandren.dto.request.CloneBomRevisionRequest;
import com.mandren.dto.request.CreateBomRequest;
import com.mandren.dto.request.UpdateBomRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.BomDiffResponse;
import com.mandren.dto.response.BomResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.BomStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.BomService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/manufacturing/boms")
@RequiredArgsConstructor
public class BomController {

    private final BomService bomService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<BomResponse>>> getBoms(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) BomStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {

        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        PageResponse<BomResponse> response = bomService.getBoms(
                userDetails.getOrganizationId(),
                search,
                status,
                pageable
        );

        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/next-code")
    public ResponseEntity<ApiResponse<NextCodeResponse>> getNextBomCode(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        String nextCode = bomService.getNextBomCode(userDetails.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(new NextCodeResponse(nextCode)));
    }

    @GetMapping("/active-for-product/{productId}")
    public ResponseEntity<ApiResponse<BomResponse>> getActiveBomForProduct(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long productId) {
        BomResponse response = bomService.getActiveBomForProduct(
                userDetails.getOrganizationId(),
                productId
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/product/{productId}/revisions")
    public ResponseEntity<ApiResponse<List<BomResponse>>> getRevisionsForProduct(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long productId) {
        return ResponseEntity.ok(ApiResponse.success(
                bomService.getRevisionsForProduct(userDetails.getOrganizationId(), productId)));
    }

    @GetMapping("/diff")
    public ResponseEntity<ApiResponse<BomDiffResponse>> diffBoms(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam Long fromBomId,
            @RequestParam Long toBomId) {
        return ResponseEntity.ok(ApiResponse.success(
                bomService.diffBoms(userDetails.getOrganizationId(), fromBomId, toBomId)));
    }

    @PostMapping("/{id}/clone-revision")
    public ResponseEntity<ApiResponse<BomResponse>> cloneRevision(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) CloneBomRevisionRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "BOM revision cloned as draft",
                bomService.cloneRevision(userDetails.getOrganizationId(), id, request)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<BomResponse>> getBomById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        BomResponse response = bomService.getBomById(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<BomResponse>> createBom(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateBomRequest request) {
        BomResponse response = bomService.createBom(
                userDetails.getOrganizationId(),
                request
        );
        return ResponseEntity.ok(ApiResponse.success("BOM created successfully", response));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<BomResponse>> updateBom(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateBomRequest request) {
        BomResponse response = bomService.updateBom(
                userDetails.getOrganizationId(),
                id,
                request
        );
        return ResponseEntity.ok(ApiResponse.success("BOM updated successfully", response));
    }

    @PostMapping("/{id}/activate")
    public ResponseEntity<ApiResponse<BomResponse>> activateBom(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        BomResponse response = bomService.activateBom(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("BOM activated successfully", response));
    }

    @PostMapping("/{id}/deactivate")
    public ResponseEntity<ApiResponse<BomResponse>> deactivateBom(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        BomResponse response = bomService.deactivateBom(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("BOM deactivated successfully", response));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteDraftBom(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        bomService.deleteDraftBom(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("Draft BOM deleted successfully", null));
    }
}
