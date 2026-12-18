package si.plaan.dto.response;

import si.plaan.entity.NcrSeverity;
import si.plaan.entity.NcrSourceType;
import si.plaan.entity.NcrStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record NonConformanceReportResponse(
        Long id,
        String ncrNumber,
        NcrSourceType sourceType,
        Long sourceId,
        String sourceRefNumber,
        Long itemId,
        String itemCode,
        String itemName,
        String lotNumber,
        BigDecimal defectQty,
        NcrSeverity severity,
        String defectDescription,
        String rootCause,
        String correctiveAction,
        String preventiveAction,
        Long ownerId,
        String ownerName,
        NcrStatus status,
        LocalDateTime closedAt,
        String closedBy,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
