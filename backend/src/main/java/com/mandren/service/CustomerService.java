package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateCustomerRequest;
import com.mandren.dto.request.UpdateCustomerRequest;
import com.mandren.dto.response.CustomerResponse;
import com.mandren.dto.response.CustomerSummaryResponse;
import com.mandren.dto.response.PageResponse;

public interface CustomerService {

    PageResponse<CustomerResponse> getCustomers(Long orgId, String search, Boolean active, Pageable pageable);

    CustomerResponse getCustomerById(Long orgId, Long id);

    CustomerSummaryResponse getSummary(Long orgId);

    String getNextCustomerCode(Long orgId);

    CustomerResponse createCustomer(Long orgId, CreateCustomerRequest request);

    CustomerResponse updateCustomer(Long orgId, Long id, UpdateCustomerRequest request);

    CustomerResponse toggleStatus(Long orgId, Long id);

    void deleteCustomer(Long orgId, Long id);
}
