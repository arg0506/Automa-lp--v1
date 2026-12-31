import { formatUnits } from "../../money";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainConfig,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "../types";

const BASE58_PUBKEY_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const BASE58_SIG_RE = /^[1-9A-HJ-NP-Za-km-z]{64,90}$/;
const BASE_SIGNATURE_FEE_LAMPORTS = BigInt(5_000);
const ATA_RENT_NOTE = "Recipient ATA creation may add ~0.00203928 SOL on first transfer.";

async function solanaRpcCall<T>(
  urls: string[],
  method: string,
  params: unknown[],
): Promise<{ result: T; rpcSource: string }> {
  let lastError = "No Solana RPC endpoint configured.";
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method,
          params,
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        lastError = `Upstream HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as {
        result?: T;
        error?: { message?: string };
      };
      if (json.error) {
        lastError = "Upstream RPC returned an error.";
        continue;
      }
      if (!("result" in json)) {
        lastError = "Malformed RPC response (missing result).";
        continue;
      }
      return { result: json.result as T, rpcSource: new URL(url).hostname };
    } catch {
      lastError = "RPC request failed or timed out.";
    }
  }
  throw new Error(`Solana RPC failed (${method}): ${lastError}`);
}

function clusterQuery(config: ChainConfig): string {
  return config.environment === "testnet" ? "?cluster=devnet" : "";
}

export const solanaChainAdapter: ChainAdapter = {
  family: "svm",

  validateAddress(_config, address) {
    return BASE58_PUBKEY_RE.test(address.trim());
  },

  normalizeAddress(_config, address) {
    return address.trim();
  },

  async getBalance(config, address, asset): Promise<ChainBalanceResult> {
    const normalized = this.normalizeAddress(config, address);

    if (asset.isNative) {
      const { result, rpcSource } = await solanaRpcCall<{ value: number }>(
        config.rpcUrls,
        "getBalance",
        [normalized, { commitment: "finalized" }],
      );
      const rawVal = result?.value;
      const lamports =
        typeof rawVal === "number" && Number.isSafeInteger(rawVal) && rawVal >= 0
          ? BigInt(rawVal)
          : BigInt(0);
      return {
        chainId: config.chainId,
        address: normalized,
        assetId: asset.assetId,
        symbol: asset.symbol,
        decimals: asset.decimals,
        amountRaw: lamports.toString(),
        amountFormatted: formatUnits(lamports, asset.decimals, 2, 6),
        exists: lamports > BigInt(0),
        rpcSource,
        explorerAddressUrl: this.getExplorerAddressUrl(config, normalized),
      };
    }

    if (!asset.contractAddress) {
      throw new Error(`SPL asset ${asset.symbol} is missing a pinned mint address.`);
    }

    const { result, rpcSource } = await solanaRpcCall<{
      value?: Array<{
        account?: {
          data?: {
            parsed?: {
              info?: { tokenAmount?: { amount?: string } };
            };
          };
        };
      }>;
    }>(config.rpcUrls, "getTokenAccountsByOwner", [
      normalized,
      { mint: asset.contractAddress },
      { encoding: "jsonParsed", commitment: "finalized" },
    ]);

    let total = BigInt(0);
    for (const item of result?.value ?? []) {
      const amt = item.account?.data?.parsed?.info?.tokenAmount?.amount;
      if (amt && /^\d+$/.test(amt)) {
        total += BigInt(amt);
      }
    }

    return {
      chainId: config.chainId,
      address: normalized,
      assetId: asset.assetId,
      symbol: asset.symbol,
      decimals: asset.decimals,
      amountRaw: total.toString(),
      amountFormatted: formatUnits(total, asset.decimals, 2, 6),
      exists: (result?.value?.length ?? 0) > 0,
      rpcSource,
      explorerAddressUrl: this.getExplorerAddressUrl(config, normalized),
    };
  },

  async estimateFee(config, asset): Promise<FeeEstimateResult> {
    let feeLamports = BASE_SIGNATURE_FEE_LAMPORTS;
    let isFallback = false;
    try {
      const { result } = await solanaRpcCall<
        Array<{ prioritizationFee?: number }>
      >(config.rpcUrls, "getRecentPrioritizationFees", []);
      const fees = (result ?? [])
        .map((r) => Number(r.prioritizationFee ?? 0))
        .filter((n) => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);
      if (fees.length > 0) {
        const medianMicroLamports = fees[Math.floor(fees.length / 2)];
        // Conservative estimate for 100k compute units
        const priorityLamports = BigInt(
          Math.ceil((medianMicroLamports * 100_000) / 1_000_000),
        );
        feeLamports += priorityLamports;
      }
    } catch {
      // Base fee fallback keeps inspection working even when priority fee RPC is throttled.
      isFallback = true;
    }

    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: feeLamports.toString(),
      estimatedFeeFormatted: formatUnits(feeLamports, config.nativeDecimals, 5, 8),
      isFallback,
      note: isFallback
        ? `Static base fee fallback (priority fee RPC unavailable). ${asset.isNative ? "" : ATA_RENT_NOTE}`.trim()
        : asset.isNative
          ? "Base signature fee + median recent prioritization fee."
          : `Base + priority fee paid in SOL. ${ATA_RENT_NOTE}`,
    };
  },

  async getTxStatus(config, txHash): Promise<ChainTxStatusResult> {
    const cleaned = txHash.trim();
    if (!BASE58_SIG_RE.test(cleaned)) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "unknown",
        confirmations: null,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Invalid Solana signature format.",
      };
    }

    const { result } = await solanaRpcCall<{
      value?: Array<{
        err?: unknown;
        confirmations?: number | null;
        confirmationStatus?: "processed" | "confirmed" | "finalized" | null;
      } | null>;
    }>(config.rpcUrls, "getSignatureStatuses", [
      [cleaned],
      { searchTransactionHistory: true },
    ]);

    const entry = result?.value?.[0];
    if (!entry) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "pending",
        confirmations: 0,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Signature not found yet on cluster.",
      };
    }

    if (entry.err) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "failed",
        confirmations: entry.confirmations ?? 0,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Transaction failed on Solana runtime.",
      };
    }

    const finalized = entry.confirmationStatus === "finalized";
    return {
      chainId: config.chainId,
      txHash: cleaned,
      status: finalized ? "confirmed" : "pending",
      confirmations: entry.confirmations ?? null,
      explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
      detail: `Confirmation status: ${entry.confirmationStatus ?? "processed"}.`,
    };
  },

  getExplorerAddressUrl(config, address) {
    return `${config.explorerUrl}/account/${encodeURIComponent(address)}${clusterQuery(config)}`;
  },

  getExplorerTxUrl(config, txHash) {
    return `${config.explorerUrl}/tx/${encodeURIComponent(txHash)}${clusterQuery(config)}`;
  },
};
