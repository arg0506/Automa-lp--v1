import type { DatabaseSync } from "node:sqlite";
import { verifyUserPassword } from "./auth";
import {
  decryptSecret,
  encryptSecret,
  generateAgentApiKey,
  generateWebhookSecret,
  hashApiKey,
  makeId,
  verifyApiKey,
} from "./crypto";
import { getDb, runTransaction } from "./db";
import { addMinor, formatNear, parseNear, pctUsed } from "./money";
import {
  broadcastNearTransfer,
  fetchOnChainAccountState,
  generateRealTestnetWallet,
  getExplorerAccountUrl,
  getFaucetUrl,
  getPrimaryRpcUrl,
  isMainnetEnabled,
  isValidNearAccountId,
  verifyImportedWalletOnChain,
  verifyNearTransaction,
} from "./near";
import {
  computeAgentPeriodUsage,
  computeWalletReservations,
  evaluatePaymentPolicy,
} from "./policy-engine";
import { dispatchWebhooks, validateWebhookUrl } from "./webhooks";
import {
  ESTIMATED_TRANSFER_FEE_YOCTO,
  type AgentRecord,
  type AgentView,
  type AlertItem,
  type AuditEventRecord,
  type AuditEventType,
  type BudgetPeriod,
  type DashboardSnapshot,
  type NearNetwork,
  type PaymentRequestRecord,
  type PolicyCheckResult,
  type PolicyRecord,
  type PolicyView,
  type ServiceRecord,
  type ServiceView,
  type SubmitPaymentInput,
  type SubmitPaymentResponse,
  type UserPublic,
  type WalletRecord,
  type WalletView,
  type WebhookEventName,
  type WebhookPublic,
} from "./types";

const ZERO = BigInt(0);
const LOW_BALANCE_YOCTO = BigInt("50000000000000000000000"); // 0.05 NEAR

function logAudit(
  db: DatabaseSync,
  userId: string,
  type: AuditEventType,
  actor: string,
  subjectId: string,
  summary: string,
  metadata: Record<string, string | number | boolean | null> = {},
) {
  db.prepare(
    `INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    makeId("aud"),
    userId,
    new Date().toISOString(),
    type,
    actor,
    subjectId,
    summary,
    JSON.stringify(metadata),
  );
}

// ---------- SQLite Row Mappers ----------

function mapWallet(row: Record<string, unknown>): WalletRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    accountId: String(row.account_id),
    network: row.network as NearNetwork,
    asset: "NEAR",
    custodyType: row.custody_type === "connected" ? "connected" : "custodial",
    publicKey: String(row.public_key),
    encryptedPrivateKey: String(row.encrypted_private_key),
    keyVersion: Number(row.key_version),
    lastSyncedBalanceYocto: String(row.last_synced_balance_yocto),
    lastSyncedStorageYocto: String(row.last_synced_storage_yocto),
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    accountExistsOnChain: Boolean(row.account_exists_on_chain),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapAgent(row: Record<string, unknown>): AgentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    slug: String(row.slug),
    name: String(row.name),
    role: String(row.role),
    status: row.status as AgentRecord["status"],
    walletId: String(row.wallet_id),
    apiKeyPrefix: String(row.api_key_prefix),
    apiKeyHash: String(row.api_key_hash),
    rateLimitPerMin: Number(row.rate_limit_per_min),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    lastActivityAt: row.last_activity_at ? String(row.last_activity_at) : null,
  };
}

function mapPolicy(row: Record<string, unknown>): PolicyRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    agentId: String(row.agent_id),
    enabled: Boolean(row.enabled),
    asset: "NEAR",
    maxPerPaymentYocto: String(row.max_per_payment_yocto),
    minPerPaymentYocto: String(row.min_per_payment_yocto),
    budgetPeriod: row.budget_period as BudgetPeriod,
    budgetLimitYocto: String(row.budget_limit_yocto),
    approvedRecipients: JSON.parse(String(row.approved_recipients_json)) as string[],
    requireHumanApprovalForNewRecipients: Boolean(
      row.require_human_approval_for_new_recipients,
    ),
    humanApprovalThresholdYocto: row.human_approval_threshold_yocto
      ? String(row.human_approval_threshold_yocto)
      : null,
    expiresAt: row.expires_at ? String(row.expires_at) : null,
    updatedAt: String(row.updated_at),
  };
}

function mapService(row: Record<string, unknown>): ServiceRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    name: String(row.name),
    recipientId: String(row.recipient_id),
    category: String(row.category),
    asset: "NEAR",
    unitPriceYocto: String(row.unit_price_yocto),
    status: row.status as ServiceRecord["status"],
    lastUsedAt: row.last_used_at ? String(row.last_used_at) : null,
    createdAt: String(row.created_at),
  };
}

function mapRequest(row: Record<string, unknown>): PaymentRequestRecord {
  return {
    requestId: String(row.request_id),
    userId: String(row.user_id),
    idempotencyKey: String(row.idempotency_key),
    agentId: String(row.agent_id),
    agentSlug: String(row.agent_slug),
    walletId: String(row.wallet_id),
    network: row.network as NearNetwork,
    asset: "NEAR",
    recipient: String(row.recipient),
    amountYocto: String(row.amount_yocto),
    amountNear: String(row.amount_near),
    estimatedFeeYocto: String(row.estimated_fee_yocto),
    estimatedFeeNear: String(row.estimated_fee_near),
    purpose: String(row.purpose),
    serviceReference: row.service_reference ? String(row.service_reference) : null,
    status: row.status as PaymentRequestRecord["status"],
    decision: row.decision as PaymentRequestRecord["decision"],
    errorCode: row.error_code
      ? (String(row.error_code) as PaymentRequestRecord["errorCode"])
      : null,
    reason: String(row.reason),
    policyChecks: JSON.parse(
      String(row.policy_checks_json),
    ) as PolicyCheckResult[],
    txHash: row.tx_hash ? String(row.tx_hash) : null,
    explorerUrl: row.explorer_url ? String(row.explorer_url) : null,
    approvalNote: row.approval_note ? String(row.approval_note) : null,
    createdAt: String(row.created_at),
    expiresAt: String(row.expires_at),
    updatedAt: String(row.updated_at),
    settledAt: row.settled_at ? String(row.settled_at) : null,
  };
}

function mapAudit(row: Record<string, unknown>): AuditEventRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    timestamp: String(row.timestamp),
    type: String(row.type) as AuditEventType,
    actor: String(row.actor),
    subjectId: String(row.subject_id),
    summary: String(row.summary),
    metadata: JSON.parse(String(row.metadata_json)) as AuditEventRecord["metadata"],
  };
}

function mapWebhookPublic(row: Record<string, unknown>): WebhookPublic {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    url: String(row.url),
    events: JSON.parse(String(row.events_json)) as WebhookEventName[],
    enabled: Boolean(row.enabled),
    lastStatus: row.last_status !== null && row.last_status !== undefined ? Number(row.last_status) : null,
    lastDeliveredAt: row.last_delivered_at ? String(row.last_delivered_at) : null,
    createdAt: String(row.created_at),
  };
}

function loadUserRequests(db: DatabaseSync, userId: string): PaymentRequestRecord[] {
  const rows = db
    .prepare(
      "SELECT * FROM payment_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 250",
    )
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapRequest);
}

/**
 * Loads ALL non-rejected payment requests (confirmed spends and active
 * reservations) without a row limit so rejected request floods can never
 * evict prior spending history from budget or reservation enforcement.
 */
function loadAccountableRequests(
  db: DatabaseSync,
  userId: string,
): PaymentRequestRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM payment_requests
       WHERE user_id = ?
         AND status IN ('awaiting_approval', 'authorized', 'submitted', 'pending_confirmation', 'confirmed')
       ORDER BY created_at DESC`,
    )
    .all(userId) as Record<string, unknown>[];
  return rows.map(mapRequest);
}

function toPaymentResponse(
  record: PaymentRequestRecord,
  deduplicated: boolean,
): SubmitPaymentResponse {
  return {
    request_id: record.requestId,
    idempotency_key: record.idempotencyKey,
    deduplicated,
    status: record.status,
    decision: record.decision,
    error_code: record.errorCode,
    reason: record.reason,
    approval_required: record.status === "awaiting_approval",
    tx_hash: record.txHash,
    explorer_url: record.explorerUrl,
    amount: record.amountNear,
    asset: "NEAR",
    network: record.network,
    recipient: record.recipient,
    estimated_fee: record.estimatedFeeNear,
    policy_checks: record.policyChecks,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
  };
}

// ---------- Dashboard Snapshot ----------

