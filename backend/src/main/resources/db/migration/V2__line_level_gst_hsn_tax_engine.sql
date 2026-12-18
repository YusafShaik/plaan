-- YUS-9: Server-Side Line-Level GST & HSN Tax Engine

ALTER TABLE items
    ADD COLUMN IF NOT EXISTS default_gst_percent numeric(5,2);

CREATE INDEX IF NOT EXISTS idx_items_org_hsn ON items (organization_id, hsn_code);

-- Sales Orders
ALTER TABLE sales_orders
    ADD COLUMN IF NOT EXISTS subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS tax_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gst_mode varchar(24);

UPDATE sales_orders SET subtotal = total_amount WHERE subtotal = 0.00 AND total_amount > 0;

ALTER TABLE sales_order_items
    ADD COLUMN IF NOT EXISTS hsn_code varchar(16),
    ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS taxable_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS line_total numeric(15,2) NOT NULL DEFAULT 0.00;

UPDATE sales_order_items
SET taxable_amount = line_amount, line_total = line_amount
WHERE taxable_amount = 0.00 AND line_amount > 0;

-- Purchase Orders
ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS tax_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gst_mode varchar(24);

UPDATE purchase_orders SET subtotal = total_amount WHERE subtotal = 0.00 AND total_amount > 0;

ALTER TABLE purchase_order_items
    ADD COLUMN IF NOT EXISTS hsn_code varchar(16),
    ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS taxable_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS line_total numeric(15,2) NOT NULL DEFAULT 0.00;

UPDATE purchase_order_items
SET taxable_amount = line_amount, line_total = line_amount
WHERE taxable_amount = 0.00 AND line_amount > 0;

-- Sales Invoices
ALTER TABLE sales_invoices
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gst_mode varchar(24);

ALTER TABLE sales_invoice_items
    ADD COLUMN IF NOT EXISTS hsn_code varchar(16),
    ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS taxable_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS line_total numeric(15,2) NOT NULL DEFAULT 0.00;

UPDATE sales_invoice_items
SET taxable_amount = line_amount, line_total = line_amount
WHERE taxable_amount = 0.00 AND line_amount > 0;

-- Purchase Invoices
ALTER TABLE purchase_invoices
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gst_mode varchar(24);

ALTER TABLE purchase_invoice_items
    ADD COLUMN IF NOT EXISTS hsn_code varchar(16),
    ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS taxable_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS line_total numeric(15,2) NOT NULL DEFAULT 0.00;

UPDATE purchase_invoice_items
SET taxable_amount = line_amount, line_total = line_amount
WHERE taxable_amount = 0.00 AND line_amount > 0;

-- Sales Credit Notes
ALTER TABLE sales_credit_notes
    ADD COLUMN IF NOT EXISTS subtotal numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS tax_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS gst_mode varchar(24);

UPDATE sales_credit_notes SET subtotal = amount WHERE subtotal = 0.00 AND amount > 0;

ALTER TABLE sales_credit_note_items
    ADD COLUMN IF NOT EXISTS hsn_code varchar(16),
    ADD COLUMN IF NOT EXISTS gst_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_percent numeric(5,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS discount_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS taxable_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS cgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS sgst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS igst_amount numeric(15,2) NOT NULL DEFAULT 0.00,
    ADD COLUMN IF NOT EXISTS line_total numeric(15,2) NOT NULL DEFAULT 0.00;

UPDATE sales_credit_note_items
SET taxable_amount = line_amount, line_total = line_amount
WHERE taxable_amount = 0.00 AND line_amount > 0;
