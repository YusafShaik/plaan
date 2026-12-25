package com.mandren.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import com.mandren.dto.request.ConfirmDocumentUploadRequest;
import com.mandren.dto.request.PresignUploadRequest;
import com.mandren.dto.response.ApiResponse;
import com.mandren.dto.response.BackfillDocumentsResultResponse;
import com.mandren.dto.response.DocumentAttachmentResponse;
import com.mandren.dto.response.PresignedUrlResponse;
import com.mandren.entity.DocumentEntityType;
import com.mandren.security.CustomUserDetails;
import com.mandren.service.DocumentAttachmentService;
import com.mandren.service.ObjectStorageService;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/v1/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentAttachmentService documentService;
    private final ObjectStorageService objectStorageService;

    @GetMapping
    public ResponseEntity<ApiResponse<List<DocumentAttachmentResponse>>> list(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam DocumentEntityType entityType,
            @RequestParam Long entityId,
            @RequestParam(defaultValue = "false") boolean latestOnly) {
        return ResponseEntity.ok(ApiResponse.success(
                documentService.listForEntity(userDetails.getOrganizationId(), entityType, entityId, latestOnly)));
    }

    @GetMapping("/production-order/{orderId}/drawings")
    public ResponseEntity<ApiResponse<List<DocumentAttachmentResponse>>> listProductionOrderDrawings(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long orderId) {
        return ResponseEntity.ok(ApiResponse.success(
                documentService.listProductionOrderDrawings(userDetails.getOrganizationId(), orderId)));
    }

    @PostMapping(value = "/upload", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ApiResponse<DocumentAttachmentResponse>> upload(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @RequestParam DocumentEntityType entityType,
            @RequestParam Long entityId,
            @RequestParam(required = false) String drawingNumber,
            @RequestParam(required = false) String revision,
            @RequestParam(required = false) String notes,
            @RequestPart("file") MultipartFile file) throws IOException {
        DocumentAttachmentResponse saved = documentService.storeBytes(
                userDetails.getOrganizationId(),
                entityType,
                entityId,
                file.getOriginalFilename(),
                file.getContentType(),
                file.getBytes(),
                drawingNumber,
                revision,
                notes,
                userDetails.getUsername());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Document uploaded", saved));
    }

    @PostMapping("/presign-upload")
    public ResponseEntity<ApiResponse<PresignedUrlResponse>> presignUpload(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody PresignUploadRequest req) {
        return ResponseEntity.ok(ApiResponse.success(
                documentService.presignUpload(userDetails.getOrganizationId(), req)));
    }

    @PostMapping("/confirm-upload")
    public ResponseEntity<ApiResponse<DocumentAttachmentResponse>> confirmUpload(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @Valid @RequestBody ConfirmDocumentUploadRequest req) {
        DocumentAttachmentResponse saved = documentService.confirmUpload(
                userDetails.getOrganizationId(), req, userDetails.getUsername());
        return ResponseEntity.status(HttpStatus.CREATED).body(ApiResponse.success("Document confirmed", saved));
    }

    @GetMapping("/{id}/presign-download")
    public ResponseEntity<ApiResponse<PresignedUrlResponse>> presignDownload(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean inline) {
        return ResponseEntity.ok(ApiResponse.success(
                documentService.presignDownload(userDetails.getOrganizationId(), id, inline)));
    }

    @GetMapping("/{id}/download")
    public ResponseEntity<byte[]> downloadAuthenticated(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id,
            @RequestParam(defaultValue = "false") boolean inline) {
        DocumentAttachmentService.LoadedBlob blob = documentService.loadContent(userDetails.getOrganizationId(), id);
        return buildBlobResponse(blob, inline);
    }

    /** Signed time-limited pre-signed GET endpoint (local mode) supporting inline PDF/image preview tags. */
    @GetMapping("/presigned/{id}")
    public ResponseEntity<byte[]> downloadPresigned(
            @PathVariable Long id,
            @RequestParam Long orgId,
            @RequestParam(defaultValue = "false") boolean inline,
            @RequestParam long exp,
            @RequestParam String sig) {
        if (!objectStorageService.verifyDownloadToken(id, orgId, inline, exp, sig)) {
            throw new AccessDeniedException("Invalid or expired pre-signed download signature");
        }
        DocumentAttachmentService.LoadedBlob blob = documentService.loadContent(orgId, id);
        return buildBlobResponse(blob, inline);
    }

    /** Signed time-limited pre-signed PUT target (local mode) matching S3 direct upload flow. */
    @PutMapping("/presigned-upload")
    public ResponseEntity<Void> uploadPresigned(
            @RequestParam String key,
            @RequestParam(defaultValue = "application/octet-stream") String contentType,
            @RequestParam long exp,
            @RequestParam String sig,
            HttpServletRequest request) throws IOException {
        if (!objectStorageService.verifyUploadToken(key, exp, sig)) {
            throw new AccessDeniedException("Invalid or expired pre-signed upload signature");
        }
        if (documentService.isStorageKeyConfirmed(key)) {
            throw new AccessDeniedException("Document upload key has already been confirmed and cannot be overwritten");
        }
        byte[] bytes = readBoundedBody(request, com.mandren.util.AttachmentLimits.MAX_BYTES);
        String fileName = key.contains("/") ? key.substring(key.lastIndexOf('/') + 1) : key;
        com.mandren.util.AttachmentLimits.validateMetadata(fileName, contentType, bytes.length);
        objectStorageService.putObject(key, bytes, contentType);
        return ResponseEntity.ok().build();
    }

    private static byte[] readBoundedBody(HttpServletRequest request, int maxBytes) throws IOException {
        long contentLength = request.getContentLengthLong();
        if (contentLength > maxBytes) {
            throw new IllegalArgumentException("File exceeds maximum allowed size of " + (maxBytes / (1024 * 1024)) + " MB");
        }
        try (var in = request.getInputStream(); var out = new java.io.ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int total = 0;
            int read;
            while ((read = in.read(buf)) != -1) {
                total += read;
                if (total > maxBytes) {
                    throw new IllegalArgumentException("File exceeds maximum allowed size of " + (maxBytes / (1024 * 1024)) + " MB");
                }
                out.write(buf, 0, read);
            }
            return out.toByteArray();
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasAuthority('RECORD_DELETE')")
    public ResponseEntity<ApiResponse<Void>> delete(
            @AuthenticationPrincipal CustomUserDetails userDetails,
            @PathVariable Long id) {
        documentService.delete(userDetails.getOrganizationId(), id);
        return ResponseEntity.ok(ApiResponse.success("Document deleted", null));
    }

    @PostMapping("/backfill-legacy")
    @PreAuthorize("hasAnyRole('ADMIN', 'ORG_ADMIN')")
    public ResponseEntity<ApiResponse<BackfillDocumentsResultResponse>> backfillLegacy(
            @AuthenticationPrincipal CustomUserDetails userDetails) {
        BackfillDocumentsResultResponse result = documentService.backfillLegacyAttachments(userDetails.getOrganizationId());
        return ResponseEntity.ok(ApiResponse.success("Legacy attachments migrated", result));
    }

    private ResponseEntity<byte[]> buildBlobResponse(DocumentAttachmentService.LoadedBlob blob, boolean inline) {
        ContentDisposition disp = (inline ? ContentDisposition.inline() : ContentDisposition.attachment())
                .filename(blob.fileName(), StandardCharsets.UTF_8)
                .build();
        MediaType mediaType;
        try {
            mediaType = MediaType.parseMediaType(blob.contentType());
        } catch (Exception ex) {
            mediaType = MediaType.APPLICATION_OCTET_STREAM;
        }
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disp.toString())
                .contentType(mediaType)
                .contentLength(blob.bytes().length)
                .body(blob.bytes());
    }
}
