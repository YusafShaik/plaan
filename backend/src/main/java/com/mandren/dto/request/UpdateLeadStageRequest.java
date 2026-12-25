package com.mandren.dto.request;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.mandren.entity.LeadStage;

public record UpdateLeadStageRequest(
    @NotNull(message = "Stage is required")
    LeadStage stage,

    @Size(max = 150, message = "Lost reason cannot exceed 150 characters")
    String lostReason,

    @Size(max = 500, message = "Lost notes cannot exceed 500 characters")
    String lostNotes,

    Long version
) {}
