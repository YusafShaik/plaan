package com.mandren.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import com.mandren.entity.DocumentAttachment;
import com.mandren.entity.DocumentEntityType;

import java.util.List;
import java.util.Optional;

public interface DocumentAttachmentRepository extends JpaRepository<DocumentAttachment, Long> {

    Optional<DocumentAttachment> findByIdAndOrganizationId(Long id, Long organizationId);

    List<DocumentAttachment> findByOrganizationIdAndEntityTypeAndEntityIdOrderByCreatedAtDescIdDesc(
            Long organizationId, DocumentEntityType entityType, Long entityId);

    List<DocumentAttachment> findByOrganizationIdAndEntityTypeAndEntityIdAndLatestTrueOrderByCreatedAtDescIdDesc(
            Long organizationId, DocumentEntityType entityType, Long entityId);

    List<DocumentAttachment> findByOrganizationIdAndEntityTypeAndEntityIdAndDrawingNumberOrderByIdAsc(
            Long organizationId, DocumentEntityType entityType, Long entityId, String drawingNumber);

    long countByOrganizationIdAndEntityTypeAndEntityId(
            Long organizationId, DocumentEntityType entityType, Long entityId);

    boolean existsByStorageKey(String storageKey);
}
