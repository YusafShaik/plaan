package com.mandren.service;

import com.mandren.dto.request.ItemTypeRequest;
import com.mandren.dto.response.ItemTypeResponse;

import java.util.List;

public interface ItemTypeService {
    List<ItemTypeResponse> getItemTypes(Long orgId);
    ItemTypeResponse createItemType(Long orgId, ItemTypeRequest request);
}
