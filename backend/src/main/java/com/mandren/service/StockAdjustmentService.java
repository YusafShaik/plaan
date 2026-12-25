package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateStockAdjustmentRequest;
import com.mandren.dto.request.UpdateStockAdjustmentRequest;
import com.mandren.dto.response.ItemOnHandStockResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.StockAdjustmentResponse;
import com.mandren.entity.StockAdjustmentStatus;

import java.util.List;

public interface StockAdjustmentService {

    PageResponse<StockAdjustmentResponse> getStockAdjustments(
            Long orgId,
            String search,
            StockAdjustmentStatus status,
            Pageable pageable
    );

    StockAdjustmentResponse getStockAdjustmentById(Long orgId, Long id);

    String getNextAdjustmentNumber(Long orgId);

    List<ItemOnHandStockResponse> getWarehouseStock(Long orgId, Long warehouseId);

    StockAdjustmentResponse createStockAdjustment(Long orgId, CreateStockAdjustmentRequest request);

    StockAdjustmentResponse updateStockAdjustment(Long orgId, Long id, UpdateStockAdjustmentRequest request);

    StockAdjustmentResponse postStockAdjustment(Long orgId, Long id);

    StockAdjustmentResponse cancelStockAdjustment(Long orgId, Long id);
}
