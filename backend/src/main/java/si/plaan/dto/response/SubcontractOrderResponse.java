package si.plaan.dto.response;

import si.plaan.entity.SubcontractOrderStatus;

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
    LocalDateTime issuedAt,
    LocalDateTime receivedAt,
    List<MaterialLine> materials,
    List<OutputLine> outputs,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {
    public record MaterialLine(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal quantity,
        String unitOfMeasure
    ) {}

    public record OutputLine(
        Long id,
        Long itemId,
        String itemCode,
        String itemName,
        BigDecimal expectedQuantity,
        BigDecimal receivedQuantity,
        String unitOfMeasure
    ) {}
}
