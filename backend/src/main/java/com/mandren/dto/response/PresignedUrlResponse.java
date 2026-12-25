package com.mandren.dto.response;

import java.time.Instant;

public record PresignedUrlResponse(
        String url,
        String method,
        String storageKey,
        String storageProvider,
        Instant expiresAt
) {}
