package com.mandren.util;

import java.util.Base64;
import java.util.Locale;
import java.util.Set;

public final class AttachmentLimits {

    public static final int MAX_BYTES = 25 * 1024 * 1024; // 25 MB for drawings/attachments

    private static final Set<String> ALLOWED_EXTENSIONS = Set.of(
            "pdf", "png", "jpg", "jpeg", "gif", "webp",
            "step", "stp", "dxf", "dwg", "xlsx", "csv"
    );

    private static final Set<String> ALLOWED_MIME_TYPES = Set.of(
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/gif",
            "image/webp",
            "model/step",
            "application/step",
            "image/vnd.dxf",
            "application/dxf",
            "image/vnd.dwg",
            "application/acad",
            "application/dwg",
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "text/csv",
            "application/csv",
            "text/plain",
            "application/octet-stream"
    );

    private AttachmentLimits() {}

    public static void validateMetadata(String fileName, String contentType, long sizeBytes) {
        if (fileName == null || fileName.isBlank()) {
            throw new IllegalArgumentException("Attachment file name is required");
        }
        if (fileName.contains("\"") || fileName.contains("\r") || fileName.contains("\n")
                || fileName.contains("/") || fileName.contains("\\") || fileName.contains("..")) {
            throw new IllegalArgumentException("Attachment file name contains invalid characters");
        }
        String ext = extensionOf(fileName);
        if (!ALLOWED_EXTENSIONS.contains(ext)) {
            throw new IllegalArgumentException(
                    "Unsupported file type '." + ext + "'. Allowed: PDF, PNG, JPG, STEP, DXF, DWG, XLSX, CSV.");
        }
        if (contentType != null && !contentType.isBlank()) {
            String mime = contentType.toLowerCase(Locale.ROOT).split(";")[0].trim();
            if (!ALLOWED_MIME_TYPES.contains(mime)) {
                throw new IllegalArgumentException("Attachment MIME type not allowed: " + mime);
            }
        }
        if (sizeBytes <= 0) {
            throw new IllegalArgumentException("Attachment file cannot be empty");
        }
        if (sizeBytes > MAX_BYTES) {
            throw new IllegalArgumentException("Attachment exceeds maximum size of 25 MB");
        }
    }

    public static byte[] decodeAndValidateBase64(String fileName, String contentType, String dataUrlOrBase64) {
        String data = dataUrlOrBase64;
        if (data.contains(",")) {
            data = data.substring(data.indexOf(',') + 1);
        }
        byte[] bytes;
        try {
            bytes = Base64.getDecoder().decode(data);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Attachment data is not valid base64");
        }
        validateMetadata(
                fileName != null ? fileName : "attachment.pdf",
                contentType,
                bytes.length);
        return bytes;
    }

    public static void validate(String fileName, String contentType, String dataUrlOrBase64) {
        if (dataUrlOrBase64 == null || dataUrlOrBase64.isBlank()) {
            return;
        }
        decodeAndValidateBase64(fileName, contentType, dataUrlOrBase64);
    }

    private static String extensionOf(String fileName) {
        int idx = fileName.lastIndexOf('.');
        return idx >= 0 && idx < fileName.length() - 1
                ? fileName.substring(idx + 1).toLowerCase(Locale.ROOT)
                : "";
    }
}
