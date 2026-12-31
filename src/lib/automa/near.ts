import {
  Account,
  FailoverRpcProvider,
  JsonRpcProvider,
  KeyPair,
  KeyPairEd25519,
  KeyPairSigner,
  actions,
  keyToImplicitAddress,
  type KeyPairString,
} from "near-api-js";
import type { NearNetwork } from "./types";

export function isMainnetEnabled(): boolean {
  return process.env.AUTOMA_ENABLE_MAINNET === "true";
}

export function assertNetworkAllowed(network: NearNetwork): void {
  if (network === "mainnet" && !isMainnetEnabled()) {
    throw new Error(
      "NEAR Mainnet is disabled for safety. Set AUTOMA_ENABLE_MAINNET=true in .env.local to opt in.",
    );
  }
}

export function getPrimaryRpcUrl(network: NearNetwork): string {
  if (network === "mainnet") {
    return process.env.NEAR_MAINNET_RPC_URL?.trim() || "https://rpc.mainnet.near.org";
  }
  return process.env.NEAR_TESTNET_RPC_URL?.trim() || "https://rpc.testnet.near.org";
}

export function getProvider(network: NearNetwork): FailoverRpcProvider {
  assertNetworkAllowed(network);
  const urls =
    network === "mainnet"
      ? [getPrimaryRpcUrl("mainnet"), "https://free.rpc.fastnear.com"]
      : [getPrimaryRpcUrl("testnet"), "https://test.rpc.fastnear.com"];

  const uniqueUrls = Array.from(new Set(urls));
  return new FailoverRpcProvider(
    uniqueUrls.map((url) => new JsonRpcProvider({ url })),
  );
}

export function getExplorerAccountUrl(accountId: string, network: NearNetwork): string {
  const base =
    network === "mainnet"
      ? "https://nearblocks.io"
      : "https://testnet.nearblocks.io";
  return `${base}/address/${encodeURIComponent(accountId)}`;
}

export function getExplorerTxUrl(txHash: string, network: NearNetwork): string {
  const base =
    network === "mainnet"
      ? "https://nearblocks.io"
      : "https://testnet.nearblocks.io";
  return `${base}/txns/${encodeURIComponent(txHash)}`;
}

export function getFaucetUrl(network: NearNetwork): string | null {
  return network === "testnet" ? "https://near-faucet.io/" : null;
}

