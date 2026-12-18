package si.plaan.dto.request;

import jakarta.validation.constraints.NotNull;
import si.plaan.entity.IpqcDisposition;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RecordIpqcRequest(
        @NotNull Long productionOrderId,
        @NotNull Long operationId,
        LocalDate inspectionDate,
        BigDecimal sampleSize,
        BigDecimal inspectedQty,
        BigDecimal passedQty,
        BigDecimal failedQty,
        BigDecimal reworkQty,
        String checkpointParameters,
        String measuredValues,
        @NotNull IpqcDisposition disposition,
        String notes
) {}