export function getDashboardSnapshot(user: UserPublic): DashboardSnapshot {
  const db = getDb();
  const now = new Date();
  const dayAgoMs = now.getTime() - 24 * 60 * 60 * 1000;

  const walletRows = db
    .prepare("SELECT * FROM wallets WHERE user_id = ? ORDER BY created_at DESC")
    .all(user.id) as Record<string, unknown>[];
  const agentRows = db
    .prepare("SELECT * FROM agents WHERE user_id = ? ORDER BY created_at DESC")
    .all(user.id) as Record<string, unknown>[];
  const policyRows = db
    .prepare("SELECT * FROM policies WHERE user_id = ?")
    .all(user.id) as Record<string, unknown>[];
  const serviceRows = db
    .prepare("SELECT * FROM services WHERE user_id = ? ORDER BY created_at DESC")
    .all(user.id) as Record<string, unknown>[];
  const auditRows = db
    .prepare(
      "SELECT * FROM audit_log WHERE user_id = ? ORDER BY timestamp DESC LIMIT 120",
    )
    .all(user.id) as Record<string, unknown>[];
  const webhookRows = db
    .prepare("SELECT * FROM webhooks WHERE user_id = ? ORDER BY created_at DESC")
    .all(user.id) as Record<string, unknown>[];

  const requests = loadUserRequests(db, user.id);
  const accountableRequests = loadAccountableRequests(db, user.id);
  const walletRecords = walletRows.map(mapWallet);
  const agentRecords = agentRows.map(mapAgent);
  const policyRecords = policyRows.map(mapPolicy);

  const policyByAgent = new Map(policyRecords.map((p) => [p.agentId, p]));
  const slugByAgent = new Map(agentRecords.map((a) => [a.id, a.slug]));

  const wallets: WalletView[] = walletRecords.map((w) => {
    const { encryptedPrivateKey: _omit, ...pub } = w;
    void _omit;
    const reserved = computeWalletReservations(w.id, accountableRequests);
    const total = BigInt(w.lastSyncedBalanceYocto);
    const storage = BigInt(w.lastSyncedStorageYocto);
    const spendable = total > storage + reserved ? total - storage - reserved : ZERO;
    let spent24h = ZERO;
    for (const r of accountableRequests) {
      if (
        r.walletId === w.id &&
        r.status === "confirmed" &&
        Date.parse(r.updatedAt) >= dayAgoMs
      ) {
        spent24h += BigInt(r.amountYocto);
      }
    }
    return {
      ...pub,
      reservedYocto: reserved.toString(),
      availableYocto: spendable.toString(),
      spent24hYocto: spent24h.toString(),
      totalBalanceNear: formatNear(total, 5),
      reservedNear: formatNear(reserved, 5),
      availableNear: formatNear(spendable, 5),
      spent24hNear: formatNear(spent24h, 5),
      storageReserveNear: formatNear(storage, 5),
      explorerUrl: getExplorerAccountUrl(w.accountId, w.network),
      faucetUrl: getFaucetUrl(w.network),
    };
  });

  const agents: AgentView[] = agentRecords.map((a) => {
    const { apiKeyHash: _omit, ...pub } = a;
    void _omit;
    const pol = policyByAgent.get(a.id);
    const usage = pol
      ? computeAgentPeriodUsage(a.id, pol.budgetPeriod, accountableRequests, now)
      : { spent: ZERO, reserved: ZERO };
    const limit = pol ? BigInt(pol.budgetLimitYocto) : ZERO;
    const remaining =
      limit > usage.spent + usage.reserved ? limit - usage.spent - usage.reserved : ZERO;
    const agentReqs = requests.filter((r) => r.agentId === a.id);

    return {
      ...pub,
      spentInPeriodYocto: usage.spent.toString(),
      reservedYocto: usage.reserved.toString(),
      budgetRemainingYocto: remaining.toString(),
      spentInPeriodNear: formatNear(usage.spent, 5),
      reservedNear: formatNear(usage.reserved, 5),
      budgetRemainingNear: formatNear(remaining, 5),
      budgetLimitNear: formatNear(limit, 5),
      maxPerPaymentNear: pol ? formatNear(pol.maxPerPaymentYocto, 5) : "0.00",
      requestCount: agentReqs.length,
      rejectedCount: agentReqs.filter((r) => r.status === "rejected").length,
      pendingApprovalCount: agentReqs.filter(
        (r) => r.status === "awaiting_approval",
      ).length,
    };
  });

  const policies: PolicyView[] = policyRecords.map((p) => ({
    ...p,
    agentSlug: slugByAgent.get(p.agentId) ?? p.agentId,
    maxPerPaymentNear: formatNear(p.maxPerPaymentYocto, 5),
    minPerPaymentNear: formatNear(p.minPerPaymentYocto, 5),
    budgetLimitNear: formatNear(p.budgetLimitYocto, 5),
    humanApprovalThresholdNear: p.humanApprovalThresholdYocto
      ? formatNear(p.humanApprovalThresholdYocto, 5)
      : null,
  }));

  const services: ServiceView[] = serviceRows.map((row) => {
    const s = mapService(row);
    return { ...s, unitPriceNear: formatNear(s.unitPriceYocto, 5) };
  });

  const alerts: AlertItem[] = [];
  const pendingApprovals = requests.filter((r) => r.status === "awaiting_approval");
  const pendingTxs = requests.filter(
    (r) => r.status === "submitted" || r.status === "pending_confirmation",
  );

  if (wallets.length === 0) {
    alerts.push({
      id: "alert_no_wallets",
      severity: "info",
      title: "Connect or generate a real NEAR Testnet wallet to start",
      detail: "Generate a fresh Ed25519 wallet or import an existing funded account verified live on-chain.",
      targetTab: "wallets",
    });
  }
  if (pendingApprovals.length > 0) {
    alerts.push({
      id: "alert_approvals",
      severity: "warning",
      title: `${pendingApprovals.length} payment${pendingApprovals.length > 1 ? "s" : ""} awaiting owner approval`,
      detail: "Review recipient account ID and policy trace before broadcasting on-chain.",
      targetTab: "activity",
    });
  }
  if (pendingTxs.length > 0) {
    alerts.push({
      id: "alert_pending_tx",
      severity: "info",
      title: `${pendingTxs.length} transaction${pendingTxs.length > 1 ? "s" : ""} awaiting finality`,
      detail: "Verify live tx status via NEAR RPC before retrying.",
      targetTab: "activity",
    });
  }
  for (const w of wallets) {
    if (!w.accountExistsOnChain) {
      alerts.push({
        id: `alert_unfunded_${w.id}`,
        severity: "warning",
        title: `Wallet "${w.name}" is not funded on-chain yet`,
        detail: `Send NEAR ${w.network} tokens to ${w.accountId} and click Sync Balance.`,
        targetTab: "wallets",
      });
    } else if (BigInt(w.availableYocto) < LOW_BALANCE_YOCTO) {
      alerts.push({
        id: `alert_low_${w.id}`,
        severity: "critical",
        title: `Low balance on ${w.name}`,
        detail: `Only ${w.availableNear} NEAR spendable after storage & pending reservations.`,
        targetTab: "wallets",
      });
    }
  }
  for (const a of agents) {
    const pol = policyByAgent.get(a.id);
    if (pol && a.status === "active") {
      const used = pctUsed(
        addMinor(a.spentInPeriodYocto, a.reservedYocto),
        pol.budgetLimitYocto,
      );
      if (used >= 80) {
        alerts.push({
          id: `alert_budget_${a.id}`,
          severity: "warning",
          title: `${a.name} at ${used.toFixed(0)}% of ${pol.budgetPeriod} budget`,
          detail: `${a.budgetRemainingNear} NEAR remaining.`,
          targetTab: "policies",
        });
      }
    }
  }

  let totalBal = ZERO;
  let totalRes = ZERO;
  let totalAvail = ZERO;
  let totalSpent = ZERO;
  for (const w of wallets) {
    totalBal += BigInt(w.lastSyncedBalanceYocto);
    totalRes += BigInt(w.reservedYocto);
    totalAvail += BigInt(w.availableYocto);
    totalSpent += BigInt(w.spent24hYocto);
  }

  return {
    user,
    config: {
      testnetRpcUrl: getPrimaryRpcUrl("testnet"),
      mainnetEnabled: isMainnetEnabled(),
      custodyModel: "encrypted_aes256gcm_custodial",
    },
    updatedAt: now.toISOString(),
    summary: {
      totalBalanceNear: formatNear(totalBal, 5),
      reservedNear: formatNear(totalRes, 5),
      availableNear: formatNear(totalAvail, 5),
      spent24hNear: formatNear(totalSpent, 5),
      walletCount: wallets.length,
      pendingApprovalCount: pendingApprovals.length,
      pendingTxCount: pendingTxs.length,
      activeAgentCount: agents.filter((a) => a.status === "active").length,
      pausedOrRevokedAgentCount: agents.filter((a) => a.status !== "active").length,
      rejectedCount: requests.filter((r) => r.status === "rejected").length,
      confirmedCount: requests.filter((r) => r.status === "confirmed").length,
    },
    wallets,
    agents,
    policies,
    services,
    requests,
    auditLog: auditRows.map(mapAudit),
    webhooks: webhookRows.map(mapWebhookPublic),
    alerts,
  };
}

