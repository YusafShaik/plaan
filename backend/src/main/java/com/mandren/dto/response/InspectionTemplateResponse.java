package com.mandren.dto.response;

import com.mandren.entity.InspectionTemplateStatus;
import com.mandren.entity.InspectionType;

import java.time.LocalDateTime;
import java.util.List;

public record InspectionTemplateResponse(
    Long id,
    String templateCode,
    String templateName,
    Long itemId,
    String itemCode,
    String itemName,
    InspectionType inspectionType,
    InspectionTemplateStatus status,
    String notes,
    int parametersCount,
    List<InspectionTemplateParameterResponse> parameters,
    LocalDateTime createdAt,
    LocalDateTime updatedAt
) {}
