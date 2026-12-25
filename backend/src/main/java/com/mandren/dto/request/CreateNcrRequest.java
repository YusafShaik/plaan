package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;
import com.mandren.entity.NcrSeverity;
import com.mandren.entity.NcrSourceType;

import java.math.BigDecimal;

public record CreateNcrRequest(
        @NotNull NcrSourceType sourceType,
        Long sourceId,
        String sourceRefNumber,
        @NotNull Long itemId,
        String lotNumber,
        BigDecimal defectQty,
        NcrSeverity severity,
        String defectDescription,
        Long ownerId,
        String ownerName
) {}
