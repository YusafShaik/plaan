package si.plaan.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.List;

public record ReceiveSubcontractOrderRequest(
    @NotEmpty @Valid List<ReceiveLine> outputs
) {
    public record ReceiveLine(
        @NotNull Long outputLineId,
        @NotNull BigDecimal receivedQuantity
    ) {}
}
