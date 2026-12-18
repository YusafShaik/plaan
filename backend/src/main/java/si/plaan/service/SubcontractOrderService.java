package si.plaan.service;

import org.springframework.data.domain.Pageable;
import si.plaan.dto.request.CreateSubcontractOrderRequest;
import si.plaan.dto.request.ReceiveSubcontractOrderRequest;
import si.plaan.dto.request.UpdateSubcontractOrderRequest;
import si.plaan.dto.response.PageResponse;
import si.plaan.dto.response.SubcontractOrderResponse;
import si.plaan.dto.response.VendorStockAgingRowResponse;
import si.plaan.entity.SubcontractOrderStatus;

import java.math.BigDecimal;
import java.util.List;

public interface SubcontractOrderService {
    PageResponse<SubcontractOrderResponse> list(Long orgId, String search, SubcontractOrderStatus status, Pageable pageable);
    SubcontractOrderResponse get(Long orgId, Long id);
    String getNextJobNumber(Long orgId);
    SubcontractOrderResponse create(Long orgId, CreateSubcontractOrderRequest request);
    SubcontractOrderResponse update(Long orgId, Long id, UpdateSubcontractOrderRequest request);
    SubcontractOrderResponse issue(Long orgId, Long id);
    SubcontractOrderResponse receive(Long orgId, Long id, ReceiveSubcontractOrderRequest request);
    void cancel(Long orgId, Long id);
    SubcontractOrderResponse generateServicePurchaseOrder(Long orgId, Long id, BigDecimal overrideRatePerUnit);
    List<VendorStockAgingRowResponse> getVendorAgingReport(Long orgId);
    byte[] generateSec143ChallanPdf(Long orgId, Long id);
}
