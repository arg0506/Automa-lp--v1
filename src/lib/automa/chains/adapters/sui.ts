import { formatUnits } from "../../money";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainConfig,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "../types";

const SUI_ADDRESS_RE = /^0x[0-9a-fA-F]{64}$/;
const SUI_DIGEST_RE = /^[1-9A-HJ-NP-Za-km-z]{32,50}$/;
const DEFAULT_GAS_BUDGET_UNITS = BigInt(1_000_000);

async function suiRpcCall<T>(
  urls: string[],
  method: string,
  params: unknown[],
): Promise<{ result: T; rpcSource: string }> {
  let lastError = "No Sui RPC endpoint configured.";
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
  throw new Error(`Sui RPC failed (${method}): ${lastError}`);
}

export const suiChainAdapter: ChainAdapter = {
  family: "move",

  validateAddress(_config, address) {
    return SUI_ADDRESS_RE.test(address.trim());
  },

  normalizeAddress(_config, address) {
    return address.trim().toLowerCase();
  },

  async getBalance(config, address, asset): Promise<ChainBalanceResult> {
    const normalized = this.normalizeAddress(config, address);
    const coinType = asset.isNative ? "0x2::sui::SUI" : asset.contractAddress;
    if (!coinType) {
      throw new Error(`Sui asset ${asset.symbol} is missing a pinned coinType.`);
    }

    const { result, rpcSource } = await suiRpcCall<{
      totalBalance?: string;
    }>(config.rpcUrls, "suix_getBalance", [normalized, coinType]);

    const rawTotal = result?.totalBalance;
    const amountRaw =
      typeof rawTotal === "string" && /^\d+$/.test(rawTotal)
        ? BigInt(rawTotal)
        : BigInt(0);
    return {
      chainId: config.chainId,
      address: normalized,
      assetId: asset.assetId,
      symbol: asset.symbol,
      decimals: asset.decimals,
      amountRaw: amountRaw.toString(),
      amountFormatted: formatUnits(amountRaw, asset.decimals, 2, 6),
      exists: amountRaw > BigInt(0),
      rpcSource,
      explorerAddressUrl: this.getExplorerAddressUrl(config, normalized),
    };
  },

  async estimateFee(config): Promise<FeeEstimateResult> {
    let refGas = BigInt(750);
    let isFallback = false;
    try {
      const { result } = await suiRpcCall<string>(
        config.rpcUrls,
        "suix_getReferenceGasPrice",
        [],
      );
      if (result && /^\d+$/.test(result)) {
        refGas = BigInt(result);
      } else {
        isFallback = true;
      }
    } catch {
      // Fallback to baseline reference gas price
      isFallback = true;
    }
    const feeMist = refGas * BigInt(1_500); // ~1.5k computation units for simple transfer
    const safeMin = feeMist > DEFAULT_GAS_BUDGET_UNITS ? feeMist : DEFAULT_GAS_BUDGET_UNITS;
    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: safeMin.toString(),
      estimatedFeeFormatted: formatUnits(safeMin, config.nativeDecimals, 4, 8),
      isFallback,
      note: isFallback
        ? `Fallback gas estimate (${refGas.toString()} MIST baseline; RPC unavailable).`
        : `Live referenceGasPrice (${refGas.toString()} MIST) conservative transfer buffer.`,
    };
  },

  async getTxStatus(config, txHash): Promise<ChainTxStatusResult> {
    const cleaned = txHash.trim();
    if (!SUI_DIGEST_RE.test(cleaned)) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "unknown",
        confirmations: null,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Invalid Sui transaction digest format.",
      };
    }

    const { result } = await suiRpcCall<{
      effects?: { status?: { status?: string; error?: string } };
      checkpoint?: string;
    }>(config.rpcUrls, "sui_getTransactionBlock", [
      cleaned,
      { showEffects: true },
    ]);

    const status = result?.effects?.status?.status;
    if (status === "success") {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "confirmed",
        confirmations: 1,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: result.checkpoint
          ? `Finalized at Sui checkpoint ${result.checkpoint}.`
          : "Finalized on Sui.",
      };
    }
    if (status === "failure") {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "failed",
        confirmations: 1,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: result?.effects?.status?.error || "Transaction failed on Sui.",
      };
    }
    return {
      chainId: config.chainId,
      txHash: cleaned,
      status: "unknown",
      confirmations: null,
      explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
      detail: "Digest not found or effects unavailable.",
    };
  },

  getExplorerAddressUrl(config: ChainConfig, address: string) {
    const net = config.environment === "testnet" ? "testnet" : "mainnet";
    return `${config.explorerUrl}/${net}/account/${encodeURIComponent(address)}`;
  },

  getExplorerTxUrl(config: ChainConfig, txHash: string) {
    const net = config.environment === "testnet" ? "testnet" : "mainnet";
    return `${config.explorerUrl}/${net}/tx/${encodeURIComponent(txHash)}`;
  },
};
