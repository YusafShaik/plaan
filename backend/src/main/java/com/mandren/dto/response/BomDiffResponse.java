package com.mandren.dto.response;

import java.math.BigDecimal;
import java.util.List;

public record BomDiffResponse(
        Long fromBomId,
        String fromBomCode,
        String fromRevision,
        BigDecimal fromOutputQuantity,
        BigDecimal fromExpectedYieldPercent,
        Long toBomId,
        String toBomCode,
        String toRevision,
        BigDecimal toOutputQuantity,
        BigDecimal toExpectedYieldPercent,
        int addedCount,
        int removedCount,
        int changedCount,
        int unchangedCount,
        List<BomDiffLine> lines
) {
    public enum DiffType { ADDED, REMOVED, CHANGED, UNCHANGED }

    public record BomDiffLine(
            Long materialId,
            String materialCode,
            String materialName,
            String unitOfMeasure,
            DiffType changeType,
            BigDecimal fromQuantity,
            BigDecimal toQuantity,
            BigDecimal deltaQuantity
    ) {}
}
