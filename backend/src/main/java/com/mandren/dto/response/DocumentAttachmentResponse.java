package com.mandren.dto.response;

import com.mandren.entity.DocumentEntityType;

import java.time.LocalDateTime;

public record DocumentAttachmentResponse(
        Long id,
        DocumentEntityType entityType,
        Long entityId,
        String drawingNumber,
        String revision,
        boolean latest,
        String fileName,
        String contentType,
        Long sizeBytes,
        String storageKey,
        String storageProvider,
        String checksumSha256,
        String notes,
        String uploadedBy,
        String downloadUrl,
        String previewUrl,
        LocalDateTime createdAt
) {}
