-- YUS-30: Finite Capacity & Drag-and-Drop Gantt Production Scheduler

ALTER TABLE production_order_operations
    ADD COLUMN IF NOT EXISTS scheduled_start_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS scheduled_end_at   TIMESTAMP;

CREATE INDEX IF NOT EXISTS idx_po_ops_wc_schedule
    ON production_order_operations (work_center_code, scheduled_start_at);

CREATE TABLE IF NOT EXISTS work_center_calendars (
    id              BIGSERIAL PRIMARY KEY,
    organization_id BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    work_center_id  BIGINT       REFERENCES work_centers(id) ON DELETE CASCADE,
    entry_type      VARCHAR(30)  NOT NULL DEFAULT 'MAINTENANCE_BLACKOUT',
    title           VARCHAR(150) NOT NULL,
    start_at        TIMESTAMP    NOT NULL,
    end_at          TIMESTAMP    NOT NULL,
    workday_start_hour INTEGER   NOT NULL DEFAULT 8,
    workday_end_hour   INTEGER   NOT NULL DEFAULT 17,
    active          BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by      BIGINT,
    updated_by      BIGINT,
    created_at      TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wc_calendars_org_dates
    ON work_center_calendars (organization_id, start_at, end_at);
