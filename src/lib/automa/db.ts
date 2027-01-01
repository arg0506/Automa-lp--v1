import fs from "fs";
import os from "os";
import path from "path";
import { DatabaseSync } from "node:sqlite";

function resolveDbPath(): string {
  const configured = process.env.AUTOMA_DB_PATH?.trim();
  if (configured) return path.resolve(configured);

  // Serverless platforms (Vercel / AWS Lambda) mount process.cwd() read-only.
  // Fall back to /tmp so demo/beta auth flows run without crashing.
  // NOTE: /tmp is ephemeral across cold starts — configure a hosted DB (e.g. Postgres via DATABASE_URL)
  // for durable production persistence.
  if (process.env.VERCEL === "1" || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return path.join(os.tmpdir(), "automa-data", "automa.db");
  }

  return path.join(process.cwd(), ".automa-data", "automa.db");
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  ip_address TEXT,
  user_agent TEXT,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  account_id TEXT NOT NULL,
  network TEXT NOT NULL CHECK (network IN ('testnet', 'mainnet')),
  asset TEXT NOT NULL DEFAULT 'NEAR',
  custody_type TEXT NOT NULL DEFAULT 'custodial',
  public_key TEXT NOT NULL,
  encrypted_private_key TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  last_synced_balance_yocto TEXT NOT NULL DEFAULT '0',
  last_synced_storage_yocto TEXT NOT NULL DEFAULT '0',
  last_synced_at TEXT,
  account_exists_on_chain INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(user_id, account_id, network),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_wallets_user ON wallets(user_id);

CREATE TABLE IF NOT EXISTS agents (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'paused', 'revoked')),
  wallet_id TEXT NOT NULL,
  api_key_prefix TEXT NOT NULL,
  api_key_hash TEXT NOT NULL UNIQUE,
  rate_limit_per_min INTEGER NOT NULL DEFAULT 30,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  last_activity_at TEXT,
  UNIQUE(user_id, slug),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE RESTRICT
);
CREATE INDEX IF NOT EXISTS idx_agents_user ON agents(user_id);
CREATE INDEX IF NOT EXISTS idx_agents_key_hash ON agents(api_key_hash);

