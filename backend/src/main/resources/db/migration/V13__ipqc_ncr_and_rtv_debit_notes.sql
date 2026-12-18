-- YUS-26: In-Process QC (IPQC), NCR/CAPA & Return-to-Vendor (RTV) Purchase Debit Notes

ALTER TABLE routing_operations
    ADD COLUMN IF NOT EXISTS ipqc_required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE production_order_operations
    ADD COLUMN IF NOT EXISTS ipqc_required BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE incoming_inspections
    ADD COLUMN IF NOT EXISTS rtv_returned_quantity NUMERIC(12, 3) NOT NULL DEFAULT 0.000;

CREATE TABLE IF NOT EXISTS in_process_inspections (
    id                    BIGSERIAL PRIMARY KEY,
    organization_id       BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    inspection_number     VARCHAR(50)  NOT NULL,
    production_order_id   BIGINT       NOT NULL REFERENCES production_orders(id) ON DELETE CASCADE,
    operation_id          BIGINT       NOT NULL REFERENCES production_order_operations(id) ON DELETE CASCADE,
    item_id               BIGINT       NOT NULL REFERENCES items(id),
    inspection_date       DATE         NOT NULL,
    sample_size           NUMERIC(12,3) NOT NULL DEFAULT 1.000,
    inspected_qty         NUMERIC(12,3) NOT NULL DEFAULT 0.000,
    passed_qty            NUMERIC(12,3) NOT NULL DEFAULT 0.000,
    failed_qty            NUMERIC(12,3) NOT NULL DEFAULT 0.000,
    rework_qty            NUMERIC(12,3) NOT NULL DEFAULT 0.000,
    checkpoint_parameters TEXT,
    measured_values       TEXT,
    disposition           VARCHAR(20)  NOT NULL DEFAULT 'PENDING',
    inspector_name        VARCHAR(150),
    notes                 VARCHAR(1000),
    created_by            BIGINT,
    updated_by            BIGINT,
    created_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_ipqc_org_number UNIQUE (organization_id, inspection_number)
);

CREATE TABLE IF NOT EXISTS non_conformance_reports (
    id                  BIGSERIAL PRIMARY KEY,
    organization_id     BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    ncr_number          VARCHAR(50)   NOT NULL,
    source_type         VARCHAR(20)   NOT NULL,
    source_id           BIGINT,
    source_ref_number   VARCHAR(60),
    item_id             BIGINT        NOT NULL REFERENCES items(id),
    lot_number          VARCHAR(60),
    defect_qty          NUMERIC(15,3) NOT NULL DEFAULT 0.000,
    severity            VARCHAR(20)   NOT NULL DEFAULT 'MAJOR',
    defect_description  TEXT,
    root_cause          TEXT,
    corrective_action   TEXT,
    preventive_action   TEXT,
    owner_id            BIGINT        REFERENCES users(id) ON DELETE SET NULL,
    owner_name          VARCHAR(150),
    status              VARCHAR(30)   NOT NULL DEFAULT 'OPEN',
    closed_at           TIMESTAMP,
    closed_by           VARCHAR(150),
    created_by          BIGINT,
    updated_by          BIGINT,
    created_at          TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_ncr_org_number UNIQUE (organization_id, ncr_number)
);

CREATE TABLE IF NOT EXISTS purchase_debit_notes (
    id                     BIGSERIAL PRIMARY KEY,
    organization_id        BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    debit_note_number      VARCHAR(50)   NOT NULL,
    debit_note_date        DATE          NOT NULL,
    supplier_id            BIGINT        NOT NULL REFERENCES suppliers(id),
    purchase_invoice_id    BIGINT        REFERENCES purchase_invoices(id) ON DELETE SET NULL,
    goods_receipt_id       BIGINT        REFERENCES goods_receipts(id) ON DELETE SET NULL,
    incoming_inspection_id BIGINT        REFERENCES incoming_inspections(id) ON DELETE SET NULL,
    warehouse_id           BIGINT        REFERENCES warehouses(id),
    reason                 VARCHAR(255)  NOT NULL,
    notes                  VARCHAR(1000),
    subtotal               NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    discount_amount        NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    taxable_amount         NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    tax_amount             NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    cgst_amount            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    sgst_amount            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    igst_amount            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    gst_mode               VARCHAR(30),
    total_amount           NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    status                 VARCHAR(20)   NOT NULL DEFAULT 'POSTED',
    created_by             BIGINT,
    updated_by             BIGINT,
    created_at             TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_pdn_org_number UNIQUE (organization_id, debit_note_number)
);

CREATE TABLE IF NOT EXISTS purchase_debit_note_items (
    id                    BIGSERIAL PRIMARY KEY,
    debit_note_id         BIGINT        NOT NULL REFERENCES purchase_debit_notes(id) ON DELETE CASCADE,
    item_id               BIGINT        NOT NULL REFERENCES items(id),
    purchase_invoice_item_id BIGINT     REFERENCES purchase_invoice_items(id) ON DELETE SET NULL,
    quantity              NUMERIC(15,3) NOT NULL,
    unit_price            NUMERIC(15,2) NOT NULL,
    unit_of_measure       VARCHAR(30)   NOT NULL,
    line_amount           NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    hsn_code              VARCHAR(16),
    discount_percent      NUMERIC(5,2)  NOT NULL DEFAULT 0.00,
    discount_amount       NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    taxable_amount        NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    gst_percent           NUMERIC(5,2)  NOT NULL DEFAULT 0.00,
    cgst_amount           NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    sgst_amount           NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    igst_amount           NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    tax_amount            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    line_total            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_by            BIGINT,
    updated_by            BIGINT,
    created_at            TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ipqc_op ON in_process_inspections(operation_id);
CREATE INDEX IF NOT EXISTS idx_ncr_org_status ON non_conformance_reports(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_pdn_org_supplier ON purchase_debit_notes(organization_id, supplier_id);