// ---------- Wallets (Real NEAR RPC + AES-256-GCM Custody) ----------

export async function createRealWallet(
  user: UserPublic,
  input: { name: string; preferredAccountId?: string },
): Promise<{ snapshot: DashboardSnapshot; note: string; accountId: string }> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Wallet name must be at least 2 characters.");

  const generated = await generateRealTestnetWallet(input.preferredAccountId);
  const encryptedKey = encryptSecret(generated.privateKeyEd25519);
  const id = makeId("wal");
  const now = new Date().toISOString();

  runTransaction((db) => {
    db.prepare(
      `INSERT INTO wallets (
        id, user_id, name, account_id, network, asset, public_key,
        encrypted_private_key, key_version, last_synced_balance_yocto,
        last_synced_storage_yocto, last_synced_at, account_exists_on_chain,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, 'testnet', 'NEAR', ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      name,
      generated.accountId,
      generated.publicKey,
      encryptedKey,
      generated.amountYocto,
      generated.storageReserveYocto,
      now,
      generated.accountExistsOnChain ? 1 : 0,
      now,
      now,
    );

    logAudit(
      db,
      user.id,
      "wallet.created",
      user.email,
      id,
      `Created encrypted NEAR Testnet wallet "${name}" (${generated.accountId}).`,
      { accountId: generated.accountId, onChain: generated.accountExistsOnChain },
    );
  });

  return {
    snapshot: getDashboardSnapshot(user),
    note: generated.creationNote,
    accountId: generated.accountId,
  };
}

export async function importRealWallet(
  user: UserPublic,
  input: {
    name: string;
    accountId: string;
    privateKeyEd25519: string;
    network: NearNetwork;
  },
): Promise<DashboardSnapshot> {
  const name = input.name.trim();
  if (name.length < 2) throw new Error("Wallet name must be at least 2 characters.");

  const verified = await verifyImportedWalletOnChain(
    input.accountId,
    input.privateKeyEd25519,
    input.network,
  );
  const encryptedKey = encryptSecret(verified.privateKeyEd25519);
  const id = makeId("wal");
  const now = new Date().toISOString();

  runTransaction((db) => {
    db.prepare(
      `INSERT INTO wallets (
        id, user_id, name, account_id, network, asset, public_key,
        encrypted_private_key, key_version, last_synced_balance_yocto,
        last_synced_storage_yocto, last_synced_at, account_exists_on_chain,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'NEAR', ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      name,
      verified.accountId,
      input.network,
      verified.publicKey,
      encryptedKey,
      verified.amountYocto,
      verified.storageReserveYocto,
      now,
      verified.accountExistsOnChain ? 1 : 0,
      now,
      now,
    );

    logAudit(
      db,
      user.id,
      "wallet.imported",
      user.email,
      id,
      `Imported & on-chain verified FullAccess wallet "${name}" (${verified.accountId} on ${input.network}).`,
      { accountId: verified.accountId, network: input.network },
    );
  });

  return getDashboardSnapshot(user);
}

