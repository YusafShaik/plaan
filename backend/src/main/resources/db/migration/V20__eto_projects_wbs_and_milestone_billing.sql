-- YUS-31: ETO Project / WBS Hierarchy & Milestone Progress Billing

CREATE TABLE IF NOT EXISTS engineering_projects (
    id              BIGSERIAL PRIMARY KEY,
    organization_id BIGINT         NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    project_code    VARCHAR(50)    NOT NULL,
    project_name    VARCHAR(200)   NOT NULL,
    customer_id     BIGINT         NOT NULL REFERENCES customers(id),
    contract_value  NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    start_date      DATE           NOT NULL,
    target_end_date DATE,
    status          VARCHAR(30)    NOT NULL DEFAULT 'ACTIVE',
    manager_name    VARCHAR(150),
    notes           VARCHAR(1000),
    version         BIGINT         DEFAULT 0,
    created_by      BIGINT,
    updated_by      BIGINT,
    created_at      TIMESTAMP      NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMP      NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_eto_proj_org_code UNIQUE (organization_id, project_code)
);

CREATE INDEX IF NOT EXISTS idx_eto_proj_org_status
    ON engineering_projects (organization_id, status);

CREATE TABLE IF NOT EXISTS wbs_tasks (
    id                 BIGSERIAL PRIMARY KEY,
    project_id         BIGINT         NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
    parent_task_id     BIGINT         REFERENCES wbs_tasks(id) ON DELETE CASCADE,
    wbs_code           VARCHAR(40)    NOT NULL,
    title              VARCHAR(200)   NOT NULL,
    budgeted_cost      NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    planned_start_date DATE,
    planned_end_date   DATE,
    status             VARCHAR(30)    NOT NULL DEFAULT 'PENDING',
    sort_order         INTEGER        NOT NULL DEFAULT 0,
    created_by         BIGINT,
    updated_by         BIGINT,
    created_at         TIMESTAMP      NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wbs_tasks_project
    ON wbs_tasks (project_id, sort_order);

CREATE TABLE IF NOT EXISTS project_billing_milestones (
    id               BIGSERIAL PRIMARY KEY,
    project_id       BIGINT         NOT NULL REFERENCES engineering_projects(id) ON DELETE CASCADE,
    wbs_task_id      BIGINT         REFERENCES wbs_tasks(id) ON DELETE SET NULL,
    sequence_no      INTEGER        NOT NULL DEFAULT 1,
    title            VARCHAR(200)   NOT NULL,
    billing_percent  NUMERIC(6, 2)  NOT NULL DEFAULT 0.00,
    billing_amount   NUMERIC(15, 2) NOT NULL DEFAULT 0.00,
    gst_percent      NUMERIC(5, 2),
    sac_code         VARCHAR(20)    DEFAULT '998314',
    due_date         DATE,
    status           VARCHAR(30)    NOT NULL DEFAULT 'PLANNED',
    sales_invoice_id BIGINT         REFERENCES sales_invoices(id) ON DELETE SET NULL,
    completed_at     TIMESTAMP,
    created_by       BIGINT,
    updated_by       BIGINT,
    created_at       TIMESTAMP      NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP      NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_proj_milestones_project
    ON project_billing_milestones (project_id, sequence_no);

-- Link nullable project_id / wbs_task_id to Sales, Manufacturing, Procurement, Finance & Expenses
ALTER TABLE sales_orders
    ADD COLUMN IF NOT EXISTS project_id  BIGINT REFERENCES engineering_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS wbs_task_id BIGINT REFERENCES wbs_tasks(id) ON DELETE SET NULL;

ALTER TABLE production_orders
    ADD COLUMN IF NOT EXISTS project_id  BIGINT REFERENCES engineering_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS wbs_task_id BIGINT REFERENCES wbs_tasks(id) ON DELETE SET NULL;

ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS project_id  BIGINT REFERENCES engineering_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS wbs_task_id BIGINT REFERENCES wbs_tasks(id) ON DELETE SET NULL;

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS project_id  BIGINT REFERENCES engineering_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS wbs_task_id BIGINT REFERENCES wbs_tasks(id) ON DELETE SET NULL,
    ALTER COLUMN dispatch_order_id DROP NOT NULL,
    ALTER COLUMN sales_order_id DROP NOT NULL;

ALTER TABLE sales_invoice_items
    ADD COLUMN IF NOT EXISTS description VARCHAR(255),
    ALTER COLUMN dispatch_order_item_id DROP NOT NULL,
    ALTER COLUMN item_id DROP NOT NULL;

ALTER TABLE expenses
    ADD COLUMN IF NOT EXISTS project_id  BIGINT REFERENCES engineering_projects(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS wbs_task_id BIGINT REFERENCES wbs_tasks(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_so_project ON sales_orders (project_id);
CREATE INDEX IF NOT EXISTS idx_mo_project ON production_orders (project_id);
CREATE INDEX IF NOT EXISTS idx_po_project ON purchase_orders (project_id);
CREATE INDEX IF NOT EXISTS idx_si_project ON sales_invoices (project_id);
CREATE INDEX IF NOT EXISTS idx_exp_project ON expenses (project_id);