export function isValidNearAccountId(accountId: string): boolean {
  const trimmed = accountId.trim();
  if (trimmed.length < 2 || trimmed.length > 64) return false;
  // Implicit 64-hex account or valid dot/dash/underscore account ID
  return (
    /^[0-9a-f]{64}$/.test(trimmed) ||
    /^(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/.test(trimmed)
  );
}

export interface OnChainAccountState {
  exists: boolean;
  amountYocto: string;
  storageUsageBytes: number;
  storageReserveYocto: string;
}

const STORAGE_COST_PER_BYTE = BigInt("10000000000000000000"); // 10^19 yoctoNEAR per byte

export async function fetchOnChainAccountState(
  accountId: string,
  network: NearNetwork,
): Promise<OnChainAccountState> {
  const provider = getProvider(network);
  try {
    const view = await provider.viewAccount({
      accountId,
      blockQuery: { finality: "final" },
    });
    const storageBytes = Number(view.storage_usage ?? 0);
    const storageReserve = (BigInt(storageBytes) * STORAGE_COST_PER_BYTE).toString();
    return {
      exists: true,
      amountYocto: String(view.amount ?? "0"),
      storageUsageBytes: storageBytes,
      storageReserveYocto: storageReserve,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (
      msg.includes("does not exist") ||
      msg.includes("UNKNOWN_ACCOUNT") ||
      msg.includes("Can't find account")
    ) {
      return {
        exists: false,
        amountYocto: "0",
        storageUsageBytes: 0,
        storageReserveYocto: "0",
      };
    }
    throw new Error(`NEAR ${network} RPC error: ${msg}`);
  }
}

export interface GeneratedWalletMaterial {
  accountId: string;
  publicKey: string;
  privateKeyEd25519: string;
  accountExistsOnChain: boolean;
  amountYocto: string;
  storageReserveYocto: string;
  creationNote: string;
}

/**
 * Generates a real Ed25519 NEAR keypair and derives its real implicit address.
 * Optionally calls the official NEAR Testnet helper to create a named account
 * if a `.testnet` name is supplied.
 */
export async function generateRealTestnetWallet(
  preferredNamedAccount?: string,
): Promise<GeneratedWalletMaterial> {
  const keyPair = KeyPairEd25519.fromRandom();
  const publicKey = keyPair.getPublicKey().toString();
  const privateKeyEd25519 = keyPair.toString();
  const implicitAccountId = keyToImplicitAddress(keyPair.getPublicKey());

  const candidate = preferredNamedAccount?.trim().toLowerCase();
  if (candidate && candidate.endsWith(".testnet") && isValidNearAccountId(candidate)) {
    try {
      const res = await fetch("https://helper.testnet.near.org/account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          newAccountId: candidate,
          newAccountPublicKey: publicKey,
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (res.ok) {
        const state = await fetchOnChainAccountState(candidate, "testnet");
        return {
          accountId: candidate,
          publicKey,
          privateKeyEd25519,
          accountExistsOnChain: state.exists,
          amountYocto: state.amountYocto,
          storageReserveYocto: state.storageReserveYocto,
          creationNote: `Created real on-chain account "${candidate}" on NEAR Testnet.`,
        };
      }
    } catch {
      // Fall through cleanly to implicit account so user still gets a real usable keypair.
    }
  }

  return {
    accountId: implicitAccountId,
    publicKey,
    privateKeyEd25519,
    accountExistsOnChain: false,
    amountYocto: "0",
    storageReserveYocto: "0",
    creationNote:
      "Generated real Ed25519 implicit NEAR Testnet address. Fund it from a testnet faucet or wallet, then click Sync Balance.",
  };
}

export interface VerifiedImportedWallet {
  accountId: string;
  publicKey: string;
  privateKeyEd25519: string;
  amountYocto: string;
  storageReserveYocto: string;
  accountExistsOnChain: boolean;
}

/**
 * Cryptographically verifies an imported Ed25519 private key matches a live
 * FullAccess key on the real NEAR network via RPC before storing it.
 */
export async function verifyImportedWalletOnChain(
  accountId: string,
  secretKeyInput: string,
  network: NearNetwork,
): Promise<VerifiedImportedWallet> {
  assertNetworkAllowed(network);
  const normalizedAccount = accountId.trim().toLowerCase();
  if (!isValidNearAccountId(normalizedAccount)) {
    throw new Error("Invalid NEAR account ID format.");
  }

  const trimmedKey = secretKeyInput.trim();
  if (!trimmedKey.startsWith("ed25519:")) {
    throw new Error('Private key must be in "ed25519:<base58>" format.');
  }

  let keyPair: KeyPair;
  try {
    keyPair = KeyPair.fromString(trimmedKey as KeyPairString);
  } catch {
    throw new Error("Invalid Ed25519 private key material.");
  }

  const publicKey = keyPair.getPublicKey().toString();
  const provider = getProvider(network);

  // Verify live FullAccess permission on NEAR RPC
  let accessKey: { permission: unknown };
  try {
    accessKey = await provider.viewAccessKey({
      accountId: normalizedAccount,
      publicKey,
      finalityQuery: { finality: "final" },
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(
      `Key verification failed on NEAR ${network}: public key ${publicKey} is not an active access key on "${normalizedAccount}" (${msg}).`,
    );
  }

  if (accessKey.permission !== "FullAccess") {
    throw new Error(
      `Imported key on "${normalizedAccount}" is not a FullAccess key. Automa requires a FullAccess key to verify and sign transfers.`,
    );
  }

  const acctState = await fetchOnChainAccountState(normalizedAccount, network);
  return {
    accountId: normalizedAccount,
    publicKey,
    privateKeyEd25519: keyPair.toString(),
    amountYocto: acctState.amountYocto,
    storageReserveYocto: acctState.storageReserveYocto,
    accountExistsOnChain: acctState.exists,
  };
}

export interface BroadcastTransferResult {
  txHash: string;
  explorerUrl: string;
  state: "confirmed" | "pending_confirmation" | "failed";
  errorMessage?: string;
}

/**
 * Signs and broadcasts a real native NEAR transfer transaction directly on-chain.
 */
export async function broadcastNearTransfer(params: {
  accountId: string;
  privateKeyEd25519: string;
  network: NearNetwork;
  receiverId: string;
  amountYocto: string;
}): Promise<BroadcastTransferResult> {
  assertNetworkAllowed(params.network);
  const provider = getProvider(params.network);
  const signer = KeyPairSigner.fromSecretKey(
    params.privateKeyEd25519 as KeyPairString,
  );
  const account = new Account(params.accountId, provider, signer);

  try {
    const outcome = await account.signAndSendTransaction({
      receiverId: params.receiverId,
      actions: [actions.transfer(BigInt(params.amountYocto))],
      waitUntil: "FINAL",
      throwOnFailure: false,
    });

    const txHash = outcome.transaction?.hash || "";
    const explorerUrl = getExplorerTxUrl(txHash, params.network);
    const status = outcome.status as
      | { SuccessValue?: string; Failure?: unknown }
      | string
      | undefined;

    if (typeof status === "object" && status !== null && "Failure" in status && status.Failure) {
      return {
        txHash,
        explorerUrl,
        state: "failed",
        errorMessage: JSON.stringify(status.Failure).slice(0, 400),
      };
    }

    if (typeof status === "object" && status !== null && "SuccessValue" in status) {
      return { txHash, explorerUrl, state: "confirmed" };
    }

    return { txHash, explorerUrl, state: "pending_confirmation" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`NEAR ${params.network} broadcast error: ${msg}`);
  }
}

export async function verifyNearTransaction(
  txHash: string,
  senderAccountId: string,
  network: NearNetwork,
): Promise<{
  state: "confirmed" | "pending_confirmation" | "failed" | "unknown";
  errorMessage?: string;
}> {
  const provider = getProvider(network);
  try {
    const outcome = await provider.viewTransactionStatus({
      txHash,
      accountId: senderAccountId,
      waitUntil: "FINAL",
    });
    const status = outcome.status as
      | { SuccessValue?: string; Failure?: unknown }
      | string
      | undefined;

    if (typeof status === "object" && status !== null && "Failure" in status && status.Failure) {
      return {
        state: "failed",
        errorMessage: JSON.stringify(status.Failure).slice(0, 400),
      };
    }
    if (typeof status === "object" && status !== null && "SuccessValue" in status) {
      return { state: "confirmed" };
    }
    return { state: "pending_confirmation" };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("UNKNOWN_TRANSACTION") || msg.includes("timeout")) {
      return { state: "pending_confirmation" };
    }
    // Never classify arbitrary RPC/429/500/DNS errors as confirmed on-chain failure
    return { state: "unknown", errorMessage: "RPC lookup unavailable; retry reconciliation." };
  }
}