export async function connectExternalWallet(
  user: UserPublic,
  input: {
    name?: string;
    accountId: string;
    network: NearNetwork;
    publicKey?: string;
  },
): Promise<DashboardSnapshot> {
  const accountId = input.accountId.trim().toLowerCase();
  if (!isValidNearAccountId(accountId)) {
    throw new Error("Enter a valid NEAR account ID (e.g. alice.testnet).");
  }
  const state = await fetchOnChainAccountState(accountId, input.network);
  const name = input.name?.trim() || accountId;
  const id = makeId("wal");
  const now = new Date().toISOString();

  runTransaction((db) => {
    const existing = db
      .prepare(
        "SELECT id FROM wallets WHERE user_id = ? AND account_id = ? AND network = ?",
      )
      .get(user.id, accountId, input.network) as { id: string } | undefined;

    if (existing) {
      db.prepare(
        `UPDATE wallets
         SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
             last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      ).run(
        state.amountYocto,
        state.storageReserveYocto,
        now,
        state.exists ? 1 : 0,
        now,
        existing.id,
        user.id,
      );
      logAudit(
        db,
        user.id,
        "wallet.synced",
        user.email,
        existing.id,
        `Reconnected & synced external wallet ${accountId} (${input.network}).`,
        { accountId, network: input.network },
      );
      return;
    }

    db.prepare(
      `INSERT INTO wallets (
        id, user_id, name, account_id, network, asset, custody_type, public_key,
        encrypted_private_key, key_version, last_synced_balance_yocto,
        last_synced_storage_yocto, last_synced_at, account_exists_on_chain,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'NEAR', 'connected', ?, '', 1, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      user.id,
      name,
      accountId,
      input.network,
      input.publicKey?.trim() || "external-wallet",
      state.amountYocto,
      state.storageReserveYocto,
      now,
      state.exists ? 1 : 0,
      now,
      now,
    );

    logAudit(
      db,
      user.id,
      "wallet.imported",
      user.email,
      id,
      `Connected external NEAR wallet "${name}" (${accountId} on ${input.network}, ${formatNear(state.amountYocto, 4)} NEAR).`,
      { accountId, network: input.network, custodyType: "connected" },
    );
  });

  return getDashboardSnapshot(user);
}

export function disconnectWallet(user: UserPublic, walletId: string): DashboardSnapshot {
  runTransaction((db) => {
    const row = db
      .prepare("SELECT account_id FROM wallets WHERE id = ? AND user_id = ?")
      .get(walletId, user.id) as { account_id: string } | undefined;
    if (!row) throw new Error("Wallet not found.");

    const agentRef = db
      .prepare("SELECT slug FROM agents WHERE wallet_id = ? AND user_id = ? LIMIT 1")
      .get(walletId, user.id) as { slug: string } | undefined;
    if (agentRef) {
      throw new Error(
        `Wallet "${row.account_id}" is linked to agent "${agentRef.slug}". Remove or reassign that agent before disconnecting.`,
      );
    }

    db.prepare("DELETE FROM wallets WHERE id = ? AND user_id = ?").run(
      walletId,
      user.id,
    );
    logAudit(
      db,
      user.id,
      "wallet.deleted",
      user.email,
      walletId,
      `Disconnected wallet "${row.account_id}".`,
    );
  });

  return getDashboardSnapshot(user);
}

export async function syncWalletOnChain(
  user: UserPublic,
  walletId: string,
): Promise<DashboardSnapshot> {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
    .get(walletId, user.id) as Record<string, unknown> | undefined;
  if (!row) throw new Error("Wallet not found.");
  const wallet = mapWallet(row);

  const state = await fetchOnChainAccountState(wallet.accountId, wallet.network);
  const now = new Date().toISOString();

  runTransaction((txDb) => {
    txDb
      .prepare(
        `UPDATE wallets
         SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
             last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
         WHERE id = ? AND user_id = ?`,
      )
      .run(
        state.amountYocto,
        state.storageReserveYocto,
        now,
        state.exists ? 1 : 0,
        now,
        wallet.id,
        user.id,
      );

    logAudit(
      txDb,
      user.id,
      "wallet.synced",
      user.email,
      wallet.id,
      `Synced ${wallet.accountId} on ${wallet.network}: ${formatNear(state.amountYocto, 5)} NEAR (${state.exists ? "exists on-chain" : "unfunded"}).`,
      { onChain: state.exists },
    );
  });

  return getDashboardSnapshot(user);
}

export function exportWalletPrivateKey(
  user: UserPublic,
  walletId: string,
  ownerPassword: string,
): { accountId: string; publicKey: string; privateKeyEd25519: string } {
  if (!verifyUserPassword(user.id, ownerPassword)) {
    throw new Error("Incorrect account password. Private key export denied.");
  }

  const db = getDb();
  const row = db
    .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
    .get(walletId, user.id) as Record<string, unknown> | undefined;
  if (!row) throw new Error("Wallet not found.");
  const wallet = mapWallet(row);
  if (wallet.custodyType !== "custodial" || !wallet.encryptedPrivateKey) {
    throw new Error(
      "This is a connected non-custodial wallet — Automa does not hold its private key.",
    );
  }
  const decrypted = decryptSecret(wallet.encryptedPrivateKey);

  logAudit(
    db,
    user.id,
    "wallet.key_exported",
    user.email,
    wallet.id,
    `Owner exported decrypted Ed25519 private key for ${wallet.accountId}.`,
    { accountId: wallet.accountId },
  );

  return {
    accountId: wallet.accountId,
    publicKey: wallet.publicKey,
    privateKeyEd25519: decrypted,
  };
}

// ---------- Agents & Policies ----------

export function registerAgent(
  user: UserPublic,
  input: {
    slug?: string;
    name: string;
    role: string;
    walletId: string;
    maxPerPayment: string;
    budgetPeriod: BudgetPeriod;
    budgetLimit: string;
    approvedRecipients: string[];
    requireHumanApprovalForNewRecipients: boolean;
    humanApprovalThreshold?: string | null;
    rateLimitPerMin?: number;
  },
): { snapshot: DashboardSnapshot; apiKeyOnce: string; agentSlug: string } {
  const maxYocto = parseNear(input.maxPerPayment);
  const budgetYocto = parseNear(input.budgetLimit);
  const thresholdYocto = input.humanApprovalThreshold?.trim()
    ? parseNear(input.humanApprovalThreshold)
    : null;

  if (maxYocto === null || maxYocto <= ZERO) {
    throw new Error("maxPerPayment must be a positive decimal NEAR amount.");
  }
  if (budgetYocto === null || budgetYocto < maxYocto) {
    throw new Error("budgetLimit must be >= maxPerPayment.");
  }
  if (
    input.humanApprovalThreshold?.trim() &&
    (thresholdYocto === null || thresholdYocto <= ZERO)
  ) {
    throw new Error("humanApprovalThreshold must be a positive decimal NEAR amount.");
  }

  const slug = (input.slug || input.name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);

  if (slug.length < 2) {
    throw new Error("Agent name/ID must contain at least 2 alphanumeric characters.");
  }

  const recipients = Array.from(
    new Set(
      input.approvedRecipients
        .map((r) => r.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  for (const r of recipients) {
    if (!isValidNearAccountId(r)) {
      throw new Error(`Invalid NEAR account ID in allowlist: "${r}".`);
    }
  }

  let apiKeyOnce = "";

  runTransaction((db) => {
    const wRow = db
      .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
      .get(input.walletId, user.id) as Record<string, unknown> | undefined;
    if (!wRow) throw new Error("Selected wallet not found.");
    const wallet = mapWallet(wRow);

    const existing = db
      .prepare("SELECT id FROM agents WHERE user_id = ? AND slug = ?")
      .get(user.id, slug) as { id: string } | undefined;
    if (existing) throw new Error(`Agent "${slug}" already exists in your workspace.`);

    const key = generateAgentApiKey(wallet.network);
    apiKeyOnce = key.rawKey;
    const agentId = makeId("agt");
    const policyId = makeId("pol");
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO agents (
        id, user_id, slug, name, role, status, wallet_id, api_key_prefix,
        api_key_hash, rate_limit_per_min, created_at, updated_at, last_activity_at
      ) VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?, NULL)`,
    ).run(
      agentId,
      user.id,
      slug,
      input.name.trim(),
      input.role.trim() || "Autonomous agent",
      wallet.id,
      key.prefix,
      key.hash,
      Math.max(1, Math.min(300, Number(input.rateLimitPerMin ?? 30))),
      now,
      now,
    );

    db.prepare(
      `INSERT INTO policies (
        id, user_id, agent_id, enabled, asset, max_per_payment_yocto, min_per_payment_yocto,
        budget_period, budget_limit_yocto, approved_recipients_json,
        require_human_approval_for_new_recipients, human_approval_threshold_yocto,
        expires_at, updated_at
      ) VALUES (?, ?, ?, 1, 'NEAR', ?, '0', ?, ?, ?, ?, ?, NULL, ?)`,
    ).run(
      policyId,
      user.id,
      agentId,
      maxYocto.toString(),
      input.budgetPeriod,
      budgetYocto.toString(),
      JSON.stringify(recipients),
      input.requireHumanApprovalForNewRecipients ? 1 : 0,
      thresholdYocto ? thresholdYocto.toString() : null,
      now,
    );

    logAudit(
      db,
      user.id,
      "agent.registered",
      user.email,
      agentId,
      `Registered agent "${slug}" linked to ${wallet.accountId} (${wallet.network}). Key prefix: ${key.prefix}…`,
      { walletAccount: wallet.accountId, network: wallet.network },
    );
  });

  return {
    snapshot: getDashboardSnapshot(user),
    apiKeyOnce,
    agentSlug: slug,
  };
}

export async function updateAgentAction(
  user: UserPublic,
  agentId: string,
  action: "pause" | "resume" | "revoke" | "rotate_key",
): Promise<{ snapshot: DashboardSnapshot; apiKeyOnce?: string }> {
  let apiKeyOnce: string | undefined;
  let agentSlug = "";

  runTransaction((db) => {
    const row = db
      .prepare("SELECT * FROM agents WHERE id = ? AND user_id = ?")
      .get(agentId, user.id) as Record<string, unknown> | undefined;
    if (!row) throw new Error("Agent not found.");
    const agent = mapAgent(row);
    agentSlug = agent.slug;

    const wRow = db
      .prepare("SELECT network FROM wallets WHERE id = ?")
      .get(agent.walletId) as { network: NearNetwork } | undefined;
    const network: NearNetwork = wRow?.network ?? "testnet";
    const now = new Date().toISOString();

    if (action === "pause") {
      if (agent.status === "revoked") throw new Error("Revoked agents cannot be paused.");
      db.prepare("UPDATE agents SET status = 'paused', updated_at = ? WHERE id = ?").run(
        now,
        agent.id,
      );
      logAudit(db, user.id, "agent.paused", user.email, agent.id, `Paused agent "${agent.slug}".`);
    } else if (action === "resume") {
      if (agent.status === "revoked") throw new Error("Revoked agents cannot be resumed.");
      db.prepare("UPDATE agents SET status = 'active', updated_at = ? WHERE id = ?").run(
        now,
        agent.id,
      );
      logAudit(db, user.id, "agent.resumed", user.email, agent.id, `Resumed agent "${agent.slug}".`);
    } else if (action === "revoke") {
      const deadKey = generateAgentApiKey(network);
      db.prepare(
        "UPDATE agents SET status = 'revoked', api_key_hash = ?, updated_at = ? WHERE id = ?",
      ).run(deadKey.hash, now, agent.id);
      logAudit(
        db,
        user.id,
        "agent.revoked",
        user.email,
        agent.id,
        `Permanently revoked agent "${agent.slug}" and invalidated its API key.`,
      );
    } else if (action === "rotate_key") {
      if (agent.status === "revoked") throw new Error("Cannot rotate key for a revoked agent.");
      const next = generateAgentApiKey(network);
      apiKeyOnce = next.rawKey;
      db.prepare(
        "UPDATE agents SET api_key_prefix = ?, api_key_hash = ?, updated_at = ? WHERE id = ?",
      ).run(next.prefix, next.hash, now, agent.id);
      logAudit(
        db,
        user.id,
        "agent.key_rotated",
        user.email,
        agent.id,
        `Rotated API credential for "${agent.slug}" (new prefix ${next.prefix}…).`,
      );
    }
  });

  if (action !== "rotate_key") {
    void dispatchWebhooks(user.id, "agent.status_changed", {
      agent_id: agentSlug,
      action,
    });
  }

  return { snapshot: getDashboardSnapshot(user), apiKeyOnce };
}

export function updatePolicy(
  user: UserPublic,
  agentId: string,
  input: {
    enabled: boolean;
    maxPerPayment: string;
    minPerPayment?: string;
    budgetPeriod: BudgetPeriod;
    budgetLimit: string;
    approvedRecipients: string[];
    requireHumanApprovalForNewRecipients: boolean;
    humanApprovalThreshold: string | null;
    expiresAt: string | null;
  },
): DashboardSnapshot {
  const maxYocto = parseNear(input.maxPerPayment);
  const minYocto = input.minPerPayment ? parseNear(input.minPerPayment) : ZERO;
  const budgetYocto = parseNear(input.budgetLimit);
  const thresholdYocto = input.humanApprovalThreshold?.trim()
    ? parseNear(input.humanApprovalThreshold)
    : null;

  if (maxYocto === null || maxYocto <= ZERO) {
    throw new Error("maxPerPayment must be a positive decimal NEAR amount.");
  }
  if (minYocto === null || minYocto < ZERO || minYocto > maxYocto) {
    throw new Error("minPerPayment must be between 0 and maxPerPayment.");
  }
  if (budgetYocto === null || budgetYocto < maxYocto) {
    throw new Error("budgetLimit must be >= maxPerPayment.");
  }
  if (
    input.humanApprovalThreshold?.trim() &&
    (thresholdYocto === null || thresholdYocto <= ZERO)
  ) {
    throw new Error("humanApprovalThreshold must be a positive decimal NEAR amount.");
  }
  if (input.expiresAt && Number.isNaN(Date.parse(input.expiresAt))) {
    throw new Error("expiresAt must be a valid ISO timestamp.");
  }

  const recipients = Array.from(
    new Set(
      input.approvedRecipients
        .map((r) => r.trim().toLowerCase())
        .filter(Boolean),
    ),
  );
  for (const r of recipients) {
    if (!isValidNearAccountId(r)) {
      throw new Error(`Invalid NEAR account ID in allowlist: "${r}".`);
    }
  }

  runTransaction((db) => {
    const existing = db
      .prepare("SELECT id FROM policies WHERE agent_id = ? AND user_id = ?")
      .get(agentId, user.id) as { id: string } | undefined;
    if (!existing) throw new Error("Policy not found.");

    const now = new Date().toISOString();
    db.prepare(
      `UPDATE policies
       SET enabled = ?, max_per_payment_yocto = ?, min_per_payment_yocto = ?,
           budget_period = ?, budget_limit_yocto = ?, approved_recipients_json = ?,
           require_human_approval_for_new_recipients = ?, human_approval_threshold_yocto = ?,
           expires_at = ?, updated_at = ?
       WHERE agent_id = ? AND user_id = ?`,
    ).run(
      input.enabled ? 1 : 0,
      maxYocto.toString(),
      minYocto.toString(),
      input.budgetPeriod,
      budgetYocto.toString(),
      JSON.stringify(recipients),
      input.requireHumanApprovalForNewRecipients ? 1 : 0,
      thresholdYocto ? thresholdYocto.toString() : null,
      input.expiresAt || null,
      now,
      agentId,
      user.id,
    );

    logAudit(
      db,
      user.id,
      "policy.updated",
      user.email,
      agentId,
      `Updated policy: max ${formatNear(maxYocto, 4)} / ${input.budgetPeriod} budget ${formatNear(budgetYocto, 4)} NEAR, ${recipients.length} recipient(s).`,
      { enabled: input.enabled },
    );
  });

  return getDashboardSnapshot(user);
}

// ---------- Services & Webhooks ----------

export function addService(
  user: UserPublic,
  input: {
    name: string;
    recipientId: string;
    category: string;
    unitPrice: string;
  },
): DashboardSnapshot {
  const recipientId = input.recipientId.trim().toLowerCase();
  if (!isValidNearAccountId(recipientId)) {
    throw new Error("Recipient ID must be a valid NEAR account ID.");
  }
  const priceYocto = parseNear(input.unitPrice);
  if (priceYocto === null || priceYocto <= ZERO) {
    throw new Error("Unit price must be a positive decimal NEAR amount.");
  }

  runTransaction((db) => {
    const id = makeId("svc");
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO services (
        id, user_id, name, recipient_id, category, asset, unit_price_yocto,
        status, last_used_at, created_at
      ) VALUES (?, ?, ?, ?, ?, 'NEAR', ?, 'verified', NULL, ?)`,
    ).run(
      id,
      user.id,
      input.name.trim(),
      recipientId,
      input.category.trim() || "Digital Service",
      priceYocto.toString(),
      now,
    );

    logAudit(
      db,
      user.id,
      "service.added",
      user.email,
      id,
      `Added verified service "${input.name.trim()}" (${recipientId}).`,
    );
  });

  return getDashboardSnapshot(user);
}

export function toggleServiceStatus(
  user: UserPublic,
  serviceId: string,
  status: "verified" | "disabled",
): DashboardSnapshot {
  runTransaction((db) => {
    const row = db
      .prepare("SELECT name FROM services WHERE id = ? AND user_id = ?")
      .get(serviceId, user.id) as { name: string } | undefined;
    if (!row) throw new Error("Service not found.");
    db.prepare("UPDATE services SET status = ? WHERE id = ? AND user_id = ?").run(
      status,
      serviceId,
      user.id,
    );
    logAudit(
      db,
      user.id,
      "service.updated",
      user.email,
      serviceId,
      `Marked service "${row.name}" as ${status}.`,
    );
  });
  return getDashboardSnapshot(user);
}

export async function createWebhook(
  user: UserPublic,
  input: { url: string; events: WebhookEventName[] },
): Promise<{ snapshot: DashboardSnapshot; signingSecretOnce: string }> {
  const safeUrl = await validateWebhookUrl(input.url);
  if (!input.events || input.events.length === 0) {
    throw new Error("Select at least one webhook event.");
  }
  const secret = generateWebhookSecret();
  const encrypted = encryptSecret(secret);
  const id = makeId("whk");
  const now = new Date().toISOString();

  runTransaction((db) => {
    db.prepare(
      `INSERT INTO webhooks (id, user_id, url, encrypted_secret, events_json, enabled, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
    ).run(id, user.id, safeUrl, encrypted, JSON.stringify(input.events), now);
    logAudit(
      db,
      user.id,
      "webhook.created",
      user.email,
      id,
      `Registered HMAC-signed webhook ${safeUrl}.`,
    );
  });

  return { snapshot: getDashboardSnapshot(user), signingSecretOnce: secret };
}

export function deleteWebhook(user: UserPublic, webhookId: string): DashboardSnapshot {
  runTransaction((db) => {
    db.prepare("DELETE FROM webhooks WHERE id = ? AND user_id = ?").run(
      webhookId,
      user.id,
    );
    logAudit(
      db,
      user.id,
      "webhook.deleted",
      user.email,
      webhookId,
      `Deleted webhook ${webhookId}.`,
    );
  });
  return getDashboardSnapshot(user);
}

// ---------- Real Agent Payment Submission & Settlement ----------

export interface ResolvedAgentAuth {
  agent: AgentRecord;
  wallet: WalletRecord;
  policy: PolicyRecord | undefined;
}

export function resolveAgentByApiKey(rawKey: string | null): ResolvedAgentAuth | null {
  if (!rawKey || !rawKey.trim()) return null;
  const keyHash = hashApiKey(rawKey);
  const db = getDb();
  const aRow = db
    .prepare("SELECT * FROM agents WHERE api_key_hash = ?")
    .get(keyHash) as Record<string, unknown> | undefined;
  if (!aRow) return null;
  const agent = mapAgent(aRow);
  if (!verifyApiKey(rawKey, agent.apiKeyHash)) return null;

  const wRow = db
    .prepare("SELECT * FROM wallets WHERE id = ?")
    .get(agent.walletId) as Record<string, unknown> | undefined;
  if (!wRow) return null;
  const pRow = db
    .prepare("SELECT * FROM policies WHERE agent_id = ?")
    .get(agent.id) as Record<string, unknown> | undefined;

  return {
    agent,
    wallet: mapWallet(wRow),
    policy: pRow ? mapPolicy(pRow) : undefined,
  };
}

/**
 * Real payment submission endpoint logic.
 * NO bypass flags: strictly requires a valid SHA-256 matched `x-agent-key`.
 */
export async function submitRealPaymentRequest(
  input: SubmitPaymentInput,
  rawApiKey: string | null,
): Promise<SubmitPaymentResponse> {
  const auth = resolveAgentByApiKey(rawApiKey);
  if (!auth) {
    // Reject immediately without leaking workspace existence
    const now = new Date().toISOString();
    return {
      request_id: makeId("req"),
      idempotency_key: input.idempotency_key || "",
      deduplicated: false,
      status: "rejected",
      decision: "rejected",
      error_code: "UNAUTHORIZED_AGENT",
      reason: "Invalid or missing x-agent-key header.",
      approval_required: false,
      tx_hash: null,
      explorer_url: null,
      amount: input.amount,
      asset: "NEAR",
      network: input.network === "mainnet" ? "mainnet" : "testnet",
      recipient: input.recipient,
      estimated_fee: formatNear(ESTIMATED_TRANSFER_FEE_YOCTO, 6),
      policy_checks: [
        {
          step: 2,
          name: "Authenticated & well-formed",
          status: "fail",
          code: "UNAUTHORIZED_AGENT",
          detail: "Invalid or missing x-agent-key credential.",
        },
      ],
      created_at: now,
      updated_at: now,
    };
  }

  // Refresh live on-chain balance before running policy checks!
  try {
    const live = await fetchOnChainAccountState(
      auth.wallet.accountId,
      auth.wallet.network,
    );
    const db = getDb();
    const syncNow = new Date().toISOString();
    db.prepare(
      `UPDATE wallets
       SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
           last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      live.amountYocto,
      live.storageReserveYocto,
      syncNow,
      live.exists ? 1 : 0,
      syncNow,
      auth.wallet.id,
    );
    auth.wallet.lastSyncedBalanceYocto = live.amountYocto;
    auth.wallet.lastSyncedStorageYocto = live.storageReserveYocto;
    auth.wallet.accountExistsOnChain = live.exists;
    auth.wallet.lastSyncedAt = syncNow;
  } catch (err) {
    // Fail closed if RPC cannot confirm balance!
    const msg = err instanceof Error ? err.message : "RPC unavailable";
    const now = new Date().toISOString();
    return {
      request_id: makeId("req"),
      idempotency_key: input.idempotency_key || "",
      deduplicated: false,
      status: "rejected",
      decision: "rejected",
      error_code: "SERVICE_UNAVAILABLE",
      reason: `Unable to verify live NEAR balance (fail closed): ${msg}`,
      approval_required: false,
      tx_hash: null,
      explorer_url: null,
      amount: input.amount,
      asset: "NEAR",
      network: auth.wallet.network,
      recipient: input.recipient,
      estimated_fee: formatNear(ESTIMATED_TRANSFER_FEE_YOCTO, 6),
      policy_checks: [
        {
          step: 8,
          name: "On-chain balance & storage",
          status: "fail",
          code: "SERVICE_UNAVAILABLE",
          detail: msg,
        },
      ],
      created_at: now,
      updated_at: now,
    };
  }

  // Atomic ACID evaluation + reservation inside BEGIN IMMEDIATE
  const idemKey = (input.idempotency_key || "").trim();
  const txResult = runTransaction((db) => {
    if (idemKey) {
      const dupRow = db
        .prepare(
          "SELECT * FROM payment_requests WHERE user_id = ? AND idempotency_key = ?",
        )
        .get(auth.agent.userId, idemKey) as Record<string, unknown> | undefined;
      if (dupRow) {
        const existing = mapRequest(dupRow);
        logAudit(
          db,
          auth.agent.userId,
          "request.deduplicated",
          auth.agent.slug,
          existing.requestId,
          `Deduplicated retry for idempotency_key "${idemKey}".`,
        );
        return { record: existing, deduplicated: true, shouldBroadcast: false };
      }
    }

    // Re-read fresh agent, policy, wallet inside write lock
    const freshAgent = mapAgent(
      db.prepare("SELECT * FROM agents WHERE id = ?").get(auth.agent.id) as Record<string, unknown>,
    );
    const freshPolicyRow = db
      .prepare("SELECT * FROM policies WHERE agent_id = ?")
      .get(auth.agent.id) as Record<string, unknown> | undefined;
    const freshPolicy = freshPolicyRow ? mapPolicy(freshPolicyRow) : undefined;
    const freshWallet = mapWallet(
      db.prepare("SELECT * FROM wallets WHERE id = ?").get(auth.wallet.id) as Record<string, unknown>,
    );
    const priorRequests = loadAccountableRequests(db, freshAgent.userId);
    const now = new Date();
    const nowIso = now.toISOString();

    const outcome = evaluatePaymentPolicy({
      agent: freshAgent,
      policy: freshPolicy,
      wallet: freshWallet,
      network: input.network || freshWallet.network,
      asset: input.asset || "NEAR",
      recipient: input.recipient,
      amountDecimal: input.amount,
      idempotencyKey: idemKey,
      purpose: input.purpose,
      expiresAtIso: input.expires_at ?? null,
      estimatedFeeYocto: ESTIMATED_TRANSFER_FEE_YOCTO,
      authenticated: true,
      isDuplicate: false,
      priorRequests,
      now,
    });

    const requestId = makeId("req");
    const expiresAt =
      input.expires_at?.trim() || new Date(now.getTime() + 4 * 3_600_000).toISOString();

    const record: PaymentRequestRecord = {
      requestId,
      userId: freshAgent.userId,
      idempotencyKey: idemKey || makeId("idem"),
      agentId: freshAgent.id,
      agentSlug: freshAgent.slug,
      walletId: freshWallet.id,
      network: freshWallet.network,
      asset: "NEAR",
      recipient: input.recipient.trim().toLowerCase(),
      amountYocto: outcome.amountYocto,
      amountNear: formatNear(outcome.amountYocto, 6),
      estimatedFeeYocto: ESTIMATED_TRANSFER_FEE_YOCTO,
      estimatedFeeNear: formatNear(ESTIMATED_TRANSFER_FEE_YOCTO, 6),
      purpose: input.purpose.trim(),
      serviceReference: input.service_reference ?? null,
      status:
        outcome.decision === "rejected"
          ? "rejected"
          : outcome.decision === "approval_required"
            ? "awaiting_approval"
            : "authorized",
      decision: outcome.decision,
      errorCode: outcome.errorCode,
      reason: outcome.reason,
      policyChecks: outcome.checks,
      txHash: null,
      explorerUrl: null,
      approvalNote: null,
      createdAt: nowIso,
      expiresAt,
      updatedAt: nowIso,
      settledAt: null,
    };

    db.prepare(
      `INSERT INTO payment_requests (
        request_id, user_id, idempotency_key, agent_id, agent_slug, wallet_id,
        network, asset, recipient, amount_yocto, amount_near,
        estimated_fee_yocto, estimated_fee_near, purpose, service_reference,
        status, decision, error_code, reason, policy_checks_json,
        tx_hash, explorer_url, approval_note, created_at, expires_at, updated_at, settled_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, ?, ?, NULL)`,
    ).run(
      record.requestId,
      record.userId,
      record.idempotencyKey,
      record.agentId,
      record.agentSlug,
      record.walletId,
      record.network,
      record.asset,
      record.recipient,
      record.amountYocto,
      record.amountNear,
      record.estimatedFeeYocto,
      record.estimatedFeeNear,
      record.purpose,
      record.serviceReference,
      record.status,
      record.decision,
      record.errorCode,
      record.reason,
      JSON.stringify(record.policyChecks),
      record.createdAt,
      record.expiresAt,
      record.updatedAt,
    );

    db.prepare("UPDATE agents SET last_activity_at = ? WHERE id = ?").run(
      nowIso,
      freshAgent.id,
    );

    logAudit(
      db,
      record.userId,
      record.status === "rejected"
        ? "policy.evaluated"
        : record.status === "awaiting_approval"
          ? "approval.required"
          : "request.created",
      freshAgent.slug,
      record.requestId,
      record.status === "rejected"
        ? `Rejected ${record.requestId} (${record.errorCode}): ${record.reason}`
        : record.status === "awaiting_approval"
          ? `Held ${record.requestId} (${record.amountNear} NEAR → ${record.recipient}) for owner approval.`
          : `Authorized ${record.requestId} (${record.amountNear} NEAR → ${record.recipient}) for on-chain broadcast.`,
      { errorCode: record.errorCode, network: record.network },
    );

    return {
      record,
      deduplicated: false,
      shouldBroadcast: record.status === "authorized",
    };
  });

  if (txResult.deduplicated) {
    return toPaymentResponse(txResult.record, true);
  }

  if (txResult.record.status === "rejected") {
    void dispatchWebhooks(txResult.record.userId, "payment.rejected", {
      request_id: txResult.record.requestId,
      error_code: txResult.record.errorCode,
      reason: txResult.record.reason,
    });
    return toPaymentResponse(txResult.record, false);
  }

  if (txResult.record.status === "awaiting_approval") {
    void dispatchWebhooks(txResult.record.userId, "payment.awaiting_approval", {
      request_id: txResult.record.requestId,
      amount: txResult.record.amountNear,
      recipient: txResult.record.recipient,
    });
    return toPaymentResponse(txResult.record, false);
  }

  const finalRecord = await executeOnChainBroadcast(txResult.record, auth.wallet);
  return toPaymentResponse(finalRecord, false);
}

async function executeOnChainBroadcast(
  record: PaymentRequestRecord,
  wallet: WalletRecord,
): Promise<PaymentRequestRecord> {
  const db = getDb();
  const submittedAt = new Date().toISOString();
  db.prepare(
    "UPDATE payment_requests SET status = 'submitted', updated_at = ? WHERE request_id = ?",
  ).run(submittedAt, record.requestId);

  try {
    if (wallet.custodyType !== "custodial" || !wallet.encryptedPrivateKey) {
      throw new Error(
        "Connected external wallet has no custodial signing key stored on Automa. Import a FullAccess Ed25519 key to enable automated agent signing.",
      );
    }
    const privateKeyEd25519 = decryptSecret(wallet.encryptedPrivateKey);
    const outcome = await broadcastNearTransfer({
      accountId: wallet.accountId,
      privateKeyEd25519,
      network: wallet.network,
      receiverId: record.recipient,
      amountYocto: record.amountYocto,
    });

    const nowIso = new Date().toISOString();
    const newStatus = outcome.state;
    const errCode =
      outcome.state === "pending_confirmation"
        ? "NETWORK_PENDING"
        : outcome.state === "failed"
          ? "TRANSACTION_FAILED"
          : null;
    const reason =
      outcome.state === "confirmed"
        ? `Finalized on NEAR ${wallet.network}.`
        : outcome.state === "pending_confirmation"
          ? "Broadcast to NEAR network; awaiting final confirmation."
          : outcome.errorMessage || "Transaction failed on-chain.";

    db.prepare(
      `UPDATE payment_requests
       SET status = ?, error_code = ?, reason = ?, tx_hash = ?, explorer_url = ?,
           updated_at = ?, settled_at = ?
       WHERE request_id = ?`,
    ).run(
      newStatus,
      errCode,
      reason,
      outcome.txHash || null,
      outcome.explorerUrl || null,
      nowIso,
      outcome.state === "confirmed" ? nowIso : null,
      record.requestId,
    );

    if (outcome.state === "confirmed") {
      db.prepare(
        "UPDATE services SET last_used_at = ? WHERE user_id = ? AND recipient_id = ?",
      ).run(nowIso, record.userId, record.recipient);
    }

    // Refresh real post-tx balance on-chain
    try {
      const post = await fetchOnChainAccountState(wallet.accountId, wallet.network);
      db.prepare(
        `UPDATE wallets
         SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
             last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
         WHERE id = ?`,
      ).run(
        post.amountYocto,
        post.storageReserveYocto,
        nowIso,
        post.exists ? 1 : 0,
        nowIso,
        wallet.id,
      );
    } catch {
      // Non-fatal: balance can be synced later
    }

    logAudit(
      db,
      record.userId,
      outcome.state === "confirmed"
        ? "tx.confirmed"
        : outcome.state === "pending_confirmation"
          ? "tx.pending"
          : "tx.failed",
      "near-rpc",
      record.requestId,
      `${outcome.state.toUpperCase()} ${record.amountNear} NEAR → ${record.recipient} (${outcome.txHash}).`,
      { txHash: outcome.txHash, network: wallet.network },
    );

    const updated = mapRequest(
      db
        .prepare("SELECT * FROM payment_requests WHERE request_id = ?")
        .get(record.requestId) as Record<string, unknown>,
    );

    void dispatchWebhooks(
      record.userId,
      outcome.state === "confirmed" ? "payment.confirmed" : "payment.failed",
      {
        request_id: updated.requestId,
        tx_hash: updated.txHash,
        explorer_url: updated.explorerUrl,
        amount: updated.amountNear,
        recipient: updated.recipient,
      },
    );

    return updated;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE payment_requests
       SET status = 'failed', error_code = 'TRANSACTION_FAILED', reason = ?, updated_at = ?
       WHERE request_id = ?`,
    ).run(msg.slice(0, 400), nowIso, record.requestId);
    logAudit(
      db,
      record.userId,
      "tx.failed",
      "near-rpc",
      record.requestId,
      `On-chain broadcast failed for ${record.requestId}: ${msg.slice(0, 200)}`,
    );
    void dispatchWebhooks(record.userId, "payment.failed", {
      request_id: record.requestId,
      reason: msg,
    });
    return mapRequest(
      db
        .prepare("SELECT * FROM payment_requests WHERE request_id = ?")
        .get(record.requestId) as Record<string, unknown>,
    );
  }
}

export async function decideApproval(
  user: UserPublic,
  requestId: string,
  action: "approve" | "reject",
  note?: string,
): Promise<DashboardSnapshot> {
  if (action === "approve") {
    const db = getDb();
    const previewRow = db
      .prepare(
        "SELECT wallet_id, status, expires_at, amount_yocto, estimated_fee_yocto FROM payment_requests WHERE request_id = ? AND user_id = ?",
      )
      .get(requestId, user.id) as
      | {
          wallet_id: string;
          status: string;
          expires_at: string;
          amount_yocto: string;
          estimated_fee_yocto: string;
        }
      | undefined;
    if (!previewRow) throw new Error("Payment request not found.");
    if (previewRow.status !== "awaiting_approval") {
      throw new Error(`Request is "${previewRow.status}", not awaiting_approval.`);
    }
    if (Date.parse(previewRow.expires_at) <= Date.now()) {
      throw new Error("Payment request has expired and cannot be approved.");
    }
    const wRow = db
      .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
      .get(previewRow.wallet_id, user.id) as Record<string, unknown> | undefined;
    if (!wRow) throw new Error("Associated wallet not found.");
    const w = mapWallet(wRow);
    const live = await fetchOnChainAccountState(w.accountId, w.network);
    db.prepare(
      `UPDATE wallets
       SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
           last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      live.amountYocto,
      live.storageReserveYocto,
      new Date().toISOString(),
      live.exists ? 1 : 0,
      new Date().toISOString(),
      w.id,
    );
    if (!live.exists) {
      throw new Error(`Wallet "${w.accountId}" does not exist on NEAR ${w.network}.`);
    }
  }

  const prep = runTransaction((db) => {
    const row = db
      .prepare(
        "SELECT * FROM payment_requests WHERE request_id = ? AND user_id = ?",
      )
      .get(requestId, user.id) as Record<string, unknown> | undefined;
    if (!row) throw new Error("Payment request not found.");
    const record = mapRequest(row);
    if (record.status !== "awaiting_approval") {
      throw new Error(`Request is "${record.status}", not awaiting_approval.`);
    }

    const nowIso = new Date().toISOString();
    if (action === "reject") {
      const reason = note?.trim()
        ? `Rejected by owner: ${note.trim()}`
        : "Rejected by owner during manual review.";
      db.prepare(
        `UPDATE payment_requests
         SET status = 'rejected', decision = 'rejected', error_code = 'POLICY_LIMIT_EXCEEDED',
             reason = ?, approval_note = ?, updated_at = ?
         WHERE request_id = ?`,
      ).run(reason, note?.trim() || null, nowIso, requestId);

      logAudit(
        db,
        user.id,
        "approval.rejected",
        user.email,
        requestId,
        `Owner rejected ${requestId} and released reservation.`,
      );
      return { record, wallet: null as WalletRecord | null };
    }

    if (Date.parse(record.expiresAt) <= Date.now()) {
      throw new Error("Payment request has expired and cannot be approved.");
    }

    const walletRow = db
      .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
      .get(record.walletId, user.id) as Record<string, unknown> | undefined;
    if (!walletRow) throw new Error("Associated wallet not found.");
    const wallet = mapWallet(walletRow);

    const otherActive = loadAccountableRequests(db, user.id).filter(
      (r) => r.requestId !== record.requestId,
    );
    const otherReserved = computeWalletReservations(wallet.id, otherActive);
    const total = BigInt(wallet.lastSyncedBalanceYocto);
    const storage = BigInt(wallet.lastSyncedStorageYocto);
    const spendable = total > storage + otherReserved ? total - storage - otherReserved : ZERO;
    const needed = BigInt(record.amountYocto) + BigInt(record.estimatedFeeYocto);
    if (needed > spendable) {
      throw new Error(
        `Insufficient live spendable balance to approve: need ${formatNear(needed, 5)} NEAR, have ${formatNear(spendable, 5)} NEAR.`,
      );
    }

    const updatedChecks = record.policyChecks.map((c) =>
      c.status === "review"
        ? { ...c, status: "pass" as const, detail: "Approved manually by owner." }
        : c,
    );

    db.prepare(
      `UPDATE payment_requests
       SET status = 'authorized', decision = 'allowed', approval_note = ?,
           policy_checks_json = ?, updated_at = ?
       WHERE request_id = ?`,
    ).run(note?.trim() || null, JSON.stringify(updatedChecks), nowIso, requestId);

    logAudit(
      db,
      user.id,
      "approval.granted",
      user.email,
      requestId,
      `Owner approved ${requestId} (${record.amountNear} NEAR → ${record.recipient}) for broadcast.`,
    );

    return { record: { ...record, policyChecks: updatedChecks }, wallet };
  });

  if (prep.wallet) {
    await executeOnChainBroadcast(prep.record, prep.wallet);
  }
  return getDashboardSnapshot(user);
}

export async function reconcileRequest(
  user: UserPublic,
  requestId: string,
): Promise<DashboardSnapshot> {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM payment_requests WHERE request_id = ? AND user_id = ?")
    .get(requestId, user.id) as Record<string, unknown> | undefined;
  if (!row) throw new Error("Payment request not found.");
  const record = mapRequest(row);
  if (!record.txHash) {
    throw new Error("This payment has no on-chain transaction hash yet.");
  }

  const wRow = db
    .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
    .get(record.walletId, user.id) as Record<string, unknown> | undefined;
  if (!wRow) throw new Error("Wallet not found.");
  const wallet = mapWallet(wRow);

  const verify = await verifyNearTransaction(
    record.txHash,
    wallet.accountId,
    wallet.network,
  );
  const nowIso = new Date().toISOString();

  db.prepare(
    `UPDATE payment_requests
     SET status = ?, error_code = ?, reason = ?, updated_at = ?, settled_at = ?
     WHERE request_id = ?`,
  ).run(
    verify.state,
    verify.state === "pending_confirmation"
      ? "NETWORK_PENDING"
      : verify.state === "failed"
        ? "TRANSACTION_FAILED"
        : null,
    verify.state === "confirmed"
      ? `Verified finalized on NEAR ${wallet.network}.`
      : verify.state === "pending_confirmation"
        ? "Still awaiting finality on NEAR RPC."
        : verify.errorMessage || "Transaction failed on-chain.",
    nowIso,
    verify.state === "confirmed" ? nowIso : null,
    requestId,
  );

  logAudit(
    db,
    user.id,
    verify.state === "confirmed" ? "tx.confirmed" : verify.state === "failed" ? "tx.failed" : "tx.pending",
    "near-rpc",
    requestId,
    `Reconciled ${record.txHash}: status is ${verify.state}.`,
  );

  return getDashboardSnapshot(user);
}

export function cancelRequest(user: UserPublic, requestId: string): DashboardSnapshot {
  runTransaction((db) => {
    const row = db
      .prepare("SELECT status FROM payment_requests WHERE request_id = ? AND user_id = ?")
      .get(requestId, user.id) as { status: string } | undefined;
    if (!row) throw new Error("Payment request not found.");
    if (row.status !== "awaiting_approval" && row.status !== "authorized") {
      throw new Error(`Cannot cancel request in status "${row.status}".`);
    }
    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE payment_requests
       SET status = 'cancelled', decision = 'rejected', reason = 'Cancelled by owner before broadcast.', updated_at = ?
       WHERE request_id = ?`,
    ).run(nowIso, requestId);

    logAudit(db, user.id, "request.cancelled", user.email, requestId, `Cancelled ${requestId}.`);
  });

  return getDashboardSnapshot(user);
}

/**
 * Executes an owner-confirmed real on-chain NEAR transfer requested through the
 * Automa AI Chat interface. Still enforces live RPC balance checks, storage
 * reserve, ACID reservation, custody-key checks, and full audit logging.
 */
export async function executeOwnerChatPayment(
  user: UserPublic,
  input: {
    walletId: string;
    recipient: string;
    amountNear: string;
    purpose: string;
    idempotencyKey?: string;
  },
): Promise<{ snapshot: DashboardSnapshot; request: PaymentRequestRecord }> {
  const recipient = input.recipient.trim().toLowerCase();
  if (!isValidNearAccountId(recipient)) {
    throw new Error(`Invalid NEAR recipient account ID: "${recipient}".`);
  }
  const amountYocto = parseNear(input.amountNear);
  if (amountYocto === null || amountYocto <= ZERO) {
    throw new Error("Amount must be a positive NEAR decimal.");
  }

  const db = getDb();
  const wRow = db
    .prepare("SELECT * FROM wallets WHERE id = ? AND user_id = ?")
    .get(input.walletId, user.id) as Record<string, unknown> | undefined;
  if (!wRow) throw new Error("Wallet not found.");
  const wallet = mapWallet(wRow);

  if (wallet.custodyType !== "custodial" || !wallet.encryptedPrivateKey) {
    throw new Error(
      `Wallet "${wallet.accountId}" is connected watch-only (no signing key stored). Import its FullAccess Ed25519 key or generate a managed testnet wallet to send directly from chat.`,
    );
  }

  // Refresh live on-chain balance before execution
  const live = await fetchOnChainAccountState(wallet.accountId, wallet.network);
  const syncNow = new Date().toISOString();
  db.prepare(
    `UPDATE wallets
     SET last_synced_balance_yocto = ?, last_synced_storage_yocto = ?,
         last_synced_at = ?, account_exists_on_chain = ?, updated_at = ?
     WHERE id = ?`,
  ).run(
    live.amountYocto,
    live.storageReserveYocto,
    syncNow,
    live.exists ? 1 : 0,
    syncNow,
    wallet.id,
  );
  if (!live.exists) {
    throw new Error(
      `Wallet "${wallet.accountId}" is not funded on NEAR ${wallet.network} yet. Fund it first, then try again.`,
    );
  }

  const idemKey = input.idempotencyKey?.trim().slice(0, 128) || makeId("chat");

  // Ensure a dedicated owner-chat agent record exists (never misattribute to an autonomous agent)
  const txResult = runTransaction((txDb) => {
    const dupRow = txDb
      .prepare(
        "SELECT * FROM payment_requests WHERE user_id = ? AND idempotency_key = ?",
      )
      .get(user.id, idemKey) as Record<string, unknown> | undefined;
    if (dupRow) {
      return { record: mapRequest(dupRow), deduplicated: true };
    }

    const existingAgent = txDb
      .prepare(
        "SELECT id, slug FROM agents WHERE user_id = ? AND wallet_id = ? AND (slug = 'owner-chat' OR slug LIKE 'owner-chat-%') LIMIT 1",
      )
      .get(user.id, wallet.id) as { id: string; slug: string } | undefined;

    let agentId = existingAgent?.id ?? "";
    let agentSlug = existingAgent?.slug ?? "owner-chat";

    if (!existingAgent) {
      agentId = makeId("agt");
      agentSlug = "owner-chat";
      const slugCheck = txDb
        .prepare("SELECT id FROM agents WHERE user_id = ? AND slug = ?")
        .get(user.id, agentSlug) as { id: string } | undefined;
      if (slugCheck) agentSlug = `owner-chat-${wallet.id.slice(-4)}`;
      const deadKey = generateAgentApiKey(wallet.network);
      txDb
        .prepare(
          `INSERT INTO agents (
            id, user_id, slug, name, role, status, wallet_id, api_key_prefix,
            api_key_hash, rate_limit_per_min, created_at, updated_at, last_activity_at
          ) VALUES (?, ?, ?, 'Owner Chat', 'Owner-confirmed transfers from AI Chat', 'active', ?, ?, ?, 30, ?, ?, ?)`,
        )
        .run(
          agentId,
          user.id,
          agentSlug,
          wallet.id,
          deadKey.prefix,
          deadKey.hash,
          syncNow,
          syncNow,
          syncNow,
        );
    }

    const priorRequests = loadAccountableRequests(txDb, user.id);
    const reserved = computeWalletReservations(wallet.id, priorRequests);
    const total = BigInt(live.amountYocto);
    const storage = BigInt(live.storageReserveYocto);
    const spendable = total > storage + reserved ? total - storage - reserved : ZERO;
    const needed = amountYocto + BigInt(ESTIMATED_TRANSFER_FEE_YOCTO);
    if (needed > spendable) {
      throw new Error(
        `Insufficient spendable balance: need ${formatNear(needed, 5)} NEAR (incl. fee buffer), have ${formatNear(spendable, 5)} NEAR available.`,
      );
    }

    const reqId = makeId("req");
    const rec: PaymentRequestRecord = {
      requestId: reqId,
      userId: user.id,
      idempotencyKey: idemKey,
      agentId,
      agentSlug,
      walletId: wallet.id,
      network: wallet.network,
      asset: "NEAR",
      recipient,
      amountYocto: amountYocto.toString(),
      amountNear: formatNear(amountYocto, 6),
      estimatedFeeYocto: ESTIMATED_TRANSFER_FEE_YOCTO,
      estimatedFeeNear: formatNear(ESTIMATED_TRANSFER_FEE_YOCTO, 6),
      purpose: input.purpose.trim() || "Owner-confirmed AI chat transfer",
      serviceReference: "ai-chat",
      status: "authorized",
      decision: "allowed",
      errorCode: null,
      reason: "Confirmed explicitly by owner inside Automa AI Chat.",
      policyChecks: [
        { step: 1, name: "Owner session verified", status: "pass", detail: `Authenticated as ${user.email}.` },
        { step: 2, name: "Recipient & amount valid", status: "pass", detail: `${formatNear(amountYocto, 6)} NEAR → ${recipient}.` },
        { step: 3, name: "Live on-chain balance", status: "pass", detail: `${formatNear(spendable, 5)} NEAR spendable after storage & reservations.` },
        { step: 4, name: "Explicit owner confirmation", status: "pass", detail: "User confirmed transfer card in chat." },
      ],
      txHash: null,
      explorerUrl: null,
      approvalNote: "Confirmed via AI Chat",
      createdAt: syncNow,
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      updatedAt: syncNow,
      settledAt: null,
    };

    txDb
      .prepare(
        `INSERT INTO payment_requests (
          request_id, user_id, idempotency_key, agent_id, agent_slug, wallet_id,
          network, asset, recipient, amount_yocto, amount_near,
          estimated_fee_yocto, estimated_fee_near, purpose, service_reference,
          status, decision, error_code, reason, policy_checks_json,
          tx_hash, explorer_url, approval_note, created_at, expires_at, updated_at, settled_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?, NULL)`,
      )
      .run(
        rec.requestId,
        rec.userId,
        rec.idempotencyKey,
        rec.agentId,
        rec.agentSlug,
        rec.walletId,
        rec.network,
        rec.asset,
        rec.recipient,
        rec.amountYocto,
        rec.amountNear,
        rec.estimatedFeeYocto,
        rec.estimatedFeeNear,
        rec.purpose,
        rec.serviceReference,
        rec.status,
        rec.decision,
        rec.errorCode,
        rec.reason,
        JSON.stringify(rec.policyChecks),
        rec.approvalNote,
        rec.createdAt,
        rec.expiresAt,
        rec.updatedAt,
      );

    logAudit(
      txDb,
      user.id,
      "request.created",
      `chat:${user.email}`,
      rec.requestId,
      `AI Chat transfer confirmed: ${rec.amountNear} NEAR → ${rec.recipient} (${wallet.accountId}).`,
    );

    return { record: rec, deduplicated: false };
  });

  if (txResult.deduplicated) {
    return {
      snapshot: getDashboardSnapshot(user),
      request: txResult.record,
    };
  }

  const finalized = await executeOnChainBroadcast(txResult.record, {
    ...wallet,
    lastSyncedBalanceYocto: live.amountYocto,
    lastSyncedStorageYocto: live.storageReserveYocto,
    accountExistsOnChain: live.exists,
  });

  return {
    snapshot: getDashboardSnapshot(user),
    request: finalized,
  };
}
