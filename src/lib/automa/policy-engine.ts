import { formatNear, parseNear } from "./money";
import { isMainnetEnabled, isValidNearAccountId } from "./near";
import {
  NEAR_DECIMALS,
  type AgentRecord,
  type AuthorizationDecision,
  type AutomaErrorCode,
  type BudgetPeriod,
  type NearNetwork,
  type PaymentRequestRecord,
  type PolicyCheckResult,
  type PolicyRecord,
  type WalletRecord,
} from "./types";

const ZERO = BigInt(0);

export interface PolicyEvaluationInput {
  agent: AgentRecord | undefined;
  policy: PolicyRecord | undefined;
  wallet: WalletRecord | undefined;
  network: string;
  asset: string;
  recipient: string;
  amountDecimal: string;
  idempotencyKey: string;
  purpose: string;
  expiresAtIso: string | null;
  estimatedFeeYocto: string;
  authenticated: boolean;
  isDuplicate: boolean;
  priorRequests: PaymentRequestRecord[];
  now: Date;
}

export interface PolicyEvaluationOutcome {
  decision: AuthorizationDecision;
  errorCode: AutomaErrorCode | null;
  reason: string;
  amountYocto: string;
  checks: PolicyCheckResult[];
}

export const STEP_NAMES = [
  "Agent registered & active",
  "Authenticated & well-formed",
  "Fresh & not duplicate",
  "Asset & network supported",
  "Destination permitted",
  "Within per-tx limit",
  "Within period budget",
  "On-chain balance & storage",
  "Human approval rule",
  "Operational safeguards",
] as const;

export function periodWindowMs(period: BudgetPeriod): number {
  switch (period) {
    case "hourly":
      return 60 * 60 * 1000;
    case "daily":
      return 24 * 60 * 60 * 1000;
    case "weekly":
      return 7 * 24 * 60 * 60 * 1000;
    case "monthly":
      return 30 * 24 * 60 * 60 * 1000;
  }
}

export function computeWalletReservations(
  walletId: string,
  requests: PaymentRequestRecord[],
): bigint {
  let reserved = ZERO;
  for (const r of requests) {
    if (
      r.walletId === walletId &&
      (r.status === "awaiting_approval" ||
        r.status === "authorized" ||
        r.status === "submitted" ||
        r.status === "pending_confirmation")
    ) {
      reserved += BigInt(r.amountYocto) + BigInt(r.estimatedFeeYocto);
    }
  }
  return reserved;
}

export function computeAgentPeriodUsage(
  agentId: string,
  period: BudgetPeriod,
  requests: PaymentRequestRecord[],
  now: Date,
): { spent: bigint; reserved: bigint } {
  const cutoff = now.getTime() - periodWindowMs(period);
  let spent = ZERO;
  let reserved = ZERO;

  for (const r of requests) {
    if (r.agentId !== agentId) continue;
    const createdMs = Date.parse(r.createdAt);
    if (Number.isNaN(createdMs) || createdMs < cutoff) continue;

    if (r.status === "confirmed") {
      spent += BigInt(r.amountYocto);
    } else if (
      r.status === "awaiting_approval" ||
      r.status === "authorized" ||
      r.status === "submitted" ||
      r.status === "pending_confirmation"
    ) {
      reserved += BigInt(r.amountYocto);
    }
  }
  return { spent, reserved };
}

/**
 * 10-step fail-closed policy engine (docs Section 07.8).
 * Operates strictly in integer yoctoNEAR (24 decimals).
 */
