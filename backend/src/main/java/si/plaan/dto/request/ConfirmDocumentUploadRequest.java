package si.plaan.dto.request;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import si.plaan.entity.DocumentEntityType;

public record ConfirmDocumentUploadRequest(
        @NotNull DocumentEntityType entityType,
        @NotNull Long entityId,
        @NotBlank String storageKey,
        @NotBlank String fileName,
        @NotBlank String contentType,
        @NotNull Long sizeBytes,
        String drawingNumber,
        String revision,
        String notes
) {}
