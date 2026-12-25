package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateSupplierRequest;
import com.mandren.dto.request.UpdateSupplierRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.SupplierResponse;
import com.mandren.dto.response.SupplierSummaryResponse;

public interface SupplierService {

    PageResponse<SupplierResponse> getSuppliers(Long orgId, String search, Boolean active, Pageable pageable);

    SupplierResponse getSupplierById(Long orgId, Long id);

    SupplierSummaryResponse getSummary(Long orgId);

    String getNextSupplierCode(Long orgId);

    SupplierResponse createSupplier(Long orgId, CreateSupplierRequest request);

    SupplierResponse updateSupplier(Long orgId, Long id, UpdateSupplierRequest request);

    SupplierResponse toggleStatus(Long orgId, Long id);
}
