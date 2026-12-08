package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreateRoutingRequest;
import si.plaan.dto.request.UpdateRoutingRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.RoutingResponse;
import si.plaan.entity.RoutingStatus;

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
