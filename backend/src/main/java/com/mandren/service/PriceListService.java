package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreatePriceListRequest;
import com.mandren.dto.request.UpdatePriceListRequest;
import com.mandren.dto.response.*;

import java.util.List;

public interface PriceListService {

    PageResponse<PriceListResponse> getPriceLists(Long orgId, String search, Boolean active, Pageable pageable);

    PriceListResponse getById(Long orgId, Long id);

    String getNextCode(Long orgId);

    List<PriceListResponse> listActive(Long orgId);

    PriceListResponse create(Long orgId, CreatePriceListRequest request);

    PriceListResponse update(Long orgId, Long id, UpdatePriceListRequest request);

    void delete(Long orgId, Long id);

    ItemPriceLookupResponse lookupPrice(Long orgId, Long customerId, Long itemId);
}
