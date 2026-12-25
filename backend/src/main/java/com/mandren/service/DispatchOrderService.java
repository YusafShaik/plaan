package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateDispatchOrderRequest;
import com.mandren.dto.request.UpdateDispatchOrderRequest;
import com.mandren.dto.response.DispatchOrderResponse;
import com.mandren.dto.response.DispatchPrepareResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.DispatchOrderStatus;

import java.util.List;

public interface DispatchOrderService {

    PageResponse<DispatchOrderResponse> getDispatchOrders(
            Long orgId, String search, DispatchOrderStatus status, Long salesOrderId, Pageable pageable
    );

    List<DispatchOrderResponse> getDispatchOrdersBySalesOrder(Long orgId, Long salesOrderId);

    DispatchOrderResponse getDispatchOrderById(Long orgId, Long id);

    String getNextDispatchNumber(Long orgId);

    DispatchPrepareResponse prepareDispatchForSalesOrder(Long orgId, Long salesOrderId);

    DispatchOrderResponse createDispatchOrder(Long orgId, CreateDispatchOrderRequest request);

    DispatchOrderResponse updateDispatchOrder(Long orgId, Long id, UpdateDispatchOrderRequest request);

    DispatchOrderResponse postDispatchOrder(Long orgId, Long id);

    void deleteDispatchOrder(Long orgId, Long id);

    byte[] generateDispatchOrderPdf(Long orgId, Long id);
}
