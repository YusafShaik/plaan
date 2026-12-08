package si.plaan.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import si.plaan.dto.request.CreateSubcontractOrderRequest;
import si.plaan.dto.request.ReceiveSubcontractOrderRequest;
import si.plaan.dto.request.UpdateSubcontractOrderRequest;
import si.plaan.dto.response.ApiResponse;
import si.plaan.dto.response.NextCodeResponse;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.SubcontractOrderResponse;
import si.plaan.entity.SubcontractOrderStatus;
import si.plaan.security.CustomUserDetails;
import si.plaan.service.SubcontractOrderService;

@RestController
@RequestMapping("/api/v1/manufacturing/subcontract-orders")
@RequiredArgsConstructor
public class SubcontractOrderController {

    private final SubcontractOrderService subcontractOrderService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<SubcontractOrderResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) SubcontractOrderStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size) {
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), Sort.by("createdAt").descending());
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.list(userDetails.getOrganizationId(), search, status, pageable)));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> nextNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        return ResponseEntity.ok(ApiResponse.success(
                new NextCodeResponse(subcontractOrderService.getNextJobNumber(userDetails.getOrganizationId()))));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> get(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.get(userDetails.getOrganizationId(), id)));
    }

    @PostMapping
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> create(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.create(userDetails.getOrganizationId(), request)));
    }

    @PutMapping("/{id}")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> update(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.update(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/issue")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> issue(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.issue(userDetails.getOrganizationId(), id)));
    }

    @PostMapping("/{id}/receive")
    public ResponseEntity<ApiResponse<SubcontractOrderResponse>> receive(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody ReceiveSubcontractOrderRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                subcontractOrderService.receive(userDetails.getOrganizationId(), id, request)));
    }

    @PostMapping("/{id}/cancel")
    public ResponseEntity<ApiResponse<Void>> cancel(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        subcontractOrderService.cancel(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success(null));
    }
}