export function evaluatePaymentPolicy(
  input: PolicyEvaluationInput,
): PolicyEvaluationOutcome {
  const checks: PolicyCheckResult[] = [];
  let amountYoctoBig = ZERO;

  const fail = (
    step: number,
    name: string,
    code: AutomaErrorCode,
    detail: string,
  ): PolicyEvaluationOutcome => {
    checks.push({ step, name, status: "fail", code, detail });
    for (let s = step + 1; s <= 10; s++) {
      checks.push({
        step: s,
        name: STEP_NAMES[s - 1],
        status: "skipped",
        detail: "Skipped after earlier check failed.",
      });
    }
    return {
      decision: "rejected",
      errorCode: code,
      reason: detail,
      amountYocto: amountYoctoBig.toString(),
      checks,
    };
  };

  try {
    // 1. Agent registered & active
    if (!input.agent) {
      return fail(1, STEP_NAMES[0], "UNAUTHORIZED_AGENT", "Agent is not registered.");
    }
    if (input.agent.status === "paused") {
      return fail(
        1,
        STEP_NAMES[0],
        "AGENT_PAUSED",
        `Agent "${input.agent.slug}" is paused by the owner.`,
      );
    }
    if (input.agent.status === "revoked") {
      return fail(
        1,
        STEP_NAMES[0],
        "UNAUTHORIZED_AGENT",
        `Agent "${input.agent.slug}" has been permanently revoked.`,
      );
    }
    checks.push({
      step: 1,
      name: STEP_NAMES[0],
      status: "pass",
      detail: `Agent "${input.agent.slug}" is registered and active.`,
    });

    // 2. Authenticated & well-formed
    if (!input.authenticated) {
      return fail(
        2,
        STEP_NAMES[1],
        "UNAUTHORIZED_AGENT",
        "Missing or invalid x-agent-key credential.",
      );
    }
    if (!input.idempotencyKey || input.idempotencyKey.trim().length < 4) {
      return fail(
        2,
        STEP_NAMES[1],
        "INVALID_REQUEST",
        "A unique idempotency_key (min 4 characters) is required.",
      );
    }
    if (!isValidNearAccountId(input.recipient.trim().toLowerCase())) {
      return fail(
        2,
        STEP_NAMES[1],
        "INVALID_REQUEST",
        "Recipient must be a valid NEAR account ID (named or 64-hex implicit).",
      );
    }
    if (!input.purpose || input.purpose.trim().length < 3) {
      return fail(
        2,
        STEP_NAMES[1],
        "INVALID_REQUEST",
        "A concise purpose string (min 3 chars) is required for the audit trail.",
      );
    }
    const parsedYocto = parseNear(input.amountDecimal);
    if (parsedYocto === null || parsedYocto <= ZERO) {
      return fail(
        2,
        STEP_NAMES[1],
        "INVALID_REQUEST",
        `Amount must be a positive decimal with up to ${NEAR_DECIMALS} decimal places.`,
      );
    }
    amountYoctoBig = parsedYocto;
    checks.push({
      step: 2,
      name: STEP_NAMES[1],
      status: "pass",
      detail: "Authenticated via SHA-256 scoped key and schema-valid request.",
    });

    // 3. Fresh & not duplicate
    if (input.isDuplicate) {
      return fail(
        3,
        STEP_NAMES[2],
        "DUPLICATE_REQUEST",
        "Duplicate idempotency_key detected.",
      );
    }
    if (input.expiresAtIso) {
      const expMs = Date.parse(input.expiresAtIso);
      if (Number.isNaN(expMs)) {
        return fail(
          3,
          STEP_NAMES[2],
          "INVALID_REQUEST",
          "expires_at must be a valid ISO-8601 timestamp.",
        );
      }
      if (expMs <= input.now.getTime()) {
        return fail(
          3,
          STEP_NAMES[2],
          "REQUEST_EXPIRED",
          `Request expired at ${input.expiresAtIso}.`,
        );
      }
    }
    checks.push({
      step: 3,
      name: STEP_NAMES[2],
      status: "pass",
      detail: "Fresh request with unique idempotency key.",
    });

    // 4. Asset & network supported
    if (input.network !== "testnet" && input.network !== "mainnet") {
      return fail(
        4,
        STEP_NAMES[3],
        "UNSUPPORTED_NETWORK",
        `Network "${input.network}" is unsupported. Use "testnet" or "mainnet".`,
      );
    }
    if (input.network === "mainnet" && !isMainnetEnabled()) {
      return fail(
        4,
        STEP_NAMES[3],
        "UNSUPPORTED_NETWORK",
        "NEAR Mainnet is disabled for safety (set AUTOMA_ENABLE_MAINNET=true to enable).",
      );
    }
    if (input.asset !== "NEAR") {
      return fail(
        4,
        STEP_NAMES[3],
        "UNSUPPORTED_ASSET",
        `Asset "${input.asset}" is not enabled on this deployment. Supported: NEAR.`,
      );
    }
    if (!input.wallet) {
      return fail(
        4,
        STEP_NAMES[3],
        "INVALID_REQUEST",
        "No NEAR wallet is attached to this agent.",
      );
    }
    if (input.wallet.network !== (input.network as NearNetwork)) {
      return fail(
        4,
        STEP_NAMES[3],
        "UNSUPPORTED_NETWORK",
        `Agent wallet "${input.wallet.accountId}" is on ${input.wallet.network}, not ${input.network}.`,
      );
    }
    checks.push({
      step: 4,
      name: STEP_NAMES[3],
      status: "pass",
      detail: `NEAR on ${input.network} matches wallet "${input.wallet.accountId}".`,
    });

    // Fail-closed policy presence/enabled/expiry guard
    if (!input.policy) {
      return fail(
        10,
        STEP_NAMES[9],
        "SERVICE_UNAVAILABLE",
        "No spending policy attached to this agent (fail closed).",
      );
    }
    if (!input.policy.enabled) {
      return fail(
        10,
        STEP_NAMES[9],
        "POLICY_LIMIT_EXCEEDED",
        "Agent spending policy is disabled.",
      );
    }
    if (input.policy.expiresAt) {
      const polExp = Date.parse(input.policy.expiresAt);
      if (Number.isNaN(polExp) || polExp <= input.now.getTime()) {
        return fail(
          10,
          STEP_NAMES[9],
          "REQUEST_EXPIRED",
          "Agent spending policy has expired.",
        );
      }
    }

    // 5. Destination permitted
    const normalizedRecipient = input.recipient.trim().toLowerCase();
    const allowlist = input.policy.approvedRecipients.map((r) =>
      r.trim().toLowerCase(),
    );
    let approvalReason: string | null = null;

    if (!allowlist.includes(normalizedRecipient)) {
      if (input.policy.requireHumanApprovalForNewRecipients) {
        approvalReason = `Recipient "${normalizedRecipient}" is not on the allowlist and requires owner approval.`;
        checks.push({
          step: 5,
          name: STEP_NAMES[4],
          status: "review",
          code: "APPROVAL_REQUIRED",
          detail: approvalReason,
        });
      } else {
        return fail(
          5,
          STEP_NAMES[4],
          "RECIPIENT_NOT_ALLOWED",
          `Recipient "${normalizedRecipient}" is not in the approved allowlist.`,
        );
      }
    } else {
      checks.push({
        step: 5,
        name: STEP_NAMES[4],
        status: "pass",
        detail: `Recipient "${normalizedRecipient}" matched the allowlist.`,
      });
    }

    // 6. Per-transaction limit
    const maxPer = BigInt(input.policy.maxPerPaymentYocto);
    const minPer = BigInt(input.policy.minPerPaymentYocto || "0");
    if (amountYoctoBig < minPer) {
      return fail(
        6,
        STEP_NAMES[5],
        "POLICY_LIMIT_EXCEEDED",
        `Amount ${formatNear(amountYoctoBig)} NEAR is below minimum ${formatNear(minPer)} NEAR.`,
      );
    }
    if (amountYoctoBig > maxPer) {
      return fail(
        6,
        STEP_NAMES[5],
        "POLICY_LIMIT_EXCEEDED",
        `Amount ${formatNear(amountYoctoBig)} NEAR exceeds per-tx limit of ${formatNear(maxPer)} NEAR.`,
      );
    }
    checks.push({
      step: 6,
      name: STEP_NAMES[5],
      status: "pass",
      detail: `${formatNear(amountYoctoBig)} ≤ max ${formatNear(maxPer)} NEAR.`,
    });

    // 7. Period budget (spent + reserved + requested)
    const { spent, reserved } = computeAgentPeriodUsage(
      input.agent.id,
      input.policy.budgetPeriod,
      input.priorRequests,
      input.now,
    );
    const budgetLimit = BigInt(input.policy.budgetLimitYocto);
    const projected = spent + reserved + amountYoctoBig;
    if (projected > budgetLimit) {
      const remaining =
        budgetLimit > spent + reserved ? budgetLimit - spent - reserved : ZERO;
      return fail(
        7,
        STEP_NAMES[6],
        "POLICY_LIMIT_EXCEEDED",
        `Projected ${input.policy.budgetPeriod} spend (${formatNear(projected)} NEAR) exceeds limit of ${formatNear(budgetLimit)} (${formatNear(remaining)} remaining).`,
      );
    }
    checks.push({
      step: 7,
      name: STEP_NAMES[6],
      status: "pass",
      detail: `${formatNear(projected)} / ${formatNear(budgetLimit)} NEAR (${input.policy.budgetPeriod}, incl. reserved).`,
    });

    // 8. Real on-chain balance minus storage lock & reservations
    if (!input.wallet.accountExistsOnChain) {
      return fail(
        8,
        STEP_NAMES[7],
        "INSUFFICIENT_FUNDS",
        `Wallet "${input.wallet.accountId}" does not exist on NEAR ${input.wallet.network} yet (unfunded). Fund it and sync balance.`,
      );
    }
    const total = BigInt(input.wallet.lastSyncedBalanceYocto);
    const storageReserve = BigInt(input.wallet.lastSyncedStorageYocto);
    const walletReserved = computeWalletReservations(
      input.wallet.id,
      input.priorRequests,
    );
    const spendable =
      total > storageReserve + walletReserved
        ? total - storageReserve - walletReserved
        : ZERO;
    const totalNeeded = amountYoctoBig + BigInt(input.estimatedFeeYocto);

    if (totalNeeded > spendable) {
      return fail(
        8,
        STEP_NAMES[7],
        "INSUFFICIENT_FUNDS",
        `Required ${formatNear(totalNeeded)} NEAR (incl. gas buffer) exceeds spendable on-chain balance of ${formatNear(spendable)} NEAR.`,
      );
    }
    checks.push({
      step: 8,
      name: STEP_NAMES[7],
      status: "pass",
      detail: `On-chain spendable ${formatNear(spendable)} NEAR covers amount + gas buffer.`,
    });

    // 9. Human approval threshold
    if (input.policy.humanApprovalThresholdYocto) {
      const threshold = BigInt(input.policy.humanApprovalThresholdYocto);
      if (amountYoctoBig >= threshold) {
        const thresholdReason = `Amount ${formatNear(amountYoctoBig)} NEAR meets/exceeds owner approval threshold (${formatNear(threshold)} NEAR).`;
        approvalReason = approvalReason
          ? `${approvalReason} ${thresholdReason}`
          : thresholdReason;
        checks.push({
          step: 9,
          name: STEP_NAMES[8],
          status: "review",
          code: "APPROVAL_REQUIRED",
          detail: thresholdReason,
        });
      } else {
        checks.push({
          step: 9,
          name: STEP_NAMES[8],
          status: "pass",
          detail: `Below owner approval threshold (${formatNear(threshold)} NEAR).`,
        });
      }
    } else {
      checks.push({
        step: 9,
        name: STEP_NAMES[8],
        status: approvalReason ? "review" : "pass",
        code: approvalReason ? "APPROVAL_REQUIRED" : undefined,
        detail: approvalReason
          ? "Routed to owner queue for unallowlisted recipient."
          : "No manual approval amount threshold configured.",
      });
    }

    // 10. Operational safeguards
    checks.push({
      step: 10,
      name: STEP_NAMES[9],
      status: "pass",
      detail: "Policy enabled, unexpired, and all on-chain preconditions passed.",
    });

    if (approvalReason) {
      return {
        decision: "approval_required",
        errorCode: "APPROVAL_REQUIRED",
        reason: approvalReason,
        amountYocto: amountYoctoBig.toString(),
        checks,
      };
    }

    return {
      decision: "allowed",
      errorCode: null,
      reason: "All 10 policy checks passed. Authorized for on-chain broadcast.",
      amountYocto: amountYoctoBig.toString(),
      checks,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unexpected error";
    checks.push({
      step: checks.length + 1,
      name: "Fail-closed guard",
      status: "fail",
      code: "SERVICE_UNAVAILABLE",
      detail: `Policy engine failed closed: ${msg}`,
    });
    return {
      decision: "rejected",
      errorCode: "SERVICE_UNAVAILABLE",
      reason: "Policy engine encountered an unexpected error and failed closed.",
      amountYocto: amountYoctoBig.toString(),
      checks,
    };
  }
}
