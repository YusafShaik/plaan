package com.mandren.dto.response;

import com.mandren.entity.SubcontractOrderStatus;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public record SubcontractOrderResponse(
    Long id,
    String jobNumber,
    Long supplierId,
    String supplierCode,
    String supplierName,
    Long issueWarehouseId,
    String issueWarehouseCode,
    String issueWarehouseName,
    Long receiveWarehouseId,
    String receiveWarehouseCode,
    String receiveWarehouseName,
    LocalDate jobDate,
    LocalDate expectedReturnDate,
    String notes,
    SubcontractOrderStatus status,
    BigDecimal serviceChargePerUnit,
    Long linkedPurchaseOrderId,
    Long linkedPurchaseInvoiceId,
    String challanNumber,
    LocalDate challanDate,
    String issuedLotNumber,
    LocalDate issuedExpiryDate,
    LocalDateTime issuedAt,
    LocalDateTime receivedAt,
    List<MaterialLine> materials,
    List<OutputLine> outputs,
    List<ReceiptSummary> receipts,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {
    public record MaterialLine(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal quantity,
        String unitOfMeasure,
        String lotNumber,
        LocalDate expiryDate
    ) {}

    public record OutputLine(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal expectedQuantity,
        BigDecimal receivedQuantity,
        BigDecimal rejectedQuantity,
        BigDecimal scrapQuantity,
        BigDecimal remainingQuantity,
        String unitOfMeasure
    ) {}

    public record ReceiptSummary(
        Long id,
        String receiptNumber,
        LocalDate receivedDate,
        String lotNumber,
        LocalDate expiryDate,
        String notes,
        List<ReceiptLine> items
    ) {}

    public record ReceiptLine(
        Long id,
        Long outputLineId,
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal receivedQuantity,
        BigDecimal rejectedQuantity,
        BigDecimal scrapQuantity,
        String lotNumber,
        LocalDate expiryDate
    ) {}
}
