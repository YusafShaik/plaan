-- YUS-17: Multi-revision Sales Quotations & MTO Linked Production Orders

CREATE TABLE IF NOT EXISTS quotations (
    id bigserial PRIMARY KEY,
    organization_id bigint NOT NULL REFERENCES organizations(id),
    quote_number varchar(50) NOT NULL,
    revision_number integer NOT NULL DEFAULT 1,
    parent_quotation_id bigint REFERENCES quotations(id),
    customer_id bigint NOT NULL REFERENCES customers(id),
    dispatch_warehouse_id bigint REFERENCES warehouses(id),
    quote_date date NOT NULL,
    valid_until date,
    customer_reference varchar(120),
    billing_address varchar(500),
    shipping_address varchar(500),
    payment_terms varchar(255),
    notes varchar(1000),
    status varchar(30) NOT NULL DEFAULT 'DRAFT',
    subtotal numeric(15, 2) NOT NULL DEFAULT 0.00,
    discount_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    tax_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    cgst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    sgst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    igst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    gst_mode varchar(24),
    total_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    currency varchar(50) NOT NULL DEFAULT 'INR',
    converted_sales_order_id bigint REFERENCES sales_orders(id),
    version bigint NOT NULL DEFAULT 0,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint,
    CONSTRAINT uk_quotations_org_num_rev UNIQUE (organization_id, quote_number, revision_number)
);

CREATE TABLE IF NOT EXISTS quotation_items (
    id bigserial PRIMARY KEY,
    quotation_id bigint NOT NULL REFERENCES quotations(id) ON DELETE CASCADE,
    item_id bigint NOT NULL REFERENCES items(id),
    unit_of_measure varchar(30) NOT NULL,
    quantity numeric(12, 3) NOT NULL,
    unit_price numeric(12, 2) NOT NULL,
    line_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    hsn_code varchar(16),
    gst_percent numeric(5, 2) NOT NULL DEFAULT 0.00,
    discount_percent numeric(5, 2) NOT NULL DEFAULT 0.00,
    discount_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    taxable_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    cgst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    sgst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    igst_amount numeric(15, 2) NOT NULL DEFAULT 0.00,
    line_total numeric(15, 2) NOT NULL DEFAULT 0.00,
    created_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_by bigint,
    updated_by bigint
);

ALTER TABLE production_orders
    ADD COLUMN IF NOT EXISTS sales_order_id bigint REFERENCES sales_orders(id),
    ADD COLUMN IF NOT EXISTS sales_order_item_id bigint REFERENCES sales_order_items(id);

CREATE INDEX IF NOT EXISTS idx_quotations_org_status ON quotations(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_po_sales_order ON production_orders(organization_id, sales_order_id);
