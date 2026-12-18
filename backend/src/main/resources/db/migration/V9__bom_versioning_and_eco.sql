-- YUS-21: BOM Versioning & Engineering Change Order (ECO / ECN) Workflow

ALTER TABLE boms
    ADD COLUMN IF NOT EXISTS revision VARCHAR(20) NOT NULL DEFAULT 'Rev A',
    ADD COLUMN IF NOT EXISTS effective_from DATE,
    ADD COLUMN IF NOT EXISTS effective_to DATE,
    ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS parent_bom_id BIGINT REFERENCES boms(id) ON DELETE SET NULL;

UPDATE boms
SET is_default = (status = 'ACTIVE')
WHERE status IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_boms_org_prod_status ON boms(organization_id, product_id, status);

ALTER TABLE production_orders
    ADD COLUMN IF NOT EXISTS bom_revision_snapshot VARCHAR(20);

UPDATE production_orders po
SET bom_revision_snapshot = b.revision
FROM boms b
WHERE po.bom_id = b.id
  AND po.bom_revision_snapshot IS NULL;

CREATE TABLE IF NOT EXISTS engineering_change_orders (
    id              BIGSERIAL PRIMARY KEY,
    organization_id BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    eco_number      VARCHAR(50)  NOT NULL,
    item_id         BIGINT       NOT NULL REFERENCES items(id),
    from_bom_id     BIGINT       REFERENCES boms(id),
    to_bom_id       BIGINT       NOT NULL REFERENCES boms(id),
    reason          VARCHAR(255) NOT NULL,
    change_summary  TEXT,
    impact_notes    TEXT,
    status          VARCHAR(20)  NOT NULL,
    effective_date  DATE,
    approved_by     VARCHAR(255),
    approved_at     TIMESTAMP,
    implemented_by  VARCHAR(255),
    implemented_at  TIMESTAMP,
    rejected_reason VARCHAR(500),
    created_by      BIGINT,
    updated_by      BIGINT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_ecos_org_number UNIQUE (organization_id, eco_number)
);

CREATE INDEX IF NOT EXISTS idx_ecos_org_status ON engineering_change_orders(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_ecos_org_item ON engineering_change_orders(organization_id, item_id);
