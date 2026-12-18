-- YUS-35: Supplier & Customer Self-Service Portals (scoped external access tokens)

CREATE TABLE IF NOT EXISTS portal_access_tokens (
    id BIGSERIAL PRIMARY KEY,
    organization_id BIGINT NOT NULL REFERENCES organizations(id),
    portal_type VARCHAR(20) NOT NULL,
    supplier_id BIGINT REFERENCES suppliers(id),
    customer_id BIGINT REFERENCES customers(id),
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    label VARCHAR(120),
    expires_at TIMESTAMP NOT NULL,
    revoked BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
    created_by BIGINT,
    updated_by BIGINT,
    CONSTRAINT chk_portal_party CHECK (
        (portal_type = 'VENDOR' AND supplier_id IS NOT NULL AND customer_id IS NULL) OR
        (portal_type = 'CUSTOMER' AND customer_id IS NOT NULL AND supplier_id IS NULL)
    )
);

CREATE INDEX IF NOT EXISTS idx_portal_tokens_org ON portal_access_tokens (organization_id, portal_type);
