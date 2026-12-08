package si.plaan.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;
import java.util.List;

public record CreateSubcontractOrderRequest(
    String jobNumber,
    @NotNull Long supplierId,
    @NotNull Long issueWarehouseId,
    @NotNull Long receiveWarehouseId,
    @NotNull LocalDate jobDate,
    LocalDate expectedReturnDate,
    String notes,
    @NotEmpty @Valid List<SubcontractLineRequest> materials,
    @NotEmpty @Valid List<SubcontractLineRequest> outputs
) {}
