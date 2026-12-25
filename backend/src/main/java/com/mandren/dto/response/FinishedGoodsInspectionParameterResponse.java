package com.mandren.dto.response;

import com.mandren.entity.InspectionParameterResult;

public record FinishedGoodsInspectionParameterResponse(
    Long id,
    String parameterName,
    String acceptanceCriteria,
    InspectionParameterResult result,
    int sortOrder
) {}
