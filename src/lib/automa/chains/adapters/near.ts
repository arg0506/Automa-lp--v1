import { formatUnits } from "../../money";
import {
  fetchOnChainAccountState,
  getExplorerAccountUrl,
  getExplorerTxUrl,
  isValidNearAccountId,
  verifyNearTransaction,
} from "../../near";
import { ESTIMATED_TRANSFER_FEE_YOCTO, type NearNetwork } from "../../types";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainConfig,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "../types";

function toNearNetwork(config: ChainConfig): NearNetwork {
  return config.environment === "mainnet" ? "mainnet" : "testnet";
}

export const nearChainAdapter: ChainAdapter = {
  family: "near",

  validateAddress(_config, address) {
    return isValidNearAccountId(address);
  },

  normalizeAddress(_config, address) {
    return address.trim().toLowerCase();
  },

  async getBalance(config, address, asset): Promise<ChainBalanceResult> {
    const normalized = this.normalizeAddress(config, address);
    const network = toNearNetwork(config);
    const state = await fetchOnChainAccountState(normalized, network);
    let rpcSource = "near-rpc";
    try {
      if (config.rpcUrls[0]) rpcSource = new URL(config.rpcUrls[0]).hostname;
    } catch {
      rpcSource = "near-rpc";
    }
    return {
      chainId: config.chainId,
      address: normalized,
      assetId: asset.assetId,
      symbol: asset.symbol,
      decimals: asset.decimals,
      amountRaw: state.amountYocto,
      amountFormatted: formatUnits(state.amountYocto, asset.decimals, 2, 6),
      exists: state.exists,
      rpcSource,
      explorerAddressUrl: getExplorerAccountUrl(normalized, network),
    };
  },

  async estimateFee(config, asset): Promise<FeeEstimateResult> {
    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: ESTIMATED_TRANSFER_FEE_YOCTO,
      estimatedFeeFormatted: formatUnits(
        ESTIMATED_TRANSFER_FEE_YOCTO,
        config.nativeDecimals,
        4,
        6,
      ),
      note: `Conservative transfer buffer for ${asset.symbol} on ${config.name}.`,
    };
  },

  async getTxStatus(config, txHash): Promise<ChainTxStatusResult> {
    const cleaned = txHash.trim();
    const network = toNearNetwork(config);
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,50}$/.test(cleaned)) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "unknown",
        confirmations: null,
        explorerTxUrl: getExplorerTxUrl(cleaned, network),
        detail: "Invalid NEAR base58 transaction hash format.",
      };
    }
    const check = await verifyNearTransaction(cleaned, "system", network);
    const mapped: ChainTxStatusResult["status"] =
      check.state === "confirmed"
        ? "confirmed"
        : check.state === "failed"
          ? "failed"
          : check.state === "unknown"
            ? "unknown"
            : "pending";
    return {
      chainId: config.chainId,
      txHash: cleaned,
      status: mapped,
      confirmations: mapped === "confirmed" ? 1 : mapped === "unknown" ? null : 0,
      explorerTxUrl: getExplorerTxUrl(cleaned, network),
      detail:
        check.errorMessage ||
        (mapped === "confirmed"
          ? "Finalized on NEAR."
          : mapped === "unknown"
            ? "Unable to verify status right now (RPC error)."
            : "Transaction pending finality on NEAR."),
    };
  },

  getExplorerAddressUrl(config, address) {
    return getExplorerAccountUrl(address, toNearNetwork(config));
  },

  getExplorerTxUrl(config, txHash) {
    return getExplorerTxUrl(txHash, toNearNetwork(config));
  },
};
