package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreatePurchaseOrderRequest;
import com.mandren.dto.request.UpdatePurchaseOrderRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.PurchaseOrderResponse;
import com.mandren.dto.response.PurchaseOrderSummaryResponse;
import com.mandren.entity.PurchaseOrderStatus;

public interface PurchaseOrderService {

    PageResponse<PurchaseOrderResponse> getPurchaseOrders(
            Long orgId,
            String search,
            PurchaseOrderStatus status,
            Boolean overdue,
            Pageable pageable
    );

    PurchaseOrderResponse getPurchaseOrderById(Long orgId, Long id);

    String getNextPoNumber(Long orgId);

    PurchaseOrderSummaryResponse getSummary(Long orgId);

    PurchaseOrderResponse createPurchaseOrder(Long orgId, CreatePurchaseOrderRequest request);

    PurchaseOrderResponse updatePurchaseOrder(Long orgId, Long id, UpdatePurchaseOrderRequest request);

    PurchaseOrderResponse updateStatus(Long orgId, Long id, PurchaseOrderStatus status);

    byte[] generatePurchaseOrderPdf(Long orgId, Long id);
}
