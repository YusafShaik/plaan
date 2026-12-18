-- YUS-23: Subcontracting v2 (Partial Receipts, Lot Tracking, Vendor Aging, Linked Service PO & Sec. 143 Challan)

ALTER TABLE subcontract_orders
    DROP CONSTRAINT IF EXISTS subcontract_orders_status_check;
ALTER TABLE subcontract_orders
    ADD CONSTRAINT subcontract_orders_status_check
    CHECK (status IN ('DRAFT', 'ISSUED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'COMPLETED', 'CANCELLED'));

ALTER TABLE subcontract_orders
    ADD COLUMN IF NOT EXISTS service_charge_per_unit NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS linked_purchase_order_id BIGINT REFERENCES purchase_orders(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS linked_purchase_invoice_id BIGINT REFERENCES purchase_invoices(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS challan_number VARCHAR(60),
    ADD COLUMN IF NOT EXISTS challan_date DATE,
    ADD COLUMN IF NOT EXISTS issued_lot_number VARCHAR(60),
    ADD COLUMN IF NOT EXISTS issued_expiry_date DATE;

ALTER TABLE subcontract_order_materials
    ADD COLUMN IF NOT EXISTS lot_number VARCHAR(60),
    ADD COLUMN IF NOT EXISTS expiry_date DATE;

ALTER TABLE subcontract_order_outputs
    ADD COLUMN IF NOT EXISTS rejected_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0.000,
    ADD COLUMN IF NOT EXISTS scrap_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0.000;

CREATE TABLE IF NOT EXISTS subcontract_receipts (
    id                   BIGSERIAL PRIMARY KEY,
    subcontract_order_id BIGINT      NOT NULL REFERENCES subcontract_orders(id) ON DELETE CASCADE,
    receipt_number       VARCHAR(50) NOT NULL,
    received_date        DATE        NOT NULL,
    warehouse_id         BIGINT      NOT NULL REFERENCES warehouses(id),
    lot_number           VARCHAR(60),
    expiry_date          DATE,
    notes                VARCHAR(500),
    created_at           TIMESTAMP   NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS subcontract_receipt_items (
    id              BIGSERIAL PRIMARY KEY,
    receipt_id      BIGINT        NOT NULL REFERENCES subcontract_receipts(id) ON DELETE CASCADE,
    output_line_id  BIGINT        NOT NULL REFERENCES subcontract_order_outputs(id),
    item_id         BIGINT        NOT NULL REFERENCES items(id),
    received_qty    NUMERIC(15,3) NOT NULL,
    rejected_qty    NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    scrap_qty       NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    lot_number      VARCHAR(60),
    expiry_date     DATE
);

CREATE INDEX IF NOT EXISTS idx_subcontract_receipts_order ON subcontract_receipts(subcontract_order_id);
