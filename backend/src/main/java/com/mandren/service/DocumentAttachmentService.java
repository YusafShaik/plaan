package com.mandren.service;

import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.mandren.dto.request.ConfirmDocumentUploadRequest;
import com.mandren.dto.request.PresignUploadRequest;
import com.mandren.dto.response.BackfillDocumentsResultResponse;
import com.mandren.dto.response.DocumentAttachmentResponse;
import com.mandren.dto.response.PresignedUrlResponse;
import com.mandren.entity.*;
import com.mandren.exception.ResourceNotFoundException;
import com.mandren.repository.*;
import com.mandren.security.CustomUserDetails;
import com.mandren.util.AttachmentLimits;

import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class DocumentAttachmentService {

    private final DocumentAttachmentRepository documentRepository;
    private final OrganizationRepository organizationRepository;
    private final ObjectStorageService objectStorageService;
    private final OrganizationConfigService organizationConfigService;
    private final ProductionOrderRepository productionOrderRepository;
    private final RoutingRepository routingRepository;
    private final PurchaseInvoiceRepository purchaseInvoiceRepository;
    private final ExpenseRepository expenseRepository;

    public record LoadedBlob(String fileName, String contentType, byte[] bytes) {}

    @Transactional(readOnly = true)
    public List<DocumentAttachmentResponse> listForEntity(
            Long orgId, DocumentEntityType entityType, Long entityId, boolean latestOnly) {
        requireOrg(orgId);
        requireEntityAccess(orgId, entityType, false);
        List<DocumentAttachment> docs = latestOnly
                ? documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
                        orgId, entityType, entityId)
                : documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(
                        orgId, entityType, entityId);
        return docs.stream().map(d -> map(orgId, d)).toList();
    }

    @Transactional(readOnly = true)
    public List<DocumentAttachmentResponse> listProductionOrderDrawings(Long orgId, Long orderId) {
        requireOrg(orgId);
        requireEntityAccess(orgId, DocumentEntityType.PRODUCTION_ORDER, false);
        ProductionOrder order = productionOrderRepository.findByIdAndOrganizationId(orderId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Production order not found with id: " + orderId));

        List<DocumentAttachment> all = new ArrayList<>();
        all.addAll(documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
                orgId, DocumentEntityType.PRODUCTION_ORDER, order.getId()));
        if (order.getProduct() != null) {
            all.addAll(documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
                    orgId, DocumentEntityType.ITEM, order.getProduct().getId()));
            routingRepository.findByOrganizationIdAndProductIdAndStatus(orgId, order.getProduct().getId(), RoutingStatus.ACTIVE)
                    .ifPresent(r -> all.addAll(
                            documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
                                    orgId, DocumentEntityType.ROUTING, r.getId())));
        }
        if (order.getBom() != null) {
            all.addAll(documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
                    orgId, DocumentEntityType.BOM, order.getBom().getId()));
        }
        return all.stream().map(d -> map(orgId, d)).toList();
    }

    @Transactional
    public DocumentAttachmentResponse storeBytes(
            Long orgId,
            DocumentEntityType entityType,
            Long entityId,
            String fileName,
            String contentType,
            byte[] bytes,
            String drawingNumber,
            String revision,
            String notes,
            String uploadedBy) {
        requireOrg(orgId);
        requireEntityAccess(orgId, entityType, true);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));
        String resolvedType = normalizeContentType(contentType);
        AttachmentLimits.validateMetadata(fileName, resolvedType, bytes != null ? bytes.length : 0);

        String storageKey = buildTenantKey(orgId, entityType, entityId, fileName);
        objectStorageService.putObject(storageKey, bytes, resolvedType);

        String checksum = ObjectStorageService.sha256Hex(bytes);
        DocumentAttachment saved = persistMetadata(
                org, entityType, entityId, storageKey, fileName, resolvedType,
                (long) bytes.length, drawingNumber, revision, notes, uploadedBy, checksum);
        return map(orgId, saved);
    }

    @Transactional(readOnly = true)
    public PresignedUrlResponse presignUpload(Long orgId, PresignUploadRequest req) {
        requireOrg(orgId);
        requireEntityAccess(orgId, req.entityType(), true);
        String resolvedType = normalizeContentType(req.contentType());
        AttachmentLimits.validateMetadata(req.fileName(), resolvedType, req.sizeBytes());
        String key = buildTenantKey(orgId, req.entityType(), req.entityId(), req.fileName());
        ObjectStorageService.PresignedResult res =
                objectStorageService.presignUpload(key, resolvedType, objectStorageService.defaultExpirySeconds());
        return new PresignedUrlResponse(
                res.url(), res.method(), key, objectStorageService.providerName(), res.expiresAt());
    }

    @Transactional
    public DocumentAttachmentResponse confirmUpload(Long orgId, ConfirmDocumentUploadRequest req, String uploadedBy) {
        requireOrg(orgId);
        requireEntityAccess(orgId, req.entityType(), true);
        Organization org = organizationRepository.findById(orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Organization not found with id: " + orgId));

        String expectedPrefix = "org-" + orgId + "/" + req.entityType().name() + "/" + req.entityId() + "/";
        if (!req.storageKey().startsWith(expectedPrefix) || req.storageKey().contains("..")) {
            throw new AccessDeniedException("Storage key does not belong to current organization/entity scope");
        }
        String resolvedType = normalizeContentType(req.contentType());
        AttachmentLimits.validateMetadata(req.fileName(), resolvedType, req.sizeBytes());
        if (!objectStorageService.exists(req.storageKey())) {
            throw new IllegalStateException("Uploaded file not found in object storage. Upload to presigned URL first.");
        }

        byte[] bytes = objectStorageService.getObject(req.storageKey());
        AttachmentLimits.validateMetadata(req.fileName(), resolvedType, bytes.length);
        String checksum = ObjectStorageService.sha256Hex(bytes);
        DocumentAttachment saved = persistMetadata(
                org, req.entityType(), req.entityId(), req.storageKey(), req.fileName(), resolvedType,
                (long) bytes.length, req.drawingNumber(), req.revision(), req.notes(), uploadedBy, checksum);
        return map(orgId, saved);
    }

    @Transactional(readOnly = true)
    public PresignedUrlResponse presignDownload(Long orgId, Long docId, boolean inline) {
        requireOrg(orgId);
        DocumentAttachment doc = documentRepository.findByIdAndOrganizationId(docId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found with id: " + docId));
        requireEntityAccess(orgId, doc.getEntityType(), false);
        ObjectStorageService.PresignedResult res = objectStorageService.presignDownload(
                doc.getId(), orgId, doc.getStorageKey(), doc.getFileName(),
                inline, objectStorageService.defaultExpirySeconds());
        return new PresignedUrlResponse(
                res.url(), res.method(), doc.getStorageKey(), doc.getStorageProvider(), res.expiresAt());
    }

    @Transactional(readOnly = true)
    public LoadedBlob loadContent(Long orgId, Long docId) {
        requireOrg(orgId);
        DocumentAttachment doc = documentRepository.findByIdAndOrganizationId(docId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found with id: " + docId));
        requireEntityAccess(orgId, doc.getEntityType(), false);
        byte[] bytes = objectStorageService.getObject(doc.getStorageKey());
        return new LoadedBlob(doc.getFileName(), doc.getContentType(), bytes);
    }

    @Transactional(readOnly = true)
    public LoadedBlob loadLatestForEntity(Long orgId, DocumentEntityType entityType, Long entityId) {
        requireOrg(orgId);
        List<DocumentAttachment> list =
                documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(
                        orgId, entityType, entityId);
        if (list.isEmpty()) {
            return null;
        }
        DocumentAttachment doc = list.stream().filter(DocumentAttachment::isLatest).findFirst().orElse(list.get(0));
        return new LoadedBlob(doc.getFileName(), doc.getContentType(), objectStorageService.getObject(doc.getStorageKey()));
    }

    @Transactional(readOnly = true)
    public Optional<DocumentAttachment> findLatestMetadata(Long orgId, DocumentEntityType entityType, Long entityId) {
        List<DocumentAttachment> list =
                documentRepository.findByOrganizationIdAndEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(
                        orgId, entityType, entityId);
        if (list.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(list.stream().filter(DocumentAttachment::isLatest).findFirst().orElse(list.get(0)));
    }

    @Transactional(readOnly = true)
    public long countForEntity(Long orgId, DocumentEntityType entityType, Long entityId) {
        return documentRepository.countByOrganizationIdAndEntityTypeAndEntityId(orgId, entityType, entityId);
    }

    @Transactional(readOnly = true)
    public boolean isStorageKeyConfirmed(String storageKey) {
        return storageKey != null && documentRepository.existsByStorageKey(storageKey);
    }

    @Transactional
    public void delete(Long orgId, Long docId) {
        requireOrg(orgId);
        DocumentAttachment doc = documentRepository.findByIdAndOrganizationId(docId, orgId)
                .orElseThrow(() -> new ResourceNotFoundException("Document attachment not found with id: " + docId));
        requireEntityAccess(orgId, doc.getEntityType(), true);
        String storageKey = doc.getStorageKey();
        documentRepository.delete(doc);
        objectStorageService.deleteObject(storageKey);
    }

    private void requireEntityAccess(Long orgId, DocumentEntityType entityType, boolean write) {
        String moduleKey = switch (entityType) {
            case PURCHASE_ORDER -> "PROCUREMENT";
            case PURCHASE_INVOICE, EXPENSE -> "FINANCE";
            case PRODUCTION_ORDER, BOM, ROUTING, ECO -> "MANUFACTURING";
            case INCOMING_INSPECTION, FINISHED_GOODS_INSPECTION, IPQC -> "QUALITY";
            case EQUIPMENT -> "MAINTENANCE";
            case ITEM -> null;
        };
        if (moduleKey != null && !organizationConfigService.isModuleEnabled(orgId, moduleKey)) {
            throw new AccessDeniedException("Module '" + moduleKey + "' is not enabled for your organization.");
        }
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !(auth.getPrincipal() instanceof CustomUserDetails details)) {
            return;
        }
        if (details.getRole() == Role.ROLE_PLATFORM_ADMIN || details.getRole() == Role.ROLE_ADMIN || details.getRole() == Role.ROLE_ORG_ADMIN) {
            return;
        }
        if (moduleKey != null && details.getAllowedModules() != null && !details.getAllowedModules().contains(moduleKey)) {
            throw new AccessDeniedException("Your role does not have access to module '" + moduleKey + "'.");
        }
        String requiredPerm = switch (entityType) {
            case ITEM, BOM, ROUTING -> write ? "MASTER_EDIT" : "MASTER_VIEW";
            case PURCHASE_ORDER -> write ? "PO_CREATE" : "PO_VIEW";
            case PURCHASE_INVOICE -> write ? "INVOICE_CREATE" : "FINANCE_VIEW";
            case EXPENSE -> write ? "EXPENSE_POST" : "FINANCE_VIEW";
            case PRODUCTION_ORDER, ECO -> write ? "MO_CREATE" : "MO_VIEW";
            case INCOMING_INSPECTION, FINISHED_GOODS_INSPECTION, IPQC -> "QUALITY_INSPECT";
            case EQUIPMENT -> "MAINTENANCE_MANAGE";
        };
        boolean hasPerm = details.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals(requiredPerm));
        if (!hasPerm) {
            throw new AccessDeniedException("Missing required permission: " + requiredPerm);
        }
    }

    @Transactional
    public BackfillDocumentsResultResponse backfillLegacyAttachments(Long orgId) {
        requireOrg(orgId);
        int invoicesMigrated = 0;
        List<PurchaseInvoice> legacyInvoices = purchaseInvoiceRepository.findByOrganizationIdAndAttachmentDataIsNotNull(orgId);
        for (PurchaseInvoice pi : legacyInvoices) {
            if (pi.getAttachmentData() != null && !pi.getAttachmentData().isBlank()) {
                String fname = pi.getAttachmentFileName() != null ? pi.getAttachmentFileName() : pi.getInvoiceNumber() + ".pdf";
                String ctype = normalizeContentType(pi.getAttachmentContentType());
                byte[] bytes = AttachmentLimits.decodeAndValidateBase64(fname, ctype, pi.getAttachmentData());
                storeBytes(orgId, DocumentEntityType.PURCHASE_INVOICE, pi.getId(), fname, ctype,
                        bytes, "INVOICE-ATT", "Rev A", "Migrated from legacy attachment column", "system-migration");
                pi.setAttachmentData(null);
                pi.setAttachmentFileName(fname);
                pi.setAttachmentContentType(ctype);
                purchaseInvoiceRepository.save(pi);
                invoicesMigrated++;
            }
        }

        int expensesMigrated = 0;
        List<Expense> legacyExpenses = expenseRepository.findByOrganizationIdAndAttachmentDataIsNotNull(orgId);
        for (Expense exp : legacyExpenses) {
            if (exp.getAttachmentData() != null && !exp.getAttachmentData().isBlank()) {
                String fname = exp.getAttachmentFileName() != null ? exp.getAttachmentFileName() : exp.getExpenseNumber() + ".pdf";
                String ctype = normalizeContentType(exp.getAttachmentContentType());
                byte[] bytes = AttachmentLimits.decodeAndValidateBase64(fname, ctype, exp.getAttachmentData());
                storeBytes(orgId, DocumentEntityType.EXPENSE, exp.getId(), fname, ctype,
                        bytes, "EXPENSE-ATT", "Rev A", "Migrated from legacy attachment column", "system-migration");
                exp.setAttachmentData(null);
                exp.setAttachmentFileName(fname);
                exp.setAttachmentContentType(ctype);
                expenseRepository.save(exp);
                expensesMigrated++;
            }
        }
        return new BackfillDocumentsResultResponse(invoicesMigrated, expensesMigrated);
    }

    private DocumentAttachment persistMetadata(
            Organization org,
            DocumentEntityType entityType,
            Long entityId,
            String storageKey,
            String fileName,
            String contentType,
            long sizeBytes,
            String drawingNumber,
            String explicitRevision,
            String notes,
            String uploadedBy,
            String checksum) {
        String slot = (drawingNumber != null && !drawingNumber.isBlank()) ? drawingNumber.trim() : fileName.trim();
        List<DocumentAttachment> prior = documentRepository
                .findByOrganizationIdAndEntityTypeAndEntityIdAndDrawingNumberOrderByIdAsc(
                        org.getId(), entityType, entityId, slot);
        for (DocumentAttachment old : prior) {
            if (old.isLatest()) {
                old.setLatest(false);
                documentRepository.save(old);
            }
        }
        String revision = (explicitRevision != null && !explicitRevision.isBlank())
                ? explicitRevision.trim()
                : nextRevisionLabel(prior.size());

        DocumentAttachment doc = DocumentAttachment.builder()
                .organization(org)
                .entityType(entityType)
                .entityId(entityId)
                .drawingNumber(slot)
                .revision(revision)
                .latest(true)
                .fileName(fileName.trim())
                .contentType(contentType)
                .sizeBytes(sizeBytes)
                .storageKey(storageKey)
                .storageProvider(objectStorageService.providerName())
                .checksumSha256(checksum)
                .notes(notes != null && !notes.isBlank() ? notes.trim() : null)
                .uploadedBy(uploadedBy)
                .build();
        return documentRepository.save(doc);
    }

    private DocumentAttachmentResponse map(Long orgId, DocumentAttachment d) {
        int ttl = objectStorageService.defaultExpirySeconds();
        String downloadUrl = objectStorageService.presignDownload(
                d.getId(), orgId, d.getStorageKey(), d.getFileName(), false, ttl).url();
        String previewUrl = objectStorageService.presignDownload(
                d.getId(), orgId, d.getStorageKey(), d.getFileName(), true, ttl).url();
        return new DocumentAttachmentResponse(
                d.getId(),
                d.getEntityType(),
                d.getEntityId(),
                d.getDrawingNumber(),
                d.getRevision(),
                d.isLatest(),
                d.getFileName(),
                d.getContentType(),
                d.getSizeBytes(),
                d.getStorageKey(),
                d.getStorageProvider(),
                d.getChecksumSha256(),
                d.getNotes(),
                d.getUploadedBy(),
                downloadUrl,
                previewUrl,
                d.getCreatedAt()
        );
    }

    private static String buildTenantKey(Long orgId, DocumentEntityType entityType, Long entityId, String fileName) {
        String safeName = fileName.trim().replaceAll("[^A-Za-z0-9._-]", "_");
        return "org-" + orgId + "/" + entityType.name() + "/" + entityId + "/" + UUID.randomUUID() + "-" + safeName;
    }

    private static String normalizeContentType(String contentType) {
        if (contentType == null || contentType.isBlank()) {
            return "application/octet-stream";
        }
        return contentType.toLowerCase(Locale.ROOT).split(";")[0].trim();
    }

    private static String nextRevisionLabel(int existingCount) {
        if (existingCount < 26) {
            return "Rev " + (char) ('A' + existingCount);
        }
        return "Rev " + (existingCount + 1);
    }

    private static void requireOrg(Long orgId) {
        if (orgId == null) {
            throw new AccessDeniedException("Organization context required");
        }
    }
}
