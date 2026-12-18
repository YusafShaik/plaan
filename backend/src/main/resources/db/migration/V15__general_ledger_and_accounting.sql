-- YUS-27: Double-Entry General Ledger (Chart of Accounts, Journal Entries, Lines & Tally XML Sync)
CREATE TABLE IF NOT EXISTS gl_accounts (
    id                BIGSERIAL PRIMARY KEY,
    organization_id   BIGINT       NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    account_code      VARCHAR(30)  NOT NULL,
    name              VARCHAR(150) NOT NULL,
    account_type      VARCHAR(20)  NOT NULL,
    sub_type          VARCHAR(40),
    parent_id         BIGINT       REFERENCES gl_accounts(id) ON DELETE SET NULL,
    system_code       VARCHAR(40),
    tally_ledger_name VARCHAR(150),
    active            BOOLEAN      NOT NULL DEFAULT TRUE,
    created_by        BIGINT,
    updated_by        BIGINT,
    created_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP    NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_gl_acct_org_code UNIQUE (organization_id, account_code)
);

CREATE TABLE IF NOT EXISTS journal_entries (
    id                BIGSERIAL PRIMARY KEY,
    organization_id   BIGINT        NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    entry_number      VARCHAR(50)   NOT NULL,
    entry_date        DATE          NOT NULL,
    source_type       VARCHAR(40)   NOT NULL,
    source_id         BIGINT,
    source_ref_number VARCHAR(60),
    voucher_type      VARCHAR(30)   NOT NULL DEFAULT 'Journal',
    narration         VARCHAR(500),
    total_debit       NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    total_credit      NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    status            VARCHAR(20)   NOT NULL DEFAULT 'POSTED',
    posted_by         VARCHAR(150),
    created_by        BIGINT,
    updated_by        BIGINT,
    created_at        TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at        TIMESTAMP     NOT NULL DEFAULT NOW(),
    CONSTRAINT uk_jv_org_number UNIQUE (organization_id, entry_number)
);

CREATE TABLE IF NOT EXISTS journal_lines (
    id               BIGSERIAL PRIMARY KEY,
    journal_entry_id BIGINT        NOT NULL REFERENCES journal_entries(id) ON DELETE CASCADE,
    gl_account_id    BIGINT        NOT NULL REFERENCES gl_accounts(id),
    debit_amount     NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    credit_amount    NUMERIC(15,2) NOT NULL DEFAULT 0.00,
    party_type       VARCHAR(20),
    party_id         BIGINT,
    party_name       VARCHAR(150),
    cost_center      VARCHAR(80),
    memo             VARCHAR(255),
    created_by       BIGINT,
    updated_by       BIGINT,
    created_at       TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMP     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gl_org_sys ON gl_accounts(organization_id, system_code);
CREATE INDEX IF NOT EXISTS idx_jv_org_date ON journal_entries(organization_id, entry_date);
CREATE INDEX IF NOT EXISTS idx_jv_org_source ON journal_entries(organization_id, source_type, source_id);
CREATE INDEX IF NOT EXISTS idx_jl_account ON journal_lines(gl_account_id);
