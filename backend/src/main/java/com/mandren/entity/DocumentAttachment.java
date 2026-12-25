package com.mandren.entity;

import jakarta.persistence.*;
import lombok.*;

@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "document_attachments")
public class DocumentAttachment extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "organization_id", nullable = false)
    private Organization organization;

    @Enumerated(EnumType.STRING)
    @Column(name = "entity_type", nullable = false, length = 40)
    private DocumentEntityType entityType;

    @Column(name = "entity_id", nullable = false)
    private Long entityId;

    @Column(name = "drawing_number", length = 80)
    private String drawingNumber;

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String revision = "Rev A";

    @Column(name = "is_latest", nullable = false)
    @Builder.Default
    private boolean latest = true;

    @Column(name = "file_name", nullable = false, length = 255)
    private String fileName;

    @Column(name = "content_type", nullable = false, length = 120)
    private String contentType;

    @Column(name = "size_bytes", nullable = false)
    private Long sizeBytes;

    @Column(name = "storage_key", nullable = false, length = 500, unique = true)
    private String storageKey;

    @Column(name = "storage_provider", nullable = false, length = 20)
    @Builder.Default
    private String storageProvider = "LOCAL";

    @Column(name = "checksum_sha256", length = 64)
    private String checksumSha256;

    @Column(length = 500)
    private String notes;

    @Column(name = "uploaded_by", length = 150)
    private String uploadedBy;
}
