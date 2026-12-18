-- YUS-20: Net-Requirements MRP Engine (mrp_runs & mrp_suggestions)

CREATE TABLE IF NOT EXISTS mrp_runs (
    id bigserial PRIMARY KEY,
    organization_id bigint NOT NULL REFERENCES organizations(id),
    run_number varchar(50) NOT NULL,
    run_date timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    horizon_days integer NOT NULL DEFAULT 30,
    status varchar(20) NOT NULL DEFAULT 'COMPLETED',
    triggered_by varchar(120),
    total_items_evaluated integer NOT NULL DEFAULT 0,
    purchase_suggestions_count integer NOT NULL DEFAULT 0,
    production_suggestions_count integer NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint,
    CONSTRAINT uk_mrp_runs_org_number UNIQUE (organization_id, run_number)
);

CREATE TABLE IF NOT EXISTS mrp_suggestions (
    id bigserial PRIMARY KEY,
    organization_id bigint NOT NULL REFERENCES organizations(id),
    mrp_run_id bigint NOT NULL REFERENCES mrp_runs(id) ON DELETE CASCADE,
    item_id bigint NOT NULL REFERENCES items(id),
    suggestion_type varchar(30) NOT NULL,
    gross_req_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    on_hand_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    reserved_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    on_order_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    safety_stock_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    net_shortage_qty numeric(15, 3) NOT NULL DEFAULT 0.000,
    required_by_date date NOT NULL,
    suggested_order_date date NOT NULL,
    preferred_supplier_id bigint REFERENCES suppliers(id),
    status varchar(20) NOT NULL DEFAULT 'OPEN',
    converted_ref_id bigint,
    converted_ref_number varchar(50),
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint
);

CREATE INDEX IF NOT EXISTS idx_mrp_runs_org ON mrp_runs(organization_id, run_date DESC);
CREATE INDEX IF NOT EXISTS idx_mrp_sug_run_status ON mrp_suggestions(mrp_run_id, status);
