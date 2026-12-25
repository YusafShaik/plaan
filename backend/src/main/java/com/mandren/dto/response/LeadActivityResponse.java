package com.mandren.dto.response;

import com.mandren.entity.LeadActivityType;

import java.time.LocalDate;
import java.time.LocalDateTime;

public record LeadActivityResponse(
    Long id,
    LeadActivityType type,
    String summary,
    LocalDate nextFollowUpDate,
    Long createdById,
    String createdByName,
    LocalDateTime createdAt
) {}
