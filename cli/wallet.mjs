import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  Account,
  FailoverRpcProvider,
  JsonRpcProvider,
  KeyPair,
  KeyPairEd25519,
  KeyPairSigner,
  actions,
  keyToImplicitAddress,
} from "near-api-js";

const CONFIG_DIR = path.join(os.homedir(), ".automa");
const LEDGER_PATH = path.join(CONFIG_DIR, "ledger.json");
const STORAGE_COST_PER_BYTE = BigInt("10000000000000000000"); // 10^19 yoctoNEAR/byte
const FEE_BUFFER_YOCTO = BigInt("500000000000000000000"); // 0.0005 NEAR
const NEAR_DECIMALS = 24;
const ZERO = BigInt(0);

export function getExplorerAccountUrl(accountId, network) {
  const base = network === "mainnet" ? "https://nearblocks.io" : "https://testnet.nearblocks.io";
  return `${base}/address/${encodeURIComponent(accountId)}`;
}

export function getExplorerTxUrl(txHash, network) {
  const base = network === "mainnet" ? "https://nearblocks.io" : "https://testnet.nearblocks.io";
  return `${base}/txns/${encodeURIComponent(txHash)}`;
}

export function getFaucetUrl(network) {
  return network === "testnet" ? "https://near-faucet.io/" : null;
}

