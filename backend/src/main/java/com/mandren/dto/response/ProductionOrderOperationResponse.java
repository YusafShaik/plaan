package com.mandren.dto.response;

import com.mandren.entity.IpqcDisposition;
import com.mandren.entity.ProductionOrderOperationStatus;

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
    boolean enforceSequence,
    boolean ipqcRequired,
    IpqcDisposition latestIpqcDisposition,
    LocalDateTime startedAt,
    LocalDateTime pausedAt,
    BigDecimal accumulatedMinutes,
    BigDecimal setupMinutes,
    BigDecimal actualMinutes,
    BigDecimal scrapQty,
    Long operatorId,
    String operatorName,
    LocalDateTime completedAt,
    String completedBy,
    LocalDateTime scheduledStartAt,
    LocalDateTime scheduledEndAt
) {
    public ProductionOrderOperationResponse(
            Long id, int sequenceNo, String operationName, String workCenterCode, String workCenterName,
            BigDecimal standardMinutes, ProductionOrderOperationStatus status, boolean enforceSequence,
            boolean ipqcRequired, IpqcDisposition latestIpqcDisposition, LocalDateTime startedAt,
            LocalDateTime pausedAt, BigDecimal accumulatedMinutes, BigDecimal setupMinutes,
            BigDecimal actualMinutes, BigDecimal scrapQty, Long operatorId, String operatorName,
            LocalDateTime completedAt, String completedBy) {
        this(id, sequenceNo, operationName, workCenterCode, workCenterName, standardMinutes, status,
                enforceSequence, ipqcRequired, latestIpqcDisposition, startedAt, pausedAt,
                accumulatedMinutes, setupMinutes, actualMinutes, scrapQty, operatorId, operatorName,
                completedAt, completedBy, null, null);
    }
}
