package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateStockTransferRequest;
import com.mandren.dto.request.UpdateStockTransferRequest;
import com.mandren.dto.response.ItemOnHandStockResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.StockTransferResponse;
import com.mandren.entity.StockTransferStatus;

import java.util.List;

public interface StockTransferService {

    PageResponse<StockTransferResponse> getStockTransfers(
            Long orgId,
            String search,
            StockTransferStatus status,
            Pageable pageable
    );

    StockTransferResponse getStockTransferById(Long orgId, Long id);

    String getNextTransferNumber(Long orgId);

    List<ItemOnHandStockResponse> getWarehouseStock(Long orgId, Long warehouseId);

    StockTransferResponse createStockTransfer(Long orgId, CreateStockTransferRequest request);

    StockTransferResponse updateStockTransfer(Long orgId, Long id, UpdateStockTransferRequest request);

    StockTransferResponse postStockTransfer(Long orgId, Long id);

    StockTransferResponse cancelStockTransfer(Long orgId, Long id);
}
