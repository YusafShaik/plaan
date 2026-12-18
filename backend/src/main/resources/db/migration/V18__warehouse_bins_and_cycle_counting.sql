-- YUS-29: Warehouse Zone/Rack/Bin Hierarchy & ABC Cycle Counting

CREATE TABLE IF NOT EXISTS warehouse_bins (
    id              BIGSERIAL PRIMARY KEY,
    organization_id BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    warehouse_id    BIGINT       NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
    zone            VARCHAR(50),
    rack            VARCHAR(50),
    bin_code        VARCHAR(60)  NOT NULL,
    description     VARCHAR(255),
    is_active       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by      BIGINT,
    updated_by      BIGINT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_warehouse_bin_wh_code UNIQUE (warehouse_id, bin_code)
);

CREATE INDEX IF NOT EXISTS idx_warehouse_bins_org_wh
    ON warehouse_bins (organization_id, warehouse_id);

-- Optional bin_id across stock movements & stock transaction line items
ALTER TABLE stock_movements
    ADD COLUMN IF NOT EXISTS bin_id BIGINT REFERENCES warehouse_bins(id);

CREATE INDEX IF NOT EXISTS idx_stock_movements_org_bin_item
    ON stock_movements (organization_id, bin_id, item_id);

ALTER TABLE goods_receipt_items
    ADD COLUMN IF NOT EXISTS bin_id BIGINT REFERENCES warehouse_bins(id);

ALTER TABLE material_issue_items
    ADD COLUMN IF NOT EXISTS bin_id BIGINT REFERENCES warehouse_bins(id);

ALTER TABLE dispatch_order_items
    ADD COLUMN IF NOT EXISTS bin_id BIGINT REFERENCES warehouse_bins(id);

ALTER TABLE stock_adjustment_items
    ADD COLUMN IF NOT EXISTS bin_id BIGINT REFERENCES warehouse_bins(id);

ALTER TABLE stock_transfer_items
    ADD COLUMN IF NOT EXISTS from_bin_id BIGINT REFERENCES warehouse_bins(id),
    ADD COLUMN IF NOT EXISTS to_bin_id   BIGINT REFERENCES warehouse_bins(id);

-- Cycle counting header & lines
CREATE TABLE IF NOT EXISTS cycle_counts (
    id                    BIGSERIAL PRIMARY KEY,
    organization_id       BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    count_number          VARCHAR(50)   NOT NULL,
    warehouse_id          BIGINT        NOT NULL REFERENCES warehouses(id),
    zone                  VARCHAR(50),
    abc_class             VARCHAR(10),
    count_date            DATE          NOT NULL,
    status                VARCHAR(30)   NOT NULL DEFAULT 'DRAFT',
    notes                 VARCHAR(1000),
    approved_by           VARCHAR(150),
    posted_adjustment_id  BIGINT        REFERENCES stock_adjustments(id),
    version               BIGINT        DEFAULT 0,
    created_by            BIGINT,
    updated_by            BIGINT,
    created_at            TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_cycle_count_org_number UNIQUE (organization_id, count_number)
);

CREATE INDEX IF NOT EXISTS idx_cycle_counts_org_status
    ON cycle_counts (organization_id, status);

CREATE TABLE IF NOT EXISTS cycle_count_items (
    id                 BIGSERIAL PRIMARY KEY,
    cycle_count_id     BIGINT         NOT NULL REFERENCES cycle_counts(id) ON DELETE CASCADE,
    item_id            BIGINT         NOT NULL REFERENCES items(id),
    bin_id             BIGINT         REFERENCES warehouse_bins(id),
    abc_class          VARCHAR(5)     NOT NULL DEFAULT 'C',
    system_qty         NUMERIC(12, 3) NOT NULL DEFAULT 0,
    counted_qty        NUMERIC(12, 3),
    variance_qty       NUMERIC(12, 3) NOT NULL DEFAULT 0,
    unit_of_measure    VARCHAR(30)    NOT NULL,
    unit_cost_snapshot NUMERIC(14, 4) NOT NULL DEFAULT 0,
    notes              VARCHAR(255),
    created_by         BIGINT,
    updated_by         BIGINT,
    created_at         TIMESTAMP      NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cycle_count_items_cc
    ON cycle_count_items (cycle_count_id);
