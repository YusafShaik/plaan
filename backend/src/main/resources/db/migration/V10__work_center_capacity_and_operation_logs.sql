-- YUS-22: Work Center Capacity, Equipment Links & Shop-Floor Operation Time/Scrap Logs

ALTER TABLE work_centers
    ADD COLUMN IF NOT EXISTS shifts_per_day INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS hours_per_shift NUMERIC(5, 2) NOT NULL DEFAULT 8.00,
    ADD COLUMN IF NOT EXISTS efficiency_percent NUMERIC(6, 2) NOT NULL DEFAULT 100.00,
    ADD COLUMN IF NOT EXISTS equipment_id BIGINT REFERENCES equipment(id) ON DELETE SET NULL;

ALTER TABLE routings
    ADD COLUMN IF NOT EXISTS enforce_sequence BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE production_order_operations
    ADD COLUMN IF NOT EXISTS enforce_sequence BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS started_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS paused_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS accumulated_minutes NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS setup_minutes NUMERIC(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS actual_minutes NUMERIC(12, 2),
    ADD COLUMN IF NOT EXISTS scrap_qty NUMERIC(15, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS operator_id BIGINT REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS operator_name VARCHAR(150);

ALTER TABLE production_order_operations
    DROP CONSTRAINT IF EXISTS production_order_operations_status_check;
ALTER TABLE production_order_operations
    ADD CONSTRAINT production_order_operations_status_check
    CHECK (status IN ('PENDING', 'IN_PROGRESS', 'PAUSED', 'COMPLETED'));

CREATE INDEX IF NOT EXISTS idx_po_ops_wc_status
    ON production_order_operations(work_center_code, status);
