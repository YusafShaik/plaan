package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateWarehouseRequest;
import com.mandren.dto.request.UpdateWarehouseRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.WarehouseResponse;
import com.mandren.dto.response.WarehouseSummaryResponse;

public interface WarehouseService {

    PageResponse<WarehouseResponse> getWarehouses(Long orgId, String search, Boolean active, Pageable pageable);

    WarehouseResponse getWarehouseById(Long orgId, Long id);

    WarehouseSummaryResponse getSummary(Long orgId);

    String getNextWarehouseCode(Long orgId);

    WarehouseResponse createWarehouse(Long orgId, CreateWarehouseRequest request);

    WarehouseResponse updateWarehouse(Long orgId, Long id, UpdateWarehouseRequest request);

    WarehouseResponse toggleStatus(Long orgId, Long id);
}
