package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreateSubcontractOrderRequest;
import si.plaan.dto.request.ReceiveSubcontractOrderRequest;
import si.plaan.dto.request.UpdateSubcontractOrderRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.SubcontractOrderResponse;
import si.plaan.entity.SubcontractOrderStatus;

public interface SubcontractOrderService {
    PageResponse<SubcontractOrderResponse> list(Long orgId, String search, SubcontractOrderStatus status, Pageable pageable);
    SubcontractOrderResponse get(Long orgId, Long id);
    String getNextJobNumber(Long orgId);
    SubcontractOrderResponse create(Long orgId, CreateSubcontractOrderRequest request);
    SubcontractOrderResponse update(Long orgId, Long id, UpdateSubcontractOrderRequest request);
    SubcontractOrderResponse issue(Long orgId, Long id);
    SubcontractOrderResponse receive(Long orgId, Long id, ReceiveSubcontractOrderRequest request);
    void cancel(Long orgId, Long id);
}
