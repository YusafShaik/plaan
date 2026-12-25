package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record CreateRoutingRequest(
    String routingCode,
    @NotNull Long productId,
    String notes,
    boolean saveAndActivate,
    boolean enforceSequence,
    @Valid List<RoutingOperationRequest> operations
) {
    public CreateRoutingRequest(
            String routingCode,
            Long productId,
            String notes,
            boolean saveAndActivate,
            List<RoutingOperationRequest> operations) {
        this(routingCode, productId, notes, saveAndActivate, false, operations);
    }
}
