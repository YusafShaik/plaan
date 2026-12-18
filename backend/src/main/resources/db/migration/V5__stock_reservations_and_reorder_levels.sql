-- YUS-16: Stock Soft-Allocation / Reservations & Min-Max Reorder Alerts

ALTER TABLE items
    ADD COLUMN IF NOT EXISTS reorder_level numeric(15, 3),
    ADD COLUMN IF NOT EXISTS safety_stock numeric(15, 3),
    ADD COLUMN IF NOT EXISTS max_stock_level numeric(15, 3),
    ADD COLUMN IF NOT EXISTS lead_time_days integer;

CREATE TABLE IF NOT EXISTS stock_reservations (
    id bigserial PRIMARY KEY,
    organization_id bigint NOT NULL REFERENCES organizations(id),
    item_id bigint NOT NULL REFERENCES items(id),
    warehouse_id bigint NOT NULL REFERENCES warehouses(id),
    reference_type varchar(30) NOT NULL,
    reference_id bigint NOT NULL,
    reference_number varchar(50),
    reserved_qty numeric(15, 3) NOT NULL,
    fulfilled_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    status varchar(20) NOT NULL DEFAULT 'ACTIVE',
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint
);

CREATE INDEX IF NOT EXISTS idx_stock_res_org_item_wh_status
    ON stock_reservations(organization_id, item_id, warehouse_id, status);

CREATE INDEX IF NOT EXISTS idx_stock_res_ref
    ON stock_reservations(organization_id, reference_type, reference_id, status);
