package com.mandren.dto.request;

import jakarta.validation.constraints.NotBlank;

public record MfaConfirmRequest(@NotBlank String secret, @NotBlank String totpCode) {}
