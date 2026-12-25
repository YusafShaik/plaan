package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;
import com.mandren.entity.InspectionParameterResult;

public record IncomingInspectionParameterResultRequest(
    @NotNull(message = "Parameter id is required")
    Long parameterId,
    InspectionParameterResult result
) {}
