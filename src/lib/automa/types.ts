export type NearNetwork = "testnet" | "mainnet";
export type AssetSymbol = "NEAR";

export type AgentStatus = "active" | "paused" | "revoked";
export type BudgetPeriod = "hourly" | "daily" | "weekly" | "monthly";
export type ServiceStatus = "verified" | "disabled";

/**
 * Payment lifecycle states (docs Section 08.1).
 * Only "confirmed" means finalized on-chain.
 */
export type PaymentStatus =
  | "created"
  | "validating"
  | "rejected"
  | "awaiting_approval"
  | "authorized"
  | "submitted"
  | "pending_confirmation"
  | "confirmed"
  | "failed"
  | "expired"
  | "cancelled";

export type AuthorizationDecision =
  | "allowed"
  | "rejected"
  | "approval_required"
  | "pending";

/**
 * Structured error codes (docs Section 16.4).
 */
export type AutomaErrorCode =
  | "INVALID_REQUEST"
  | "UNAUTHORIZED_AGENT"
  | "AGENT_PAUSED"
  | "UNSUPPORTED_NETWORK"
  | "UNSUPPORTED_ASSET"
  | "RECIPIENT_NOT_ALLOWED"
  | "POLICY_LIMIT_EXCEEDED"
  | "INSUFFICIENT_FUNDS"
  | "APPROVAL_REQUIRED"
  | "REQUEST_EXPIRED"
  | "DUPLICATE_REQUEST"
  | "NETWORK_PENDING"
  | "TRANSACTION_FAILED"
  | "SERVICE_UNAVAILABLE";

export const NEAR_DECIMALS = 24;
/** Conservative transfer fee buffer (0.0005 NEAR = 5e20 yoctoNEAR) */
export const ESTIMATED_TRANSFER_FEE_YOCTO = "500000000000000000000";
/** Approximate minimum account storage reserve (0.00182 NEAR) */
export const STORAGE_RESERVE_YOCTO = "1820000000000000000000";

export interface UserPublic {
  id: string;
  email: string;
  name: string;
  createdAt: string;
}

export type WalletCustodyType = "custodial" | "connected";

export interface WalletRecord {
  id: string;
  userId: string;
  name: string;
  accountId: string;
  network: NearNetwork;
  asset: AssetSymbol;
  custodyType: WalletCustodyType;
  publicKey: string;
  encryptedPrivateKey: string;
  keyVersion: number;
  lastSyncedBalanceYocto: string;
  lastSyncedStorageYocto: string;
  lastSyncedAt: string | null;
  accountExistsOnChain: boolean;
  createdAt: string;
  updatedAt: string;
}

export type WalletPublic = Omit<WalletRecord, "encryptedPrivateKey">;

export interface WalletView extends WalletPublic {
  reservedYocto: string;
  availableYocto: string;
  spent24hYocto: string;
  totalBalanceNear: string;
  reservedNear: string;
  availableNear: string;
  spent24hNear: string;
  storageReserveNear: string;
  explorerUrl: string;
  faucetUrl: string | null;
}

export interface AgentRecord {
  id: string;
  userId: string;
  slug: string;
  name: string;
  role: string;
  status: AgentStatus;
  walletId: string;
  apiKeyPrefix: string;
  apiKeyHash: string;
  rateLimitPerMin: number;
  createdAt: string;
  updatedAt: string;
  lastActivityAt: string | null;
}

export type AgentPublic = Omit<AgentRecord, "apiKeyHash">;

export interface AgentView extends AgentPublic {
  spentInPeriodYocto: string;
  reservedYocto: string;
  budgetRemainingYocto: string;
  spentInPeriodNear: string;
  reservedNear: string;
  budgetRemainingNear: string;
  budgetLimitNear: string;
  maxPerPaymentNear: string;
  requestCount: number;
  rejectedCount: number;
  pendingApprovalCount: number;
}

export interface PolicyRecord {
  id: string;
  userId: string;
  agentId: string;
  enabled: boolean;
  asset: AssetSymbol;
  maxPerPaymentYocto: string;
  minPerPaymentYocto: string;
  budgetPeriod: BudgetPeriod;
  budgetLimitYocto: string;
  approvedRecipients: string[];
  requireHumanApprovalForNewRecipients: boolean;
  humanApprovalThresholdYocto: string | null;
  expiresAt: string | null;
  updatedAt: string;
}

export interface PolicyView extends PolicyRecord {
  agentSlug: string;
  maxPerPaymentNear: string;
  minPerPaymentNear: string;
  budgetLimitNear: string;
  humanApprovalThresholdNear: string | null;
}

export interface ServiceRecord {
  id: string;
  userId: string;
  name: string;
  recipientId: string;
  category: string;
  asset: AssetSymbol;
  unitPriceYocto: string;
  status: ServiceStatus;
  lastUsedAt: string | null;
  createdAt: string;
}

