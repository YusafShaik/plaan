package com.mandren.dto.response;

import com.mandren.entity.ApprovalState;
import com.mandren.entity.PurchaseOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

public record PurchaseOrderResponse(
    Long id,
    String poNumber,
    Long supplierId,
    String supplierCode,
    String supplierName,
    Long receivingWarehouseId,
    String warehouseCode,
    String warehouseName,
    LocalDate orderDate,
    LocalDate expectedDeliveryDate,
    String notes,
    PurchaseOrderStatus status,
    ApprovalState approvalState,
    BigDecimal subtotal,
    BigDecimal discountAmount,
    BigDecimal taxAmount,
    BigDecimal cgstAmount,
    BigDecimal sgstAmount,
    BigDecimal igstAmount,
    String gstMode,
    List<HsnTaxSummaryResponse> hsnSummary,
    BigDecimal totalAmount,
    String currency,
    int itemsCount,
    List<PurchaseOrderItemResponse> items,
    Map<String, Object> customFields,
    Long purchaseRequisitionId,
    Long rfqId,
    Long pendingGrnId,
    String pendingGrnNumber,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
