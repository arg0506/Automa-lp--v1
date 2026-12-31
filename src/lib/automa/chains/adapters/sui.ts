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

/**
 * Calls Sui's official GraphQL endpoint (JSON-RPC on public fullnodes was deprecated).
 */
async function suiGraphqlCall<T>(
  urls: string[],
  query: string,
  variables: Record<string, unknown> = {},
): Promise<{ data: T; rpcSource: string }> {
  let lastError = "No Sui GraphQL endpoint configured.";
  for (const url of urls) {
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query, variables }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!res.ok) {
        lastError = `Upstream HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as {
        data?: T;
        errors?: Array<{ message?: string }>;
      };
      if (json.errors && json.errors.length > 0) {
        lastError = "Upstream Sui GraphQL returned an error.";
        continue;
      }
      if (!json.data) {
        lastError = "Malformed Sui GraphQL response (missing data).";
        continue;
      }
      return { data: json.data, rpcSource: new URL(url).hostname };
    } catch {
      lastError = "Sui GraphQL request failed or timed out.";
    }
  }
  throw new Error(`Sui GraphQL failed: ${lastError}`);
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

    const { data, rpcSource } = await suiGraphqlCall<{
      address?: {
        balance?: { totalBalance?: string | null } | null;
      } | null;
    }>(
      config.rpcUrls,
      `query ($addr: SuiAddress!, $coinType: String!) {
        address(address: $addr) {
          balance(coinType: $coinType) {
            totalBalance
          }
        }
      }`,
      { addr: normalized, coinType },
    );

    const rawTotal = data.address?.balance?.totalBalance;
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
      const { data } = await suiGraphqlCall<{
        epoch?: { referenceGasPrice?: string | null } | null;
      }>(config.rpcUrls, `query { epoch { referenceGasPrice } }`);
      const rawPrice = data.epoch?.referenceGasPrice;
      if (typeof rawPrice === "string" && /^\d+$/.test(rawPrice)) {
        refGas = BigInt(rawPrice);
      } else {
        isFallback = true;
      }
    } catch {
      isFallback = true;
    }

    const feeMist = refGas * BigInt(1_500);
    const safeMin =
      feeMist > DEFAULT_GAS_BUDGET_UNITS ? feeMist : DEFAULT_GAS_BUDGET_UNITS;
    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: safeMin.toString(),
      estimatedFeeFormatted: formatUnits(safeMin, config.nativeDecimals, 4, 8),
      isFallback,
      note: isFallback
        ? `Fallback gas estimate (${refGas.toString()} MIST baseline; GraphQL unavailable).`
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

    const { data } = await suiGraphqlCall<{
      transaction?: {
        digest?: string;
        effects?: {
          status?: string | null;
          checkpoint?: { sequenceNumber?: number | null } | null;
        } | null;
      } | null;
    }>(
      config.rpcUrls,
      `query ($digest: String!) {
        transaction(digest: $digest) {
          digest
          effects {
            status
            checkpoint {
              sequenceNumber
            }
          }
        }
      }`,
      { digest: cleaned },
    );

    const status = data.transaction?.effects?.status?.toUpperCase();
    const checkpoint = data.transaction?.effects?.checkpoint?.sequenceNumber;
    if (status === "SUCCESS") {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "confirmed",
        confirmations: 1,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail:
          checkpoint !== undefined && checkpoint !== null
            ? `Finalized at Sui checkpoint ${checkpoint}.`
            : "Finalized on Sui.",
      };
    }
    if (status === "FAILURE") {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "failed",
        confirmations: 1,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Transaction failed on Sui.",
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
