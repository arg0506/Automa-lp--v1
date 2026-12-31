export type ChainFamily = "near" | "evm" | "svm" | "utxo" | "move";

export type ChainEnvironment = "testnet" | "mainnet";

/**
 * Standard CAIP-2 style chain identifiers supported by Automa.
 */
export type ChainId =
  | "near:testnet"
  | "near:mainnet"
  | "eip155:84532"
  | "eip155:8453"
  | "eip155:11155111"
  | "eip155:1"
  | "eip155:42161"
  | "eip155:10"
  | "eip155:137"
  | "solana:devnet"
  | "solana:mainnet"
  | "bip122:000000000019d6689c085ae165831e93"
  | "bip122:00000000da84f2bafbbc53dee25a72ae"
  | "sui:mainnet"
  | "sui:testnet";

export interface AssetConfig {
  /** CAIP-19 inspired unique asset ID (never match by ticker symbol alone). */
  assetId: string;
  symbol: string;
  name: string;
  decimals: number;
  isNative: boolean;
  /** Exact contract / mint address for non-native tokens (prevents token spoofing). */
  contractAddress: string | null;
}

export interface ChainCapabilities {
  validateAddress: boolean;
  readNativeBalance: boolean;
  readTokenBalance: boolean;
  estimateFee: boolean;
  txStatus: boolean;
  /** True when Automa can sign & broadcast directly via server/browser wallet today. */
  directSigning: boolean;
  /** True when chain family is compatible with NEAR Chain Signatures MPC derivation. */
  chainSignaturesCompatible: boolean;
}

export interface ChainConfig {
  chainId: ChainId;
  family: ChainFamily;
  environment: ChainEnvironment;
  name: string;
  shortName: string;
  nativeSymbol: string;
  nativeDecimals: number;
  explorerUrl: string;
  faucetUrl: string | null;
  rpcUrls: string[];
  finalityLabel: string;
  finalityConfirmations?: number;
  assets: AssetConfig[];
  capabilities: ChainCapabilities;
  enabled: boolean;
  disabledReason: string | null;
}

export interface ChainBalanceResult {
  chainId: ChainId;
  address: string;
  assetId: string;
  symbol: string;
  decimals: number;
  amountRaw: string;
  amountFormatted: string;
  exists: boolean;
  rpcSource: string;
  explorerAddressUrl: string;
}

export interface FeeEstimateResult {
  chainId: ChainId;
  assetSymbol: string;
  decimals: number;
  estimatedFeeRaw: string;
  estimatedFeeFormatted: string;
  note: string;
  isFallback?: boolean;
}

export interface ChainTxStatusResult {
  chainId: ChainId;
  txHash: string;
  status: "confirmed" | "pending" | "failed" | "unknown";
  confirmations: number | null;
  explorerTxUrl: string;
  detail: string;
}

export interface ChainAdapter {
  readonly family: ChainFamily;
  validateAddress(config: ChainConfig, address: string): boolean;
  normalizeAddress(config: ChainConfig, address: string): string;
  getBalance(
    config: ChainConfig,
    address: string,
    asset: AssetConfig,
  ): Promise<ChainBalanceResult>;
  estimateFee(
    config: ChainConfig,
    asset: AssetConfig,
  ): Promise<FeeEstimateResult>;
  getTxStatus(
    config: ChainConfig,
    txHash: string,
  ): Promise<ChainTxStatusResult>;
  getExplorerAddressUrl(config: ChainConfig, address: string): string;
  getExplorerTxUrl(config: ChainConfig, txHash: string): string;
}

export interface ChainDirectoryItem {
  chainId: ChainId;
  family: ChainFamily;
  environment: ChainEnvironment;
  name: string;
  shortName: string;
  nativeSymbol: string;
  nativeDecimals: number;
  explorerUrl: string;
  faucetUrl: string | null;
  finalityLabel: string;
  assets: AssetConfig[];
  capabilities: ChainCapabilities;
  enabled: boolean;
  disabledReason: string | null;
}
