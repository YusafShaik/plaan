package si.plaan.dto.request;

import jakarta.validation.constraints.NotNull;
import si.plaan.entity.NcrSeverity;
import si.plaan.entity.NcrSourceType;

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
