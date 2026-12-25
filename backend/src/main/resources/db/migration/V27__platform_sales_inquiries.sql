-- Platform inbound sales inquiries from Contact Sales page

CREATE TABLE IF NOT EXISTS platform_sales_inquiries (
    id BIGSERIAL PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    work_email VARCHAR(160) NOT NULL,
    company VARCHAR(160) NOT NULL,
    phone VARCHAR(40),
    workflow VARCHAR(120) NOT NULL,
    team_size VARCHAR(40) NOT NULL,
    notes TEXT,
    status VARCHAR(30) NOT NULL DEFAULT 'NEW',
    owner_name VARCHAR(120),
    internal_notes TEXT,
    contacted_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by BIGINT,
    updated_by BIGINT
);

CREATE INDEX IF NOT EXISTS idx_platform_sales_inquiries_status_created
    ON platform_sales_inquiries (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_platform_sales_inquiries_email
    ON platform_sales_inquiries (work_email);
