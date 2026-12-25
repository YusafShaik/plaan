package com.mandren.dto.response;

public record ForgotPasswordResponse(
        boolean accepted,
        String message,
        String devResetToken
) {}
