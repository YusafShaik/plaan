package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

public record ChangeSubscriptionPlanRequest(@NotBlank String planCode) {}
