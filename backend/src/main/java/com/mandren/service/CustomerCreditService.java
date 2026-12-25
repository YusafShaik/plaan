package com.mandren.service;

import com.mandren.dto.request.UpdateCustomerCreditRequest;
import com.mandren.dto.response.CustomerCreditSummaryResponse;
import com.mandren.dto.response.CustomerInterestChargeResponse;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public interface CustomerCreditService {

    List<CustomerCreditSummaryResponse> getCustomerCreditSummaries(Long orgId, String search);

    CustomerCreditSummaryResponse getCustomerCreditSummary(Long orgId, Long customerId);

    CustomerCreditSummaryResponse updateCreditTerms(Long orgId, Long customerId, UpdateCustomerCreditRequest request);

    void validateCreditForOrder(Long orgId, Long customerId, BigDecimal orderAmount);

    List<CustomerInterestChargeResponse> getInterestCharges(Long orgId, Long customerId);

    List<CustomerInterestChargeResponse> calculateOverdueInterest(Long orgId, Long customerId, LocalDate asOfDate, String notes);

    CustomerInterestChargeResponse waiveInterestCharge(Long orgId, Long chargeId);
}