CREATE TABLE IF NOT EXISTS policies (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  agent_id TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  asset TEXT NOT NULL DEFAULT 'NEAR',
  max_per_payment_yocto TEXT NOT NULL,
  min_per_payment_yocto TEXT NOT NULL DEFAULT '0',
  budget_period TEXT NOT NULL CHECK (budget_period IN ('hourly', 'daily', 'weekly', 'monthly')),
  budget_limit_yocto TEXT NOT NULL,
  approved_recipients_json TEXT NOT NULL DEFAULT '[]',
  require_human_approval_for_new_recipients INTEGER NOT NULL DEFAULT 1,
  human_approval_threshold_yocto TEXT,
  expires_at TEXT,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS services (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  name TEXT NOT NULL,
  recipient_id TEXT NOT NULL,
  category TEXT NOT NULL,
  asset TEXT NOT NULL DEFAULT 'NEAR',
  unit_price_yocto TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('verified', 'disabled')),
  last_used_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, recipient_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_services_user ON services(user_id);

CREATE TABLE IF NOT EXISTS payment_requests (
  request_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  agent_slug TEXT NOT NULL,
  wallet_id TEXT NOT NULL,
  network TEXT NOT NULL CHECK (network IN ('testnet', 'mainnet')),
  asset TEXT NOT NULL DEFAULT 'NEAR',
  recipient TEXT NOT NULL,
  amount_yocto TEXT NOT NULL,
  amount_near TEXT NOT NULL,
  estimated_fee_yocto TEXT NOT NULL,
  estimated_fee_near TEXT NOT NULL,
  purpose TEXT NOT NULL,
  service_reference TEXT,
  status TEXT NOT NULL,
  decision TEXT NOT NULL,
  error_code TEXT,
  reason TEXT NOT NULL,
  policy_checks_json TEXT NOT NULL,
  tx_hash TEXT,
  explorer_url TEXT,
  approval_note TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  settled_at TEXT,
  UNIQUE(user_id, idempotency_key),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (agent_id) REFERENCES agents(id) ON DELETE CASCADE,
  FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_requests_user_created ON payment_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_agent_created ON payment_requests(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_requests_status ON payment_requests(status);

CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  timestamp TEXT NOT NULL,
  type TEXT NOT NULL,
  actor TEXT NOT NULL,
  subject_id TEXT NOT NULL,
  summary TEXT NOT NULL,
  metadata_json TEXT NOT NULL DEFAULT '{}',
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_audit_user_ts ON audit_log(user_id, timestamp DESC);

CREATE TABLE IF NOT EXISTS webhooks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  url TEXT NOT NULL,
  encrypted_secret TEXT NOT NULL,
  events_json TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  last_status INTEGER,
  last_delivered_at TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_webhooks_user ON webhooks(user_id);

CREATE TABLE IF NOT EXISTS wallet_auth_nonces (
  nonce TEXT PRIMARY KEY,
  chain_id TEXT NOT NULL,
  address TEXT NOT NULL,
  message TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_wallet_nonces_addr ON wallet_auth_nonces(chain_id, address);
CREATE INDEX IF NOT EXISTS idx_wallet_nonces_expires ON wallet_auth_nonces(expires_at);

CREATE TABLE IF NOT EXISTS linked_wallets (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  chain_id TEXT NOT NULL,
  family TEXT NOT NULL,
  address TEXT NOT NULL,
  wallet_provider TEXT NOT NULL,
  label TEXT NOT NULL,
  last_balance_raw TEXT NOT NULL DEFAULT '0',
  last_balance_formatted TEXT NOT NULL DEFAULT '0.00',
  last_symbol TEXT NOT NULL,
  explorer_url TEXT,
  last_synced_at TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(user_id, chain_id, address),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_linked_wallets_user ON linked_wallets(user_id);
`;

const SCHEMA_VERSION = 3;

declare global {
  var __automaSqliteDb:
    | { path: string; version?: number; instance: DatabaseSync }
    | undefined;
}

export function getDb(): DatabaseSync {
  const dbPath = resolveDbPath();
  if (globalThis.__automaSqliteDb && globalThis.__automaSqliteDb.path === dbPath) {
    if (globalThis.__automaSqliteDb.version !== SCHEMA_VERSION) {
      globalThis.__automaSqliteDb.instance.exec(SCHEMA_SQL);
      globalThis.__automaSqliteDb.version = SCHEMA_VERSION;
    }
    return globalThis.__automaSqliteDb.instance;
  }

  const dir = path.dirname(dbPath);
  if (!fs.existsSync(/*turbopackIgnore: true*/ dir)) {
    fs.mkdirSync(/*turbopackIgnore: true*/ dir, { recursive: true, mode: 0o700 });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA synchronous = FULL;");
  db.exec("PRAGMA busy_timeout = 5000;");
  db.exec(SCHEMA_SQL);

  // Safe additive migration for existing local databases created before custody_type
  try {
    db.exec("ALTER TABLE wallets ADD COLUMN custody_type TEXT NOT NULL DEFAULT 'custodial';");
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!/duplicate column name/i.test(msg)) {
      throw err;
    }
  }

  // Enforce strict owner-only permissions on the SQLite database file
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ dbPath)) {
      fs.chmodSync(/*turbopackIgnore: true*/ dbPath, 0o600);
    }
  } catch {
    // Ignore on filesystems that do not support POSIX chmod
  }

  globalThis.__automaSqliteDb = {
    path: dbPath,
    version: SCHEMA_VERSION,
    instance: db,
  };
  return db;
}

/**
 * Runs a synchronous critical section inside an ACID SQLite IMMEDIATE transaction
 * so concurrent budget/balance checks cannot race or double-spend.
 */
export function runTransaction<T>(fn: (db: DatabaseSync) => T): T {
  const db = getDb();
  db.exec("BEGIN IMMEDIATE;");
  try {
    const result = fn(db);
    db.exec("COMMIT;");
    return result;
  } catch (err) {
    try {
      db.exec("ROLLBACK;");
    } catch {
      // ignore rollback failure if connection already rolled back
    }
    throw err;
  }
}
