package si.plaan.dto.request;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record SubcontractLineRequest(
    @NotNull Long itemId,
    @NotNull BigDecimal quantity
) {}
