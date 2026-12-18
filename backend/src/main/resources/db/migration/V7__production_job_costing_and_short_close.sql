-- YUS-18: Production Job Costing, Short-Close & Scrap Variance (Fix #7)

ALTER TABLE work_centers
    ADD COLUMN IF NOT EXISTS hourly_rate numeric(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS overhead_rate_per_hour numeric(12, 2) NOT NULL DEFAULT 0.00;

ALTER TABLE production_orders
    ADD COLUMN IF NOT EXISTS planned_material_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS actual_material_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS planned_labor_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS actual_labor_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS overhead_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS total_actual_cost numeric(15, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS unit_manufactured_cost numeric(15, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS scrap_quantity numeric(15, 4) NOT NULL DEFAULT 0.0000,
    ADD COLUMN IF NOT EXISTS scrap_reason varchar(500),
    ADD COLUMN IF NOT EXISTS short_closed boolean NOT NULL DEFAULT false;
