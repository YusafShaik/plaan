package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;

import java.util.List;

public record UpdatePriceListRequest(
    @NotBlank String name,
    String notes,
    Boolean active,
    @Valid List<PriceListItemRequest> items
) {}
