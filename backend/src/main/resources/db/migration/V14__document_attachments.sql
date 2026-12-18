-- YUS-19 / Fix #11: Unified Document Storage & Engineering Drawings
CREATE TABLE IF NOT EXISTS document_attachments (
    id               BIGSERIAL PRIMARY KEY,
    organization_id  BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    entity_type      VARCHAR(40)  NOT NULL,
    entity_id        BIGINT       NOT NULL,
    drawing_number   VARCHAR(80),
    revision         VARCHAR(20)  NOT NULL DEFAULT 'Rev A',
    is_latest        BOOLEAN      NOT NULL DEFAULT TRUE,
    file_name        VARCHAR(255) NOT NULL,
    content_type     VARCHAR(120) NOT NULL,
    size_bytes       BIGINT       NOT NULL,
    storage_key      VARCHAR(500) NOT NULL UNIQUE,
    storage_provider VARCHAR(20)  NOT NULL DEFAULT 'LOCAL',
    checksum_sha256  VARCHAR(64),
    notes            VARCHAR(500),
    uploaded_by      VARCHAR(150),
    created_by       BIGINT,
    updated_by       BIGINT,
    created_at       TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_doc_att_org_entity
    ON document_attachments(organization_id, entity_type, entity_id);

COMMENT ON COLUMN purchase_invoices.attachment_data IS 'DEPRECATED (YUS-19): Binary blobs belong in document_attachments / object storage.';
COMMENT ON COLUMN expenses.attachment_data IS 'DEPRECATED (YUS-19): Binary blobs belong in document_attachments / object storage.';
