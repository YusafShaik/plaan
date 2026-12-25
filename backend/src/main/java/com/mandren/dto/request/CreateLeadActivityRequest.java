package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.mandren.entity.LeadActivityType;

import java.time.LocalDate;

public record CreateLeadActivityRequest(
    @NotNull(message = "Activity type is required")
    LeadActivityType type,

    @NotBlank(message = "Summary is required")
    @Size(max = 500, message = "Summary cannot exceed 500 characters")
    String summary,

    LocalDate nextFollowUpDate,

    @Size(max = 500, message = "Next action note cannot exceed 500 characters")
    String nextActionNote
) {}
