package com.mandren.dto.response;

import com.mandren.entity.EcoStatus;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record EcoResponse(
        Long id,
        String ecoNumber,
        Long itemId,
        String itemCode,
        String itemName,
        Long fromBomId,
        String fromBomCode,
        String fromRevision,
        Long toBomId,
        String toBomCode,
        String toRevision,
        String reason,
        String changeSummary,
        String impactNotes,
        EcoStatus status,
        LocalDate effectiveDate,
        String approvedBy,
        LocalDateTime approvedAt,
        String implementedBy,
        LocalDateTime implementedAt,
        String rejectedReason,
        LocalDateTime createdAt,
        LocalDateTime updatedAt
) {}
