package si.plaan.dto.response;

import si.plaan.entity.ProductionOrderOperationStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record ProductionOrderOperationResponse(
    Long id,
    int sequenceNo,
    String operationName,
    String workCenterCode,
    String workCenterName,
    BigDecimal standardMinutes,
    ProductionOrderOperationStatus status,
    LocalDateTime completedAt,
    String completedBy
) {}
