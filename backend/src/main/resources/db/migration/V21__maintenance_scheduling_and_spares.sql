ALTER TABLE maintenance_work_orders
    ADD COLUMN scheduled_due_date DATE,
    ADD COLUMN spares_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
    ADD COLUMN total_maintenance_cost NUMERIC(15,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT uk_maintenance_plan_cycle UNIQUE (maintenance_plan_id, scheduled_due_date);

CREATE TABLE maintenance_work_order_spares (
    id BIGSERIAL PRIMARY KEY,
    maintenance_work_order_id BIGINT NOT NULL REFERENCES maintenance_work_orders(id),
    item_id BIGINT NOT NULL REFERENCES items(id),
    warehouse_id BIGINT NOT NULL REFERENCES warehouses(id),
    qty NUMERIC(12,3) NOT NULL CHECK (qty > 0),
    unit_cost NUMERIC(15,4) NOT NULL,
    total_cost NUMERIC(15,2) NOT NULL,
    stock_movement_id BIGINT NOT NULL UNIQUE REFERENCES stock_movements(id),
    request_id UUID NOT NULL,
    serial_numbers JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by BIGINT,
    updated_by BIGINT,
    CONSTRAINT uk_maintenance_spare_request UNIQUE (maintenance_work_order_id, request_id)
);

CREATE INDEX idx_maintenance_active_due ON maintenance_plans(next_due_date) WHERE status = 'ACTIVE';
