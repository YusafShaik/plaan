package com.mandren.dto.request;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;

import java.util.List;

public record GenerateItemVariantsRequest(
    @NotEmpty @Valid List<AttributeAxis> attributes
) {
    public record AttributeAxis(
        @NotBlank String name,
        @NotEmpty List<@NotBlank String> values
    ) {}
}
