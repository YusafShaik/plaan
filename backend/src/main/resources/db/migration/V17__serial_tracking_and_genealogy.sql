-- YUS-28: Serial Number Tracking & End-to-End Batch/Serial Genealogy

ALTER TABLE items
    ADD COLUMN IF NOT EXISTS tracking_mode VARCHAR(20) NOT NULL DEFAULT 'NONE';

ALTER TABLE goods_receipt_items
    ADD COLUMN IF NOT EXISTS serial_numbers JSONB NOT NULL DEFAULT '[]';

ALTER TABLE material_issue_items
    ADD COLUMN IF NOT EXISTS lot_code VARCHAR(60),
    ADD COLUMN IF NOT EXISTS serial_numbers JSONB NOT NULL DEFAULT '[]';

ALTER TABLE dispatch_order_items
    ADD COLUMN IF NOT EXISTS serial_numbers JSONB NOT NULL DEFAULT '[]';

ALTER TABLE production_receipts
    ADD COLUMN IF NOT EXISTS serial_numbers JSONB NOT NULL DEFAULT '[]';

CREATE TABLE IF NOT EXISTS stock_serials (
    id              BIGSERIAL PRIMARY KEY,
    organization_id BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    item_id         BIGINT       NOT NULL REFERENCES items(id),
    serial_number   VARCHAR(100) NOT NULL,
    lot_code        VARCHAR(60),
    warehouse_id    BIGINT       REFERENCES warehouses(id) ON DELETE SET NULL,
    status          VARCHAR(20)  NOT NULL DEFAULT 'IN_STOCK',
    source_grn_id   BIGINT       REFERENCES goods_receipts(id) ON DELETE SET NULL,
    source_mo_id    BIGINT       REFERENCES production_orders(id) ON DELETE SET NULL,
    consumed_mo_id  BIGINT       REFERENCES production_orders(id) ON DELETE SET NULL,
    dispatch_id     BIGINT       REFERENCES dispatch_orders(id) ON DELETE SET NULL,
    customer_id     BIGINT       REFERENCES customers(id) ON DELETE SET NULL,
    notes           VARCHAR(500),
    created_by      BIGINT,
    updated_by      BIGINT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_serial_org_item_num UNIQUE (organization_id, item_id, serial_number)
);

CREATE TABLE IF NOT EXISTS serial_genealogy_links (
    id                  BIGSERIAL PRIMARY KEY,
    organization_id     BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    production_order_id BIGINT        NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    parent_fg_serial_id BIGINT        NOT NULL REFERENCES stock_serials(id) ON DELETE CASCADE,
    component_item_id   BIGINT        NOT NULL REFERENCES items(id),
    component_serial_id BIGINT        REFERENCES stock_serials(id) ON DELETE SET NULL,
    component_lot_code  VARCHAR(60),
    source_grn_id       BIGINT        REFERENCES goods_receipts(id) ON DELETE SET NULL,
    quantity_used       NUMERIC(15,4) NOT NULL DEFAULT 1.0000,
    created_by          BIGINT,
    updated_by          BIGINT,
    created_at          TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_serial_org_item_status ON stock_serials(organization_id, item_id, status);
CREATE INDEX IF NOT EXISTS idx_serial_org_num ON stock_serials(organization_id, serial_number);
CREATE INDEX IF NOT EXISTS idx_serial_org_lot ON stock_serials(organization_id, lot_code);
CREATE INDEX IF NOT EXISTS idx_genealogy_parent ON serial_genealogy_links(parent_fg_serial_id);
CREATE INDEX IF NOT EXISTS idx_genealogy_comp_serial ON serial_genealogy_links(component_serial_id);
CREATE INDEX IF NOT EXISTS idx_genealogy_comp_lot ON serial_genealogy_links(organization_id, component_lot_code);
