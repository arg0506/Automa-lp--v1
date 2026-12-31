-- Automa Multi-Chain Production Schema (PostgreSQL 15+)
-- Migrates single-chain SQLite yoctoNEAR columns to CAIP-2 / CAIP-19 integer units,
-- adds row-locked EVM nonce tracking, USD cross-chain budgets, oracle snapshots,
-- and NEAR Chain Signatures (MPC) signing intents.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. Chain & Asset Registry (prevents ticker spoofing via pinned contract/mint)
CREATE TABLE IF NOT EXISTS chains (
  chain_id TEXT PRIMARY KEY,                      -- e.g. 'near:testnet', 'eip155:8453', 'solana:mainnet'
  family TEXT NOT NULL CHECK (family IN ('near', 'evm', 'svm', 'utxo', 'move')),
  environment TEXT NOT NULL CHECK (environment IN ('testnet', 'mainnet')),
  name TEXT NOT NULL,
  native_symbol TEXT NOT NULL,
  native_decimals SMALLINT NOT NULL,
  explorer_url TEXT NOT NULL,
  finality_confirmations INTEGER NOT NULL DEFAULT 1,
  direct_signing BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS assets (
  asset_id TEXT PRIMARY KEY,                      -- e.g. 'eip155:8453/erc20:0x833589...'
  chain_id TEXT NOT NULL REFERENCES chains(chain_id) ON DELETE CASCADE,
  symbol TEXT NOT NULL,
  decimals SMALLINT NOT NULL,
  is_native BOOLEAN NOT NULL DEFAULT FALSE,
  contract_address TEXT,                          -- NULL for native coin; REQUIRED for tokens
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (is_native OR contract_address IS NOT NULL),
  UNIQUE (chain_id, asset_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_assets_chain_contract
  ON assets (chain_id, LOWER(contract_address))
  WHERE contract_address IS NOT NULL;

-- 2. Multi-Chain Wallets (EOA, watch-only, or MPC derived via NEAR Chain Signatures)
CREATE TABLE IF NOT EXISTS mc_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  chain_id TEXT NOT NULL REFERENCES chains(chain_id),
  address TEXT NOT NULL,
  custody_type TEXT NOT NULL CHECK (custody_type IN ('connected', 'custodial', 'mpc_derived')),
  mpc_derivation_path TEXT,                       -- e.g. 'automa/{user}/{agent}/eip155-8453/v1'
  mpc_domain_id SMALLINT CHECK (mpc_domain_id IN (0, 1)),
  public_key TEXT,
  last_synced_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, chain_id, LOWER(address))
);

CREATE TABLE IF NOT EXISTS mc_wallet_balances (
  wallet_id UUID NOT NULL REFERENCES mc_wallets(id) ON DELETE CASCADE,
  asset_id TEXT NOT NULL REFERENCES assets(asset_id),
  balance_raw NUMERIC(78, 0) NOT NULL DEFAULT 0,  -- exact integer base units (supports uint256)
  reserved_raw NUMERIC(78, 0) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (wallet_id, asset_id),
  CHECK (balance_raw >= 0 AND reserved_raw >= 0)
);

-- 3. Row-Locked EVM Nonce Tracker (prevents parallel agent nonce collisions)
CREATE TABLE IF NOT EXISTS evm_nonces (
  chain_id TEXT NOT NULL REFERENCES chains(chain_id),
  address TEXT NOT NULL CHECK (address = LOWER(address)),
  next_nonce BIGINT NOT NULL DEFAULT 0 CHECK (next_nonce >= 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (chain_id, address)
);

-- 4. USD Price Oracle Snapshots (auditable prices for fail-closed USD policy checks)
CREATE TABLE IF NOT EXISTS price_snapshots (
  id BIGSERIAL PRIMARY KEY,
  symbol TEXT NOT NULL,
  price_micro_usd BIGINT NOT NULL CHECK (price_micro_usd > 0), -- $1.00 = 1000000
  source TEXT NOT NULL,
  fetched_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_price_snapshots_symbol_time
  ON price_snapshots (symbol, fetched_at DESC);

-- 5. Cross-Chain USD Agent Budget Policies
CREATE TABLE IF NOT EXISTS usd_budget_policies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  enabled BOOLEAN NOT NULL DEFAULT TRUE,
  max_per_tx_micro_usd BIGINT NOT NULL CHECK (max_per_tx_micro_usd > 0),
  period TEXT NOT NULL CHECK (period IN ('hourly', 'daily', 'weekly', 'monthly')),
  period_limit_micro_usd BIGINT NOT NULL CHECK (period_limit_micro_usd > 0),
  allowed_chain_ids TEXT[] NOT NULL DEFAULT ARRAY['near:testnet'],
  allowed_asset_ids TEXT[] NOT NULL DEFAULT ARRAY['near:testnet/slip44:397'],
  max_oracle_age_seconds INTEGER NOT NULL DEFAULT 300 CHECK (max_oracle_age_seconds BETWEEN 10 AND 3600),
  require_memo_chains TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (agent_id)
);

-- 6. Generalized Multi-Chain Payment Requests
CREATE TABLE IF NOT EXISTS mc_payment_requests (
  request_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  wallet_id UUID NOT NULL REFERENCES mc_wallets(id),
  chain_id TEXT NOT NULL REFERENCES chains(chain_id),
  asset_id TEXT NOT NULL REFERENCES assets(asset_id),
  idempotency_key TEXT NOT NULL,
  recipient TEXT NOT NULL,
  destination_memo TEXT,
  amount_raw NUMERIC(78, 0) NOT NULL CHECK (amount_raw > 0),
  estimated_fee_raw NUMERIC(78, 0) NOT NULL DEFAULT 0,
  fee_asset_id TEXT REFERENCES assets(asset_id),
  amount_micro_usd BIGINT,
  oracle_snapshot_id BIGINT REFERENCES price_snapshots(id),
  status TEXT NOT NULL CHECK (
    status IN (
      'created', 'validating', 'rejected', 'awaiting_approval',
      'authorized', 'submitted', 'pending_confirmation',
      'confirmed', 'failed', 'expired', 'cancelled'
    )
  ),
  evm_nonce BIGINT,
  tx_hash TEXT,
  replacement_tx_hashes TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], -- RBF / fee bumps
  confirmations INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  finalized_at TIMESTAMPTZ,
  FOREIGN KEY (chain_id, asset_id) REFERENCES assets(chain_id, asset_id),
  UNIQUE (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_mc_payments_agent_period
  ON mc_payment_requests (agent_id, status, created_at DESC);

-- 7. NEAR Chain Signatures (MPC) Signing Intents
CREATE TABLE IF NOT EXISTS mpc_signing_intents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL,
  request_id TEXT NOT NULL REFERENCES mc_payment_requests(request_id) ON DELETE CASCADE,
  mpc_contract_id TEXT NOT NULL,                  -- 'v1.signer' or 'v1.signer-prod.testnet'
  derivation_path TEXT NOT NULL,
  domain_id SMALLINT NOT NULL CHECK (domain_id IN (0, 1)),
  payload_digest_hex TEXT NOT NULL CHECK (payload_digest_hex ~ '^0x[0-9a-fA-F]{64}$'),
  near_tx_hash TEXT,
  signature_hex TEXT,
  status TEXT NOT NULL CHECK (status IN ('prepared', 'submitted', 'signed', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
