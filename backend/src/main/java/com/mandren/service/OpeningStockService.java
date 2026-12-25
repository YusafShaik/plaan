package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateOpeningStockRequest;
import com.mandren.dto.request.UpdateOpeningStockRequest;
import com.mandren.dto.response.OpeningStockResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.OpeningStockStatus;

public interface OpeningStockService {

    PageResponse<OpeningStockResponse> getOpeningStocks(
            Long orgId,
            String search,
            OpeningStockStatus status,
            Pageable pageable
    );

    OpeningStockResponse getOpeningStockById(Long orgId, Long id);

    String getNextOpeningStockNumber(Long orgId);

    OpeningStockResponse createOpeningStock(Long orgId, CreateOpeningStockRequest request);

    OpeningStockResponse updateOpeningStock(Long orgId, Long id, UpdateOpeningStockRequest request);

    OpeningStockResponse postOpeningStock(Long orgId, Long id);

    OpeningStockResponse cancelOpeningStock(Long orgId, Long id);
}
