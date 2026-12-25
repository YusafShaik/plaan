package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CreateSalesOrderRequest;
import com.mandren.dto.request.UpdateSalesOrderRequest;
import com.mandren.dto.response.PageResponse;
import com.mandren.dto.response.SalesOrderResponse;
import com.mandren.dto.response.SalesOrderStockAvailabilityResponse;
import com.mandren.dto.response.SalesOrderSummaryResponse;
import com.mandren.entity.SalesOrderStatus;

public interface SalesOrderService {

    PageResponse<SalesOrderResponse> getSalesOrders(Long orgId, String search, SalesOrderStatus status, Long customerId, Pageable pageable);

    SalesOrderResponse getSalesOrderById(Long orgId, Long id);

    SalesOrderSummaryResponse getSummary(Long orgId);

    String getNextSalesOrderNumber(Long orgId);

    SalesOrderResponse createSalesOrder(Long orgId, CreateSalesOrderRequest request);

    SalesOrderResponse updateSalesOrder(Long orgId, Long id, UpdateSalesOrderRequest request);

    SalesOrderResponse confirmSalesOrder(Long orgId, Long id);

    SalesOrderResponse cancelSalesOrder(Long orgId, Long id);

    SalesOrderStockAvailabilityResponse checkStockAvailability(Long orgId, Long id);

    void deleteSalesOrder(Long orgId, Long id);

    byte[] generateSalesOrderPdf(Long orgId, Long id);
}
