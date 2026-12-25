package com.mandren.dto.response;

import com.mandren.entity.InspectionParameterResult;

public record IncomingInspectionParameterResponse(
    Long id,
    String parameterName,
    String acceptanceCriteria,
    InspectionParameterResult result,
    int sortOrder
) {}
