package com.mandren.dto.request;

public record MfaDisableRequest(String currentPassword, String totpCode) {}
