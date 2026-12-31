import { evmChainAdapter } from "./adapters/evm";
import { nearChainAdapter } from "./adapters/near";
import { solanaChainAdapter } from "./adapters/solana";
import { suiChainAdapter } from "./adapters/sui";
import { utxoChainAdapter } from "./adapters/utxo";
import {
  buildChainRegistry,
  getChainConfig,
  listChainDirectory,
  resolveChainAsset,
} from "./registry";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainFamily,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "./types";

const ADAPTERS: Record<ChainFamily, ChainAdapter> = {
  near: nearChainAdapter,
  evm: evmChainAdapter,
  svm: solanaChainAdapter,
  utxo: utxoChainAdapter,
  move: suiChainAdapter,
};

export function getChainAdapter(family: ChainFamily): ChainAdapter {
  return ADAPTERS[family];
}

export async function inspectMultiChainAccount(params: {
  chainId: string;
  address: string;
  assetIdOrSymbol?: string;
}): Promise<{
  chain: ReturnType<typeof listChainDirectory>[number];
  addressValid: boolean;
  balance: ChainBalanceResult | null;
  fee: FeeEstimateResult | null;
  error: string | null;
}> {
  const config = getChainConfig(params.chainId);
  if (!config) {
    throw new Error(`Unsupported chain ID: ${params.chainId}`);
  }
  const adapter = getChainAdapter(config.family);
  const directoryItem = listChainDirectory().find((c) => c.chainId === config.chainId)!;
  const cleanedAddress = params.address.trim();

  if (!adapter.validateAddress(config, cleanedAddress)) {
    return {
      chain: directoryItem,
      addressValid: false,
      balance: null,
      fee: null,
      error: `Invalid ${config.family.toUpperCase()} address format for ${config.name}.`,
    };
  }

  const asset = resolveChainAsset(config, params.assetIdOrSymbol);
  if (!asset) {
    throw new Error(
      `Unsupported asset "${params.assetIdOrSymbol}" on ${config.name}.`,
    );
  }

  const [balance, fee] = await Promise.all([
    adapter.getBalance(config, cleanedAddress, asset),
    adapter.estimateFee(config, asset),
  ]);

  return {
    chain: directoryItem,
    addressValid: true,
    balance,
    fee,
    error: null,
  };
}

export async function checkMultiChainTx(
  chainId: string,
  txHash: string,
): Promise<ChainTxStatusResult> {
  const config = getChainConfig(chainId);
  if (!config) {
    throw new Error(`Unsupported chain ID: ${chainId}`);
  }
  return getChainAdapter(config.family).getTxStatus(config, txHash);
}

export {
  buildChainRegistry,
  getChainConfig,
  listChainDirectory,
  resolveChainAsset,
};
export * from "./types";
export * from "./oracle";
export * from "./budget";
export * from "./mpc";
