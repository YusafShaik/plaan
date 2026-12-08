package si.plaan.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import si.plaan.dto.request.CreateRoutingRequest;
import si.plaan.dto.request.UpdateRoutingRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.NextCodeResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.RoutingResponse;
import si.plaan.entity.RoutingStatus;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.RoutingService;

@RestController
@RequestMapping("/api/v1/manufacturing/routings")
@RequiredArgsConstructor
public class RoutingController {

    private final RoutingService routingService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<RoutingResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) RoutingStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {
        Sort sort = "asc".equalsIgnoreCase(direction)
                ? Sort.by(sortBy).ascending()
                : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);
        return ResponseEntity.ok(ApiResponse.success(
                routingService.getRoutings(
                        userDetails.getOrganizationId(), search, status, pageable)));
    }

    @GetMapping("/next-code")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextCode(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(routingService.getNextCode(userDetails.getOrganizationId()))));
    }

    @GetMapping("/active-for-product/{productId}")
    public ResponseEntity<ApiResponse<RoutingResponse>> activeForProduct(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long productId) {
        return ResponseEntity.ok(ApiResponse.success(
                routingService.getActiveForProduct(userDetails.getOrganizationId(), productId)));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<RoutingResponse>> get(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                routingService.getById(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<RoutingResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateRoutingRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Routing created",
                routingService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<RoutingResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateRoutingRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Routing updated",
                routingService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/activate")
    public ResponseEntity<ApiResponse<RoutingResponse>> activate(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Routing activated",
                routingService.activate(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/deactivate")
    public ResponseEntity<ApiResponse<RoutingResponse>> deactivate(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                "Routing deactivated",
                routingService.deactivate(userDetails.getOrganizationId(), id)));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<ApiResponse<Void>> deleteDraft(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        routingService.deleteDraft(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Draft routing deleted", null));
    }
}
