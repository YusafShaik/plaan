package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateItemRequest;
import com.mandren.dto.request.GenerateItemVariantsRequest;
import com.mandren.dto.request.UpdateItemRequest;
import com.mandren.dto.response.ItemResponse;
import com.mandren.dto.response.ItemSummaryResponse;
import com.mandren.dto.response.PageResponse;

import java.util.List;

public interface ItemService {
    PageResponse<ItemResponse> getItems(Long orgId, String search, Long typeId, Boolean active, Long parentItemId, Pageable pageable);
    ItemResponse lookupByCode(Long orgId, String code, boolean activeOnly);
    ItemSummaryResponse getSummary(Long orgId);
    ItemResponse createItem(Long orgId, CreateItemRequest request);
    ItemResponse updateItem(Long orgId, Long itemId, UpdateItemRequest request);
    ItemResponse toggleStatus(Long orgId, Long itemId);
    List<ItemResponse> generateVariants(Long orgId, Long parentItemId, GenerateItemVariantsRequest request);
}
