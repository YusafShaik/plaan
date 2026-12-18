-- YUS-24: Purchase Requisition (PR) & Multi-Supplier RFQ Comparison Matrix

ALTER TABLE approval_requests
    DROP CONSTRAINT IF EXISTS approval_requests_entity_type_check;
ALTER TABLE approval_requests
    ADD CONSTRAINT approval_requests_entity_type_check
    CHECK (entity_type IN ('PURCHASE_ORDER', 'SALES_ORDER', 'ITEM', 'EXPENSE', 'GOODS_RECEIPT', 'LEAD', 'PURCHASE_REQUISITION'));

ALTER TABLE approval_rules
    DROP CONSTRAINT IF EXISTS approval_rules_entity_type_check;
ALTER TABLE approval_rules
    ADD CONSTRAINT approval_rules_entity_type_check
    CHECK (entity_type IN ('PURCHASE_ORDER', 'SALES_ORDER', 'ITEM', 'EXPENSE', 'GOODS_RECEIPT', 'LEAD', 'PURCHASE_REQUISITION'));

CREATE TABLE IF NOT EXISTS purchase_requisitions (
    id                      BIGSERIAL PRIMARY KEY,
    organization_id         BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    pr_number               VARCHAR(50)   NOT NULL,
    requested_by            VARCHAR(255)  NOT NULL,
    department              VARCHAR(120),
    required_by_date        DATE,
    receiving_warehouse_id  BIGINT        NOT NULL REFERENCES warehouses(id),
    notes                   VARCHAR(1000),
    status                  VARCHAR(30)   NOT NULL DEFAULT 'DRAFT',
    approval_state          VARCHAR(30)   NOT NULL DEFAULT 'NOT_REQUIRED',
    estimated_total         NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    created_by              BIGINT,
    updated_by              BIGINT,
    created_at              TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_pr_org_number UNIQUE (organization_id, pr_number)
);

CREATE TABLE IF NOT EXISTS purchase_requisition_items (
    id                   BIGSERIAL PRIMARY KEY,
    requisition_id       BIGINT        NOT NULL REFERENCES purchase_requisitions(id) ON DELETE CASCADE,
    item_id              BIGINT        NOT NULL REFERENCES items(id),
    quantity             NUMERIC(15,3) NOT NULL,
    estimated_unit_price NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    unit_of_measure      VARCHAR(30)   NOT NULL,
    notes                VARCHAR(500)
);

CREATE TABLE IF NOT EXISTS supplier_rfqs (
    id                BIGSERIAL PRIMARY KEY,
    organization_id   BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rfq_number        VARCHAR(50)  NOT NULL,
    requisition_id    BIGINT       NOT NULL REFERENCES purchase_requisitions(id),
    title             VARCHAR(255) NOT NULL,
    issue_date        DATE         NOT NULL,
    response_deadline DATE,
    notes             VARCHAR(1000),
    status            VARCHAR(20)  NOT NULL DEFAULT 'OPEN',
    created_by        BIGINT,
    updated_by        BIGINT,
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_rfq_org_number UNIQUE (organization_id, rfq_number)
);

CREATE TABLE IF NOT EXISTS supplier_rfq_vendors (
    id          BIGSERIAL PRIMARY KEY,
    rfq_id      BIGINT      NOT NULL REFERENCES supplier_rfqs(id) ON DELETE CASCADE,
    supplier_id BIGINT      NOT NULL REFERENCES suppliers(id),
    sent_at     TIMESTAMP   NOT NULL DEFAULT NOW(),
    status      VARCHAR(20) NOT NULL DEFAULT 'INVITED',
    CONSTRAINT uk_rfq_vendor UNIQUE (rfq_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS supplier_quotes (
    id                BIGSERIAL PRIMARY KEY,
    organization_id   BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    rfq_id            BIGINT        NOT NULL REFERENCES supplier_rfqs(id) ON DELETE CASCADE,
    supplier_id       BIGINT        NOT NULL REFERENCES suppliers(id),
    quote_number      VARCHAR(80),
    quote_date        DATE          NOT NULL,
    valid_until       DATE,
    payment_terms     VARCHAR(255),
    remarks           VARCHAR(1000),
    total_landed_cost NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    status            VARCHAR(20)   NOT NULL DEFAULT 'SUBMITTED',
    created_by        BIGINT,
    updated_by        BIGINT,
    created_at        TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_rfq_supplier_quote UNIQUE (rfq_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS supplier_quote_items (
    id                       BIGSERIAL PRIMARY KEY,
    quote_id                 BIGINT        NOT NULL REFERENCES supplier_quotes(id) ON DELETE CASCADE,
    item_id                  BIGINT        NOT NULL REFERENCES items(id),
    requisition_item_id      BIGINT        REFERENCES purchase_requisition_items(id),
    quantity                 NUMERIC(15,3) NOT NULL,
    unit_price               NUMERIC(15,2) NOT NULL,
    gst_percent              NUMERIC(5,2)  NOT NULL DEFAULT 0.00,
    freight_or_other_charges NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    line_subtotal            NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    line_tax_amount          NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    landed_total             NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    lead_time_days           INTEGER       NOT NULL DEFAULT 0,
    remarks                  VARCHAR(500),
    awarded                  BOOLEAN       NOT NULL DEFAULT FALSE,
    purchase_order_id        BIGINT        REFERENCES purchase_orders(id) ON DELETE SET NULL
);

ALTER TABLE purchase_orders
    ADD COLUMN IF NOT EXISTS purchase_requisition_id BIGINT REFERENCES purchase_requisitions(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS rfq_id BIGINT REFERENCES supplier_rfqs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_pr_org_status ON purchase_requisitions(organization_id, status);
CREATE INDEX IF NOT EXISTS idx_rfq_org_req ON supplier_rfqs(organization_id, requisition_id);
