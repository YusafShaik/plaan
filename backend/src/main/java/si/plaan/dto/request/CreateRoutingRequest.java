package si.plaan.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record CreateRoutingRequest(
    String routingCode,
    @NotNull Long productId,
    String notes,
    boolean saveAndActivate,
    @Valid List<RoutingOperationRequest> operations
) {}
