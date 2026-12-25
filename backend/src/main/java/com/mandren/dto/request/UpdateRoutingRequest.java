package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;

import java.util.List;

public record UpdateRoutingRequest(
    @NotNull Long productId,
    String notes,
    boolean saveAndActivate,
    boolean enforceSequence,
    @Valid List<RoutingOperationRequest> operations
) {
    public UpdateRoutingRequest(
            Long productId,
            String notes,
            boolean saveAndActivate,
            List<RoutingOperationRequest> operations) {
        this(productId, notes, saveAndActivate, false, operations);
    }
}
