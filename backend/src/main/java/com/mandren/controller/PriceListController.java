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
import com.mandren.dto.request.CreatePriceListRequest;
import com.mandren.dto.request.UpdatePriceListRequest;
import com.mandren.dto.response.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.PriceListService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/master-data/price-lists")
@RequiredArgsConstructor
public class PriceListController {

    private final PriceListService priceListService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<PriceListResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Boolean active,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), Sort.by("createdAt").descending());
        return ResponseEntity.ok(ApiResponse.success(
                priceListService.getPriceLists(userDetails.getOrganizationId(), search, active, pageable)));
    }

    @GetMapping("/active")
    public ResponseEntity<ApiResponse<List<PriceListResponse>>> listActive(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                priceListService.listActive(userDetails.getOrganizationId())));
    }

    @GetMapping("/next-code")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextCode(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(priceListService.getNextCode(userDetails.getOrganizationId()))));
    }

    @GetMapping("/lookup")
    public ResponseEntity<ApiResponse<ItemPriceLookupResponse>> lookup(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam Long customerId,
            @RequestParam Long itemId) {
        return ResponseEntity.ok(ApiResponse.success(
                priceListService.lookupPrice(userDetails.getOrganizationId(), customerId, itemId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<PriceListResponse>> getById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                priceListService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('MASTER_EDIT')")
    public ResponseEntity<ApiResponse<PriceListResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreatePriceListRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Price list created",
                priceListService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('MASTER_EDIT')")
    public ResponseEntity<ApiResponse<PriceListResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdatePriceListRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Price list updated",
                priceListService.update(userDetails.getOrganizationId(), id, request)));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> delete(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        priceListService.delete(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Price list deleted", null));
    }
}
