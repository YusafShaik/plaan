package com.mandren.service;

import org.springframework.data.domain.Pageable;
import com.mandren.dto.request.CompleteMaintenanceWorkOrderRequest;
import com.mandren.dto.request.CreateMaintenanceWorkOrderRequest;
import com.mandren.dto.request.StartMaintenanceWorkOrderRequest;
import com.mandren.dto.response.EquipmentMaintenanceHistoryItemResponse;
import com.mandren.dto.response.MaintenanceWorkOrderResponse;
import com.mandren.dto.response.MaintenanceWorkOrderSummaryResponse;
import com.mandren.dto.response.PageResponse;
import com.mandren.entity.MaintenanceWorkOrderStatus;
import com.mandren.entity.MaintenanceWorkOrderType;

import java.time.Instant;
import java.util.List;

public interface MaintenanceWorkOrderService {

    PageResponse<MaintenanceWorkOrderResponse> getWorkOrders(
            Long orgId,
            String search,
            MaintenanceWorkOrderStatus status,
            MaintenanceWorkOrderType type,
            Long equipmentId,
            Pageable pageable);

    MaintenanceWorkOrderSummaryResponse getSummary(Long orgId);

    List<EquipmentMaintenanceHistoryItemResponse> getHistoryByEquipment(Long orgId, Long equipmentId);

    MaintenanceWorkOrderResponse getById(Long orgId, Long id);

    String getNextWorkOrderNumber(Long orgId);

    MaintenanceWorkOrderResponse create(Long orgId, CreateMaintenanceWorkOrderRequest request);

    void schedulePreventiveWorkOrder(Long planId, Instant now, int leadDays);

    MaintenanceWorkOrderResponse start(Long orgId, Long id, StartMaintenanceWorkOrderRequest request);

    MaintenanceWorkOrderResponse complete(Long orgId, Long id, CompleteMaintenanceWorkOrderRequest request);

    MaintenanceWorkOrderResponse cancel(Long orgId, Long id);

    boolean hasUnresolvedWorkOrders(Long orgId, Long equipmentId);
}
