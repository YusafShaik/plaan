package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateRoutingRequest;
import com.mandren.dto.request.UpdateRoutingRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.RoutingResponse;
import com.mandren.entity.RoutingStatus;

public interface RoutingService {
    PageResponse<RoutingResponse> getRoutings(Long orgId, String search, RoutingStatus status, Pageable pageable);
    RoutingResponse getById(Long orgId, Long id);
    RoutingResponse getActiveForProduct(Long orgId, Long productId);
    String getNextCode(Long orgId);
    RoutingResponse create(Long orgId, CreateRoutingRequest request);
    RoutingResponse update(Long orgId, Long id, UpdateRoutingRequest request);
    RoutingResponse activate(Long orgId, Long id);
    RoutingResponse deactivate(Long orgId, Long id);
    void deleteDraft(Long orgId, Long id);
}
