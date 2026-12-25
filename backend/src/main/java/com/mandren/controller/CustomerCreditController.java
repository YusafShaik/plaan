package com.mandren.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import com.mandren.dto.request.CalculateInterestRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.CustomerCreditSummaryResponse;
import com.mandren.dto.response.CustomerInterestChargeResponse;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.CustomerCreditService;

import java.util.List;

@RestController
@RequestMapping("/api/v1/finance/customer-credit")
@RequiredArgsConstructor
public class CustomerCreditController {

    private final CustomerCreditService customerCreditService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<CustomerCreditSummaryResponse>>> getSummaries(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) String search) {
        return ResponseEntity.ok(ApiResponse.success(
                customerCreditService.getCustomerCreditSummaries(userDetails.getOrganizationId(), search)
        ));
    }

    @GetMapping("/{customerId}")
    public ResponseEntity<ApiResponse<CustomerCreditSummaryResponse>> getCustomerSummary(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long customerId) {
        return ResponseEntity.ok(ApiResponse.success(
                customerCreditService.getCustomerCreditSummary(userDetails.getOrganizationId(), customerId)
        ));
    }

    @GetMapping("/charges")
    public ResponseEntity<ApiResponse<List<CustomerInterestChargeResponse>>> getCharges(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam(required = false) Long customerId) {
        return ResponseEntity.ok(ApiResponse.success(
                customerCreditService.getInterestCharges(userDetails.getOrganizationId(), customerId)
        ));
    }

    @PostMapping("/{customerId}/calculate-interest")
    public ResponseEntity<ApiResponse<List<CustomerInterestChargeResponse>>> calculateInterest(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long customerId,
            @RequestBody(required = false) CalculateInterestRequest request) {
        return ResponseEntity.ok(ApiResponse.success(
                "Interest calculated",
                customerCreditService.calculateOverdueInterest(
                        userDetails.getOrganizationId(),
                        customerId,
                        request != null ? request.asOfDate() : null,
                        request != null ? request.notes() : null)
        ));
    }

    @PostMapping("/charges/{chargeId}/waive")
    public ResponseEntity<ApiResponse<CustomerInterestChargeResponse>> waiveCharge(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long chargeId) {
        return ResponseEntity.ok(ApiResponse.success(
                "Interest charge waived",
                customerCreditService.waiveInterestCharge(userDetails.getOrganizationId(), chargeId)
        ));
    }
}