export interface ServiceView extends ServiceRecord {
  unitPriceNear: string;
}

export type PolicyStepStatus = "pass" | "fail" | "review" | "skipped";

export interface PolicyCheckResult {
  step: number;
  name: string;
  status: PolicyStepStatus;
  code?: AutomaErrorCode;
  detail: string;
}

export interface PaymentRequestRecord {
  requestId: string;
  userId: string;
  idempotencyKey: string;
  agentId: string;
  agentSlug: string;
  walletId: string;
  network: NearNetwork;
  asset: AssetSymbol;
  recipient: string;
  amountYocto: string;
  amountNear: string;
  estimatedFeeYocto: string;
  estimatedFeeNear: string;
  purpose: string;
  serviceReference: string | null;
  status: PaymentStatus;
  decision: AuthorizationDecision;
  errorCode: AutomaErrorCode | null;
  reason: string;
  policyChecks: PolicyCheckResult[];
  txHash: string | null;
  explorerUrl: string | null;
  approvalNote: string | null;
  createdAt: string;
  expiresAt: string;
  updatedAt: string;
  settledAt: string | null;
}

export type AuditEventType =
  | "user.registered"
  | "user.login"
  | "user.logout"
  | "wallet.created"
  | "wallet.imported"
  | "wallet.synced"
  | "wallet.key_exported"
  | "wallet.deleted"
  | "request.created"
  | "request.deduplicated"
  | "policy.evaluated"
  | "approval.required"
  | "approval.granted"
  | "approval.rejected"
  | "request.cancelled"
  | "request.expired"
  | "tx.submitted"
  | "tx.pending"
  | "tx.confirmed"
  | "tx.failed"
  | "agent.registered"
  | "agent.paused"
  | "agent.resumed"
  | "agent.revoked"
  | "agent.key_rotated"
  | "policy.updated"
  | "service.added"
  | "service.updated"
  | "webhook.created"
  | "webhook.delivered"
  | "webhook.failed"
  | "webhook.toggled"
  | "webhook.deleted";

export interface AuditEventRecord {
  id: string;
  userId: string;
  timestamp: string;
  type: AuditEventType;
  actor: string;
  subjectId: string;
  summary: string;
  metadata: Record<string, string | number | boolean | null>;
}

export type WebhookEventName =
  | "payment.confirmed"
  | "payment.rejected"
  | "payment.awaiting_approval"
  | "payment.failed"
  | "agent.status_changed";

export interface WebhookRecord {
  id: string;
  userId: string;
  url: string;
  encryptedSecret: string;
  events: WebhookEventName[];
  enabled: boolean;
  lastStatus: number | null;
  lastDeliveredAt: string | null;
  createdAt: string;
}

export type WebhookPublic = Omit<WebhookRecord, "encryptedSecret">;

export type AlertSeverity = "info" | "warning" | "critical";

export interface AlertItem {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
  targetTab: "overview" | "wallets" | "agents" | "policies" | "activity" | "webhooks";
}

export interface DashboardSnapshot {
  user: UserPublic;
  config: {
    testnetRpcUrl: string;
    mainnetEnabled: boolean;
    custodyModel: "encrypted_aes256gcm_custodial";
  };
  updatedAt: string;
  summary: {
    totalBalanceNear: string;
    reservedNear: string;
    availableNear: string;
    spent24hNear: string;
    walletCount: number;
    pendingApprovalCount: number;
    pendingTxCount: number;
    activeAgentCount: number;
    pausedOrRevokedAgentCount: number;
    rejectedCount: number;
    confirmedCount: number;
  };
  wallets: WalletView[];
  agents: AgentView[];
  policies: PolicyView[];
  services: ServiceView[];
  requests: PaymentRequestRecord[];
  auditLog: AuditEventRecord[];
  webhooks: WebhookPublic[];
  alerts: AlertItem[];
}

export interface SubmitPaymentInput {
  request_id?: string;
  idempotency_key: string;
  agent_id: string; // agent slug (e.g. "research-agent")
  network: string;
  asset: string;
  recipient: string;
  amount: string; // decimal NEAR string, e.g. "0.05"
  purpose: string;
  service_reference?: string | null;
  expires_at?: string | null;
}

export interface SubmitPaymentResponse {
  request_id: string;
  idempotency_key: string;
  deduplicated: boolean;
  status: PaymentStatus;
  decision: AuthorizationDecision;
  error_code: AutomaErrorCode | null;
  reason: string;
  approval_required: boolean;
  tx_hash: string | null;
  explorer_url: string | null;
  amount: string;
  asset: AssetSymbol;
  network: NearNetwork;
  recipient: string;
  estimated_fee: string;
  policy_checks: PolicyCheckResult[];
  created_at: string;
  updated_at: string;
}
