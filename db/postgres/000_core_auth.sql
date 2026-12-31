-- Automa Core Auth & Console Schema (PostgreSQL 15+ — run before 001_multichain.sql)
-- Mirrors the 11 SQLite runtime tables for durable production deployments on
-- Neon, Supabase, Railway, or any managed PostgreSQL instance.

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ip_address TEXT,
  user_agent TEXT
);
CREATE INDEX IF NOT EXISTS idx_pg_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_pg_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  account_id TEXT NOT NULL,
  network TEXT NOT NULL CHECK (network IN ('testnet', 'mainnet')),
  asset TEXT NOT NULL DEFAULT 'NEAR',
  custody_type TEXT NOT NULL DEFAULT 'custodial',
  public_key TEXT NOT NULL,
  encrypted_private_key TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  last_synced_balance_yocto NUMERIC(78, 0) NOT NULL DEFAULT 0,
  last_synced_storage_yocto NUMERIC(78, 0) NOT NULL DEFAULT 0,
  last_synced_at TIMESTAMPTZ,
  account_exists_on_chain BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, account_id, network)
);
CREATE INDEX IF NOT EXISTS idx_pg_wallets_user ON wallets(user_id);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'revoked')),
  wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE RESTRICT,
  api_key_prefix TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_activity_at TIMESTAMPTZ,
  UNIQUE (user_id, slug)
);
CREATE INDEX IF NOT EXISTS idx_pg_agents_user ON agents(user_id);

CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  agent_id TEXT NOT NULL UNIQUE REFERENCES agents(id) ON DELETE CASCADE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  asset TEXT NOT NULL DEFAULT 'NEAR',
  max_per_payment_yocto NUMERIC(78, 0) NOT NULL,
  min_per_payment_yocto NUMERIC(78, 0) NOT NULL DEFAULT 0,
  budget_period TEXT NOT NULL CHECK (budget_period IN ('hourly', 'daily', 'weekly', 'monthly')),
  budget_limit_yocto NUMERIC(78, 0) NOT NULL,
  approved_recipients_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  require_human_approval_for_new_recipients BOOLEAN NOT NULL DEFAULT TRUE,
  human_approval_threshold_yocto NUMERIC(78, 0),
  expires_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  category TEXT NOT NULL,
  asset TEXT NOT NULL DEFAULT 'NEAR',
  unit_price_yocto NUMERIC(78, 0) NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified', 'disabled')),
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, recipient_id)
);

CREATE TABLE IF NOT EXISTS payment_requests (
  request_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  idempotency_key TEXT NOT NULL,
  agent_id TEXT NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
  agent_slug TEXT NOT NULL,
  wallet_id TEXT NOT NULL REFERENCES wallets(id) ON DELETE CASCADE,
  network TEXT NOT NULL CHECK (network IN ('testnet', 'mainnet')),
  asset TEXT NOT NULL DEFAULT 'NEAR',
  recipient TEXT NOT NULL,
  amount_yocto NUMERIC(78, 0) NOT NULL,
  amount_near TEXT NOT NULL,
  estimated_fee_yocto NUMERIC(78, 0) NOT NULL,
  estimated_fee_near TEXT NOT NULL,
  purpose TEXT NOT NULL,
  service_reference TEXT,
  status TEXT NOT NULL,
  decision TEXT NOT NULL,
  error_code TEXT,
  reason TEXT NOT NULL,
  policy_checks_json JSONB NOT NULL,
  tx_hash TEXT,
  explorer_url TEXT,
  approval_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  settled_at TIMESTAMPTZ,
  UNIQUE (user_id, idempotency_key)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  type TEXT NOT NULL,
  actor TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS idx_pg_audit_user_ts ON audit_log(user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  encrypted_secret TEXT NOT NULL,
  events_json JSONB NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  last_status INTEGER,
  last_delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallet_auth_nonces (
  nonce TEXT PRIMARY KEY,
  chain_id TEXT NOT NULL,
  address TEXT NOT NULL,
  message TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_pg_wallet_nonces_addr ON wallet_auth_nonces(chain_id, address);
CREATE INDEX IF NOT EXISTS idx_pg_wallet_nonces_expires ON wallet_auth_nonces(expires_at);

CREATE TABLE IF NOT EXISTS linked_wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  chain_id TEXT NOT NULL,
  family TEXT NOT NULL,
  address TEXT NOT NULL,
  wallet_provider TEXT NOT NULL,
  label TEXT NOT NULL,
  last_balance_raw NUMERIC(78, 0) NOT NULL DEFAULT 0,
  last_balance_formatted TEXT NOT NULL DEFAULT '0.00',
  last_symbol TEXT NOT NULL,
  explorer_url TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, chain_id, address)
);
CREATE INDEX IF NOT EXISTS idx_pg_linked_wallets_user ON linked_wallets(user_id);
