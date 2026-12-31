import { formatUnits } from "../../money";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainConfig,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "../types";

const BTC_MAINNET_ADDR_RE =
  /^(bc1[ac-hj-np-z02-9]{11,71}|[13][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
const BTC_TESTNET_ADDR_RE =
  /^(tb1[ac-hj-np-z02-9]{11,71}|[mn2][a-km-zA-HJ-NP-Z1-9]{25,34})$/;
const BTC_TX_RE = /^[0-9a-fA-F]{64}$/;
const TYPICAL_P2WPKH_VBYTES = BigInt(140);

async function mempoolGetText(
  urls: string[],
  path: string,
): Promise<{ text: string; rpcSource: string }> {
  let lastError = "No mempool API endpoint configured.";
  for (const base of urls) {
    const url = `${base.replace(/\/$/, "")}${path}`;
    try {
      const res = await fetch(url, {
        headers: { Accept: "text/plain" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        lastError = `Upstream HTTP ${res.status}`;
        continue;
      }
      const text = await res.text();
      return { text, rpcSource: new URL(base).hostname };
    } catch {
      lastError = "API request failed or timed out.";
    }
  }
  throw new Error(`Bitcoin mempool API failed (${path}): ${lastError}`);
}

async function mempoolGetJson<T>(
  urls: string[],
  path: string,
): Promise<{ result: T; rpcSource: string }> {
  let lastError = "No mempool API endpoint configured.";
  for (const base of urls) {
    const url = `${base.replace(/\/$/, "")}${path}`;
    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        lastError = `Upstream HTTP ${res.status}`;
        continue;
      }
      const result = (await res.json()) as T;
      return { result, rpcSource: new URL(base).hostname };
    } catch {
      lastError = "API request failed or timed out.";
    }
  }
  throw new Error(`Bitcoin mempool API failed (${path}): ${lastError}`);
}

export const utxoChainAdapter: ChainAdapter = {
  family: "utxo",

  validateAddress(config, address) {
    const trimmed = address.trim();
    return config.environment === "mainnet"
      ? BTC_MAINNET_ADDR_RE.test(trimmed)
      : BTC_TESTNET_ADDR_RE.test(trimmed);
  },

  normalizeAddress(_config, address) {
    return address.trim();
  },

  async getBalance(config, address, asset): Promise<ChainBalanceResult> {
    const normalized = this.normalizeAddress(config, address);
    const { result, rpcSource } = await mempoolGetJson<{
      chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number };
    }>(config.rpcUrls, `/address/${encodeURIComponent(normalized)}`);

    const rawFunded = result.chain_stats?.funded_txo_sum;
    const rawSpent = result.chain_stats?.spent_txo_sum;
    const funded =
      typeof rawFunded === "number" && Number.isSafeInteger(rawFunded) && rawFunded >= 0
        ? BigInt(rawFunded)
        : BigInt(0);
    const spent =
      typeof rawSpent === "number" && Number.isSafeInteger(rawSpent) && rawSpent >= 0
        ? BigInt(rawSpent)
        : BigInt(0);
    const confirmedSats = funded > spent ? funded - spent : BigInt(0);

    return {
      chainId: config.chainId,
      address: normalized,
      assetId: asset.assetId,
      symbol: asset.symbol,
      decimals: asset.decimals,
      amountRaw: confirmedSats.toString(),
      amountFormatted: formatUnits(confirmedSats, asset.decimals, 2, 8),
      exists: funded > BigInt(0),
      rpcSource,
      explorerAddressUrl: this.getExplorerAddressUrl(config, normalized),
    };
  },

  async estimateFee(config): Promise<FeeEstimateResult> {
    let satPerVb = BigInt(5);
    let isFallback = false;
    try {
      const { result } = await mempoolGetJson<{
        halfHourFee?: number;
        fastestFee?: number;
      }>(config.rpcUrls, "/v1/fees/recommended");
      const rate = Number(result.halfHourFee ?? result.fastestFee ?? 5);
      if (Number.isFinite(rate) && rate > 0) {
        satPerVb = BigInt(Math.ceil(rate));
      } else {
        isFallback = true;
      }
    } catch {
      // Conservative 5 sat/vB fallback
      isFallback = true;
    }
    const feeSats = satPerVb * TYPICAL_P2WPKH_VBYTES;
    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: feeSats.toString(),
      estimatedFeeFormatted: formatUnits(feeSats, config.nativeDecimals, 5, 8),
      isFallback,
      note: isFallback
        ? `Fallback ~${satPerVb.toString()} sat/vB × 140 vB (mempool fee API unavailable).`
        : `~${satPerVb.toString()} sat/vB × 140 vB (typical 1-in 2-out SegWit tx).`,
    };
  },

  async getTxStatus(config, txHash): Promise<ChainTxStatusResult> {
    const cleaned = txHash.trim().toLowerCase();
    if (!BTC_TX_RE.test(cleaned)) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "unknown",
        confirmations: null,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Invalid Bitcoin transaction ID format (expected 64 hex chars).",
      };
    }

    const { result: tx } = await mempoolGetJson<{
      status?: { confirmed?: boolean; block_height?: number };
    }>(config.rpcUrls, `/tx/${cleaned}`);

    if (!tx.status?.confirmed || !tx.status.block_height) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "pending",
        confirmations: 0,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Seen in mempool — awaiting block confirmation.",
      };
    }

    let confirmations = 1;
    try {
      const { text } = await mempoolGetText(config.rpcUrls, "/blocks/tip/height");
      const tipHeight = Number(text.trim());
      if (Number.isFinite(tipHeight) && tipHeight >= tx.status.block_height) {
        confirmations = tipHeight - tx.status.block_height + 1;
      }
    } catch {
      // Keep confirmation floor of 1
    }

    return {
      chainId: config.chainId,
      txHash: cleaned,
      status: confirmations >= 3 ? "confirmed" : "pending",
      confirmations,
      explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
      detail: `Confirmed in block ${tx.status.block_height} (${confirmations} confirmation${confirmations === 1 ? "" : "s"}; policy treats 3+ as safe).`,
    };
  },

  getExplorerAddressUrl(config: ChainConfig, address: string) {
    return `${config.explorerUrl}/address/${encodeURIComponent(address)}`;
  },

  getExplorerTxUrl(config: ChainConfig, txHash: string) {
    return `${config.explorerUrl}/tx/${encodeURIComponent(txHash)}`;
  },
};
