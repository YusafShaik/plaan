package com.mandren.controller;

import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import com.mandren.util.DownloadHeaders;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import com.mandren.dto.request.CloseProductionOrderRequest;
import com.mandren.dto.request.CompleteOperationRequest;
import com.mandren.dto.request.CompleteProductionOrderRequest;
import com.mandren.dto.request.CreateProductionOrderRequest;
import com.mandren.dto.request.StartOperationRequest;
import com.mandren.dto.request.UpdateProductionOrderRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.JobCostingReportRowResponse;
import com.mandren.dto.response.MaterialRequirementPreviewResponse;
import com.mandren.dto.response.NextCodeResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.ProductionOrderAvailabilityResponse;
import com.mandren.dto.response.ProductionOrderClosureValidationResponse;
import com.mandren.dto.response.ProductionOrderResponse;
import com.mandren.entity.ProductionOrderStatus;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.ProductionJobCostingService;
import com.mandren.service.ProductionOrderService;

import java.math.BigDecimal;
import java.time.LocalDate;

@RestController
@RequestMapping("/api/v1/manufacturing/production-orders")
@RequiredArgsConstructor
public class ProductionOrderController {

    private final ProductionOrderService productionOrderService;
    private final ProductionJobCostingService productionJobCostingService;

    @GetMapping
    public ResponseEntity<ApiResponse<PageResponse<ProductionOrderResponse>>> getProductionOrders(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) ProductionOrderStatus status,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "10") int size,
            @RequestParam(defaultValue = "createdAt") String sortBy,
            @RequestParam(defaultValue = "desc") String direction) {

        Sort sort = "asc".equalsIgnoreCase(direction) ? Sort.by(sortBy).ascending() : Sort.by(sortBy).descending();
        Pageable pageable = PageRequest.of(Math.max(0, page), Math.max(1, size), sort);

        PageResponse<ProductionOrderResponse> response = productionOrderService.getProductionOrders(
                userDetails.getOrganizationId(),
                search,
                status,
                pageable
        );

        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/next-number")
    public ResponseEntity<ApiResponse<NextCodeResponse>> getNextProductionOrderNumber(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        String nextNumber = productionOrderService.getNextProductionOrderNumber(userDetails.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success(new NextCodeResponse(nextNumber)));
    }

    @GetMapping("/preview-requirements")
    public ResponseEntity<ApiResponse<MaterialRequirementPreviewResponse>> previewRequirements(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam Long productId,
            @RequestParam(defaultValue = "1") BigDecimal productionQuantity) {
        MaterialRequirementPreviewResponse response = productionOrderService.previewRequirements(
                userDetails.getOrganizationId(),
                productId,
                productionQuantity
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/{id}")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> getProductionOrderById(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        ProductionOrderResponse response = productionOrderService.getProductionOrderById(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping({"/{id}/availability", "/{id}/material-availability"})
    public ResponseEntity<ApiResponse<ProductionOrderAvailabilityResponse>> checkMaterialAvailability(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        ProductionOrderAvailabilityResponse response = productionOrderService.checkMaterialAvailability(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> createProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody CreateProductionOrderRequest request) {
        ProductionOrderResponse response = productionOrderService.createProductionOrder(
                userDetails.getOrganizationId(),
                request
        );
        return ResponseEntity.ok(ApiResponse.success("Production order created successfully", response));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('MO_CREATE')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> updateProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @Valid @RequestBody UpdateProductionOrderRequest request) {
        ProductionOrderResponse response = productionOrderService.updateProductionOrder(
                userDetails.getOrganizationId(),
                id,
                request
        );
        return ResponseEntity.ok(ApiResponse.success("Production order updated successfully", response));
    }

    @PostMapping("/{id}/release")
    @PreAuthorize("hasAuthority('MO_RELEASE')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> releaseProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        ProductionOrderResponse response = productionOrderService.releaseProductionOrder(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("Production order released successfully", response));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasAuthority('MO_CANCEL')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> cancelProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        ProductionOrderResponse response = productionOrderService.cancelProductionOrder(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("Production order cancelled successfully", response));
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> deleteDraftProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        productionOrderService.deleteDraftProductionOrder(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success("Draft production order deleted successfully", null));
    }

    @GetMapping("/{id}/transactions")
    public ResponseEntity<ApiResponse<List<com.mandren.dto.response.MaterialTransactionResponse>>> getMaterialTransactions(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        List<com.mandren.dto.response.MaterialTransactionResponse> response = productionOrderService.getMaterialTransactions(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @PostMapping("/{id}/complete")
    @PreAuthorize("#request == null or (!T(java.lang.Boolean).TRUE.equals(#request.shortClose()) and !T(java.lang.Boolean).TRUE.equals(#request.overrideIncompleteOperations())) or hasAuthority('MO_CLOSE')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> completeProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) CompleteProductionOrderRequest request) {
        String email = userDetails != null ? userDetails.getUsername() : "User";
        ProductionOrderResponse response = productionOrderService.completeProductionOrder(
                userDetails.getOrganizationId(),
                id,
                request,
                email
        );
        return ResponseEntity.ok(ApiResponse.success("Production completed successfully", response));
    }

    @GetMapping("/job-costing-report")
    public ResponseEntity<ApiResponse<List<JobCostingReportRowResponse>>> getJobCostingReport(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) LocalDate fromDate,
            @RequestParam(required = false) LocalDate toDate,
            @RequestParam(required = false) ProductionOrderStatus status) {
        return ResponseEntity.ok(ApiResponse.success(
                productionJobCostingService.getJobCostingReport(
                        userDetails.getOrganizationId(), fromDate, toDate, status)
        ));
    }

    @PostMapping("/{id}/operations/{operationId}/start")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> startOperation(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long operationId,
            @RequestBody(required = false) StartOperationRequest request) {
        String email = userDetails != null ? userDetails.getUsername() : "User";
        ProductionOrderResponse response = productionOrderService.startOperation(
                userDetails.getOrganizationId(), id, operationId, request, email);
        return ResponseEntity.ok(ApiResponse.success("Operation started", response));
    }

    @PostMapping("/{id}/operations/{operationId}/pause")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> pauseOperation(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long operationId) {
        String email = userDetails != null ? userDetails.getUsername() : "User";
        ProductionOrderResponse response = productionOrderService.pauseOperation(
                userDetails.getOrganizationId(), id, operationId, email);
        return ResponseEntity.ok(ApiResponse.success("Operation paused", response));
    }

    @PostMapping("/{id}/operations/{operationId}/complete")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> completeOperation(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @PathVariable Long operationId,
            @RequestBody(required = false) CompleteOperationRequest request) {
        String email = userDetails != null ? userDetails.getUsername() : "User";
        ProductionOrderResponse response = productionOrderService.completeOperation(
                userDetails.getOrganizationId(),
                id,
                operationId,
                request,
                email
        );
        return ResponseEntity.ok(ApiResponse.success("Operation completed", response));
    }

    @PostMapping("/{id}/close")
    @PreAuthorize("hasAuthority('MO_CLOSE')")
    public ResponseEntity<ApiResponse<ProductionOrderResponse>> closeProductionOrder(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestBody(required = false) CloseProductionOrderRequest request) {
        String email = userDetails != null ? userDetails.getUsername() : "User";
        ProductionOrderResponse response = productionOrderService.closeProductionOrder(
                userDetails.getOrganizationId(),
                id,
                request,
                email
        );
        return ResponseEntity.ok(ApiResponse.success("Production order closed successfully", response));
    }

    @GetMapping("/{id}/closure-validation")
    public ResponseEntity<ApiResponse<ProductionOrderClosureValidationResponse>> getClosureValidation(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        ProductionOrderClosureValidationResponse response = productionOrderService.getClosureValidation(
                userDetails.getOrganizationId(),
                id
        );
        return ResponseEntity.ok(ApiResponse.success(response));
    }

    @GetMapping("/{id}/pdf")
    public ResponseEntity<byte[]> downloadProductionOrderPdf(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        byte[] pdfBytes = productionOrderService.generateProductionOrderPdf(userDetails.getOrganizationId(), id);
        ProductionOrderResponse order = productionOrderService.getProductionOrderById(userDetails.getOrganizationId(), id);
        String filename = (order.getOrderNumber() != null ? order.getOrderNumber() : ("job-traveler-" + id)) + ".pdf";
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, DownloadHeaders.contentDisposition(filename))
                .contentType(MediaType.APPLICATION_PDF)
                .contentLength(pdfBytes.length)
                .body(pdfBytes);
    }
}
