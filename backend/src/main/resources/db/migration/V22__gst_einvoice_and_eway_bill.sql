-- YUS-32: India GST e-Invoice (NIC IRN/QR), e-Way Bill & GSP Integration

ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS irn VARCHAR(64),
    ADD COLUMN IF NOT EXISTS ack_number VARCHAR(64),
    ADD COLUMN IF NOT EXISTS ack_date TIMESTAMP,
    ADD COLUMN IF NOT EXISTS signed_qr_code TEXT,
    ADD COLUMN IF NOT EXISTS einvoice_status VARCHAR(30) NOT NULL DEFAULT 'NONE',
    ADD COLUMN IF NOT EXISTS einvoice_cancelled_at TIMESTAMP,
    ADD COLUMN IF NOT EXISTS einvoice_cancel_reason VARCHAR(255);

CREATE INDEX IF NOT EXISTS idx_sales_invoices_irn ON sales_invoices (organization_id, irn);

ALTER TABLE dispatch_orders
    ADD COLUMN IF NOT EXISTS eway_bill_number VARCHAR(64),
    ADD COLUMN IF NOT EXISTS eway_bill_valid_until TIMESTAMP,
    ADD COLUMN IF NOT EXISTS transporter_id VARCHAR(64);

CREATE INDEX IF NOT EXISTS idx_dispatch_orders_eway_bill ON dispatch_orders (organization_id, eway_bill_number);

CREATE TABLE IF NOT EXISTS gst_gsp_configs (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NOT NULL UNIQUE REFERENCES organizations(id),
    provider VARCHAR(30) NOT NULL DEFAULT 'SANDBOX',
    environment VARCHAR(20) NOT NULL DEFAULT 'SANDBOX',
    api_base_url VARCHAR(255),
    client_id VARCHAR(255),
    client_secret VARCHAR(255),
    gstin VARCHAR(20),
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by BIGINT,
    updated_by BIGINT
);