export function isValidNearAccountId(accountId) {
  const trimmed = String(accountId || "").trim();
  if (trimmed.length < 2 || trimmed.length > 64) return false;
  return (
    /^[0-9a-f]{64}$/.test(trimmed) ||
    /^(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/.test(trimmed)
  );
}

export function parseNearYocto(decimal) {
  const raw = String(decimal || "").trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  if (frac.length > NEAR_DECIMALS) return null;
  const padded = frac.padEnd(NEAR_DECIMALS, "0");
  return BigInt(`${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0");
}

export function formatNearYocto(yocto, minFrac = 2, maxFrac = 6) {
  const val = typeof yocto === "bigint" ? yocto : BigInt(yocto || "0");
  const neg = val < ZERO;
  const abs = neg ? -val : val;
  const str = abs.toString().padStart(NEAR_DECIMALS + 1, "0");
  const split = str.length - NEAR_DECIMALS;
  const whole = str.slice(0, split);
  let frac = str.slice(split).slice(0, maxFrac);
  while (frac.length > minFrac && frac.endsWith("0")) {
    frac = frac.slice(0, -1);
  }
  return `${neg ? "-" : ""}${whole}${frac ? `.${frac}` : ""}`;
}

export function getNearProvider(network) {
  const urls =
    network === "mainnet"
      ? [
          process.env.NEAR_MAINNET_RPC_URL?.trim() || "https://rpc.mainnet.near.org",
          "https://free.rpc.fastnear.com",
        ]
      : [
          process.env.NEAR_TESTNET_RPC_URL?.trim() || "https://rpc.testnet.near.org",
          "https://test.rpc.fastnear.com",
        ];
  return new FailoverRpcProvider(
    Array.from(new Set(urls)).map((url) => new JsonRpcProvider({ url })),
  );
}

export function loadLedger() {
  try {
    if (!fs.existsSync(LEDGER_PATH)) return [];
    const parsed = JSON.parse(fs.readFileSync(LEDGER_PATH, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendLedgerEntry(entry) {
  const items = loadLedger();
  items.unshift(entry);
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(LEDGER_PATH, `${JSON.stringify(items.slice(0, 500), null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  try {
    fs.chmodSync(LEDGER_PATH, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
}

export async function fetchNearAccountState(accountId, network) {
  const urls =
    network === "mainnet"
      ? [
          process.env.NEAR_MAINNET_RPC_URL?.trim() || "https://rpc.mainnet.near.org",
          "https://free.rpc.fastnear.com",
        ]
      : [
          process.env.NEAR_TESTNET_RPC_URL?.trim() || "https://rpc.testnet.near.org",
          "https://test.rpc.fastnear.com",
        ];

  let lastMsg = "No NEAR RPC endpoint available.";
  for (const url of Array.from(new Set(urls))) {
    try {
      const provider = new JsonRpcProvider({ url });
      const view = await provider.viewAccount({
        accountId,
        blockQuery: { finality: "final" },
      });
      const storageBytes = Number(view.storage_usage ?? 0);
      const storageReserveYocto = BigInt(storageBytes) * STORAGE_COST_PER_BYTE;
      const balanceYocto = BigInt(String(view.amount ?? "0"));
      const spendableYocto =
        balanceYocto > storageReserveYocto + FEE_BUFFER_YOCTO
          ? balanceYocto - storageReserveYocto - FEE_BUFFER_YOCTO
          : ZERO;
      return {
        exists: true,
        balanceYocto,
        storageReserveYocto,
        spendableYocto,
        balanceNear: formatNearYocto(balanceYocto),
        storageReserveNear: formatNearYocto(storageReserveYocto, 2, 5),
        spendableNear: formatNearYocto(spendableYocto),
        explorerUrl: getExplorerAccountUrl(accountId, network),
        faucetUrl: getFaucetUrl(network),
      };
    } catch (err) {
      const name = err && typeof err === "object" ? String(err.name || "") : "";
      const msg = err instanceof Error ? err.message : String(err);
      if (
        name === "AccountDoesNotExistError" ||
        /does not exist|UNKNOWN_ACCOUNT|Can't find account/i.test(msg)
      ) {
        return {
          exists: false,
          balanceYocto: ZERO,
          storageReserveYocto: ZERO,
          spendableYocto: ZERO,
          balanceNear: "0.00",
          storageReserveNear: "0.00",
          spendableNear: "0.00",
          explorerUrl: getExplorerAccountUrl(accountId, network),
          faucetUrl: getFaucetUrl(network),
        };
      }
      lastMsg = msg;
    }
  }
  throw new Error(`NEAR ${network} RPC lookup failed: ${lastMsg}`);
}

export function generateLocalNearWallet(network = "testnet") {
  const kp = KeyPairEd25519.fromRandom();
  const publicKey = kp.getPublicKey();
  const accountId = keyToImplicitAddress(publicKey);
  return {
    accountId,
    network,
    publicKey: publicKey.toString(),
    privateKey: kp.toString(),
    explorerUrl: getExplorerAccountUrl(accountId, network),
    faucetUrl: getFaucetUrl(network),
  };
}

export async function verifyAndImportNearWallet({ accountId, privateKey, network = "testnet" }) {
  const normalized = String(accountId || "").trim().toLowerCase();
  if (!isValidNearAccountId(normalized)) {
    throw new Error(`Invalid NEAR account ID: "${accountId}".`);
  }
  let kp;
  try {
    kp = KeyPair.fromString(String(privateKey || "").trim());
  } catch {
    throw new Error("Invalid NEAR private key format (expected ed25519:...).");
  }
  const publicKey = kp.getPublicKey().toString();
  const provider = getNearProvider(network);
  let accessKey;
  try {
    accessKey = await provider.viewAccessKey({
      accountId: normalized,
      publicKey,
      finalityQuery: { finality: "final" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Public key ${publicKey} is not an active access key on "${normalized}" (${network}): ${msg}`,
    );
  }
  if (accessKey.permission !== "FullAccess") {
    throw new Error(
      `Key on "${normalized}" is not FullAccess. Automa CLI requires a FullAccess key to sign transfers.`,
    );
  }
  const state = await fetchNearAccountState(normalized, network);
  return {
    accountId: normalized,
    network,
    publicKey,
    privateKey: kp.toString(),
    state,
  };
}

export function evaluateLocalPolicy({ policy, amountYocto, recipient, network }) {
  const checks = [];
  const p = policy || {};

  // 1. Per-tx limit
  if (p.maxPerTxNear) {
    const maxYocto = parseNearYocto(p.maxPerTxNear);
    if (maxYocto !== null && amountYocto > maxYocto) {
      checks.push({
        ok: false,
        name: "Per-tx cap",
        detail: `${formatNearYocto(amountYocto)} NEAR exceeds max ${p.maxPerTxNear} NEAR/tx`,
      });
    } else {
      checks.push({
        ok: true,
        name: "Per-tx cap",
        detail: `Within ${p.maxPerTxNear} NEAR/tx limit`,
      });
    }
  } else {
    checks.push({ ok: true, name: "Per-tx cap", detail: "No per-tx cap configured" });
  }

  // 2. Rolling 24h budget from local ledger
  if (p.dailyBudgetNear) {
    const dailyYocto = parseNearYocto(p.dailyBudgetNear);
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const spent24h = loadLedger()
      .filter(
        (tx) =>
          tx.network === network &&
          (tx.status === "confirmed" || tx.status === "pending_confirmation") &&
          Date.parse(tx.timestamp) >= cutoff,
      )
      .reduce((sum, tx) => sum + BigInt(tx.amountYocto || "0"), ZERO);

    if (dailyYocto !== null && spent24h + amountYocto > dailyYocto) {
      checks.push({
        ok: false,
        name: "24h daily budget",
        detail: `${formatNearYocto(spent24h + amountYocto)} NEAR exceeds ${p.dailyBudgetNear} NEAR daily budget (spent ${formatNearYocto(spent24h)})`,
      });
    } else {
      checks.push({
        ok: true,
        name: "24h daily budget",
        detail: `${formatNearYocto(spent24h + amountYocto)} / ${p.dailyBudgetNear} NEAR used in 24h`,
      });
    }
  } else {
    checks.push({ ok: true, name: "24h daily budget", detail: "No daily cap configured" });
  }

  // 3. Optional recipient allowlist
  const allowlist = Array.isArray(p.allowlist)
    ? p.allowlist.map((a) => String(a).trim().toLowerCase()).filter(Boolean)
    : [];
  if (allowlist.length > 0) {
    const match = allowlist.includes(recipient.toLowerCase());
    checks.push({
      ok: match,
      name: "Recipient allowlist",
      detail: match
        ? `${recipient} is in allowlist`
        : `${recipient} is NOT in allowlist (${allowlist.join(", ")})`,
    });
  } else {
    checks.push({ ok: true, name: "Recipient allowlist", detail: "Any valid NEAR recipient allowed" });
  }

  const allowed = checks.every((ch) => ch.ok);
  return { allowed, checks };
}

/**
 * Signs and broadcasts a REAL native NEAR transfer directly on-chain from the
 * user's local Ed25519 key via near-api-js v7 (zero central server dependency).
 */
export async function sendRealNearTransfer({
  accountId,
  privateKey,
  network,
  receiverId,
  amountNear,
  purpose = "CLI direct transfer",
  policy = null,
}) {
  const recipient = String(receiverId || "").trim().toLowerCase();
  if (!isValidNearAccountId(recipient)) {
    throw new Error(`Invalid NEAR recipient account ID: "${receiverId}".`);
  }
  const amountYocto = parseNearYocto(amountNear);
  if (amountYocto === null || amountYocto <= ZERO) {
    throw new Error("Amount must be a positive NEAR decimal.");
  }

  // Re-evaluate policy before signing
  const policyResult = evaluateLocalPolicy({ policy, amountYocto, recipient, network });
  if (!policyResult.allowed) {
    const failed = policyResult.checks.find((ch) => !ch.ok);
    throw new Error(`Blocked by local policy (${failed?.name}): ${failed?.detail}`);
  }

  // Refresh live on-chain balance & check spendable amount
  const state = await fetchNearAccountState(accountId, network);
  if (!state.exists) {
    throw new Error(
      `Account "${accountId}" is not funded on NEAR ${network} yet.${state.faucetUrl ? ` Fund it at ${state.faucetUrl}` : ""}`,
    );
  }
  if (amountYocto > state.spendableYocto) {
    throw new Error(
      `Insufficient spendable balance: need ${formatNearYocto(amountYocto)} NEAR (+ storage/fee reserve), have ${state.spendableNear} NEAR available.`,
    );
  }

  const provider = getNearProvider(network);
  const signer = KeyPairSigner.fromSecretKey(privateKey);
  const account = new Account(accountId, provider, signer);

  const outcome = await account.signAndSendTransaction({
    receiverId: recipient,
    actions: [actions.transfer(amountYocto)],
    waitUntil: "FINAL",
    throwOnFailure: false,
  });

  const txHash = outcome.transaction?.hash || "";
  const explorerUrl = getExplorerTxUrl(txHash, network);
  const rawStatus = outcome.status;
  let status = "pending_confirmation";
  let errorMessage = null;

  if (typeof rawStatus === "object" && rawStatus !== null && "Failure" in rawStatus && rawStatus.Failure) {
    status = "failed";
    errorMessage = JSON.stringify(rawStatus.Failure).slice(0, 320);
  } else if (typeof rawStatus === "object" && rawStatus !== null && "SuccessValue" in rawStatus) {
    status = "confirmed";
  }

  const record = {
    timestamp: new Date().toISOString(),
    network,
    from: accountId,
    to: recipient,
    amountNear: formatNearYocto(amountYocto, 2, 6),
    amountYocto: amountYocto.toString(),
    purpose,
    status,
    txHash,
    explorerUrl,
    ...(errorMessage ? { errorMessage } : {}),
  };
  appendLedgerEntry(record);
  return record;
}
