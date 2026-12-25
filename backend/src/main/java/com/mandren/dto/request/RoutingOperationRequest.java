package com.mandren.dto.request;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record RoutingOperationRequest(
    Integer sequenceNo,
    @NotBlank String operationName,
    @NotNull Long workCenterId,
    @DecimalMin(value = "0") BigDecimal standardMinutes,
    String notes,
    Boolean ipqcRequired
) {
    public RoutingOperationRequest(
            Integer sequenceNo, String operationName, Long workCenterId,
            BigDecimal standardMinutes, String notes) {
        this(sequenceNo, operationName, workCenterId, standardMinutes, notes, false);
    }
}
