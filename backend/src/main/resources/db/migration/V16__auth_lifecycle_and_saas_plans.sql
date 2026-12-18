-- YUS-14 / Fix #10: Auth Lifecycle (Refresh Rotation, Password Reset, TOTP MFA) & SaaS Commercial Plans

CREATE TABLE IF NOT EXISTS subscription_plans (
    id                 BIGSERIAL PRIMARY KEY,
    code               VARCHAR(30)   NOT NULL UNIQUE,
    name               VARCHAR(100)  NOT NULL,
    max_users          INTEGER       NOT NULL,
    max_warehouses     INTEGER       NOT NULL,
    monthly_price_inr  NUMERIC(12,2) NOT NULL DEFAULT 0.00,
    features_summary   VARCHAR(500),
    active             BOOLEAN       NOT NULL DEFAULT TRUE,
    created_by         BIGINT,
    updated_by         BIGINT,
    created_at         TIMESTAMP     NOT NULL DEFAULT NOW(),
    updated_at         TIMESTAMP     NOT NULL DEFAULT NOW()
);

INSERT INTO subscription_plans (code, name, max_users, max_warehouses, monthly_price_inr, features_summary, active)
VALUES
    ('TRIAL', 'Trial (14-Day)', 5, 2, 0.00, 'Up to 5 team members · 2 warehouses · Core ERP', TRUE),
    ('STARTER', 'Starter', 10, 3, 2999.00, 'Up to 10 team members · 3 warehouses · Procurement & Sales', TRUE),
    ('GROWTH', 'Growth Manufacturing', 25, 10, 7999.00, 'Up to 25 team members · 10 warehouses · MRP, Quality & GL', TRUE),
    ('ENTERPRISE', 'Enterprise Unlimited', 500, 100, 24999.00, '500 seats · 100 warehouses · Tally Sync & Multi-Plant', TRUE)
ON CONFLICT (code) DO NOTHING;

ALTER TABLE organizations
    ADD COLUMN IF NOT EXISTS subscription_plan_id BIGINT REFERENCES subscription_plans(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS subscription_status VARCHAR(30) NOT NULL DEFAULT 'TRIAL',
    ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMP;

UPDATE organizations
SET subscription_plan_id = (SELECT id FROM subscription_plans WHERE code = 'ENTERPRISE'),
    subscription_status = 'ACTIVE'
WHERE subscription_plan_id IS NULL;

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS mfa_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS mfa_secret VARCHAR(64);

CREATE TABLE IF NOT EXISTS refresh_tokens (
    id                    BIGSERIAL PRIMARY KEY,
    user_id               BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash            VARCHAR(64)  NOT NULL UNIQUE,
    family_id             VARCHAR(64)  NOT NULL,
    expires_at            TIMESTAMP    NOT NULL,
    revoked_at            TIMESTAMP,
    replaced_by_token_id  BIGINT       REFERENCES refresh_tokens(id) ON DELETE SET NULL,
    created_by            BIGINT,
    updated_by            BIGINT,
    created_at            TIMESTAMP    NOT NULL DEFAULT NOW(),
    updated_at            TIMESTAMP    NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_refresh_user ON refresh_tokens(user_id);
CREATE INDEX IF NOT EXISTS idx_refresh_family ON refresh_tokens(family_id);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id          BIGSERIAL PRIMARY KEY,
    user_id     BIGINT      NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash  VARCHAR(64) NOT NULL UNIQUE,
    expires_at  TIMESTAMP   NOT NULL,
    used_at     TIMESTAMP,
    created_by  BIGINT,
    updated_by  BIGINT,
    created_at  TIMESTAMP   NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMP   NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pwd_reset_user ON password_reset_tokens(user_id);
