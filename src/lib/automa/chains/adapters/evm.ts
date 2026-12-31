import { formatUnits } from "../../money";
import type {
  ChainAdapter,
  ChainBalanceResult,
  ChainTxStatusResult,
  FeeEstimateResult,
} from "../types";

const EVM_ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const EVM_TX_RE = /^0x[0-9a-fA-F]{64}$/;
const ERC20_BALANCE_OF_SELECTOR = "0x70a08231";
const NATIVE_TRANSFER_GAS = BigInt(21_000);
const ERC20_TRANSFER_GAS = BigInt(65_000);

const EVM_HEX_QTY_RE = /^0x[0-9a-fA-F]+$/;

function parseHexBigInt(raw: unknown, fallback = BigInt(0)): bigint {
  if (typeof raw !== "string" || !EVM_HEX_QTY_RE.test(raw)) return fallback;
  return BigInt(raw);
}

async function evmRpcCall<T>(
  urls: string[],
  method: string,
  params: unknown[],
): Promise<{ result: T; rpcSource: string }> {
  let lastError = "No RPC endpoint configured.";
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
  throw new Error(`EVM RPC failed (${method}): ${lastError}`);
}

export const evmChainAdapter: ChainAdapter = {
  family: "evm",

  validateAddress(_config, address) {
    return EVM_ADDRESS_RE.test(address.trim());
  },

  normalizeAddress(_config, address) {
    return address.trim();
  },

  async getBalance(config, address, asset): Promise<ChainBalanceResult> {
    const normalized = this.normalizeAddress(config, address);
    let rawHex = "0x0";
    let rpcSource = config.rpcUrls[0] ?? "evm-rpc";

    if (asset.isNative) {
      const out = await evmRpcCall<string>(config.rpcUrls, "eth_getBalance", [
        normalized,
        "latest",
      ]);
      rawHex = out.result || "0x0";
      rpcSource = out.rpcSource;
    } else {
      if (!asset.contractAddress) {
        throw new Error(`Asset ${asset.symbol} is missing a pinned contractAddress.`);
      }
      const paddedAddr = normalized.toLowerCase().replace(/^0x/, "").padStart(64, "0");
      const data = `${ERC20_BALANCE_OF_SELECTOR}${paddedAddr}`;
      const out = await evmRpcCall<string>(config.rpcUrls, "eth_call", [
        { to: asset.contractAddress, data },
        "latest",
      ]);
      rawHex = out.result && out.result !== "0x" ? out.result : "0x0";
      rpcSource = out.rpcSource;
    }

    const amountBigInt = parseHexBigInt(rawHex);
    return {
      chainId: config.chainId,
      address: normalized,
      assetId: asset.assetId,
      symbol: asset.symbol,
      decimals: asset.decimals,
      amountRaw: amountBigInt.toString(),
      amountFormatted: formatUnits(amountBigInt, asset.decimals, 2, 6),
      exists: amountBigInt > BigInt(0),
      rpcSource,
      explorerAddressUrl: this.getExplorerAddressUrl(config, normalized),
    };
  },

  async estimateFee(config, asset): Promise<FeeEstimateResult> {
    const { result: gasPriceHex } = await evmRpcCall<string>(
      config.rpcUrls,
      "eth_gasPrice",
      [],
    );
    const gasPrice = parseHexBigInt(gasPriceHex);
    const gasLimit = asset.isNative ? NATIVE_TRANSFER_GAS : ERC20_TRANSFER_GAS;
    // Conservative 1.25x buffer for base-fee fluctuation on EIP-1559 networks
    const bufferedFee = (gasPrice * gasLimit * BigInt(125)) / BigInt(100);
    return {
      chainId: config.chainId,
      assetSymbol: config.nativeSymbol,
      decimals: config.nativeDecimals,
      estimatedFeeRaw: bufferedFee.toString(),
      estimatedFeeFormatted: formatUnits(bufferedFee, config.nativeDecimals, 4, 10),
      note: asset.isNative
        ? "Live eth_gasPrice × 21,000 gas (1.25× buffer)."
        : `Live eth_gasPrice × 65,000 gas for ERC-20 ${asset.symbol} (paid in ${config.nativeSymbol}).`,
    };
  },

  async getTxStatus(config, txHash): Promise<ChainTxStatusResult> {
    const cleaned = txHash.trim();
    if (!EVM_TX_RE.test(cleaned)) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "unknown",
        confirmations: null,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Invalid EVM transaction hash format.",
      };
    }

    const [{ result: receipt }, { result: latestHex }] = await Promise.all([
      evmRpcCall<{ status?: string; blockNumber?: string } | null>(
        config.rpcUrls,
        "eth_getTransactionReceipt",
        [cleaned],
      ),
      evmRpcCall<string>(config.rpcUrls, "eth_blockNumber", []),
    ]);

    if (!receipt) {
      return {
        chainId: config.chainId,
        txHash: cleaned,
        status: "pending",
        confirmations: 0,
        explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
        detail: "Transaction not yet included in a mined block.",
      };
    }

    const latestBlock = parseHexBigInt(latestHex);
    const txBlock = parseHexBigInt(receipt.blockNumber);
    const confirmations =
      txBlock > BigInt(0) && latestBlock >= txBlock
        ? Number(latestBlock - txBlock + BigInt(1))
        : 0;
    const failed = receipt.status === "0x0";
    const requiredConf = config.finalityConfirmations ?? 2;

    return {
      chainId: config.chainId,
      txHash: cleaned,
      status: failed
        ? "failed"
        : confirmations >= requiredConf
          ? "confirmed"
          : "pending",
      confirmations,
      explorerTxUrl: this.getExplorerTxUrl(config, cleaned),
      detail: failed
        ? "Transaction reverted on-chain."
        : `Mined with ${confirmations} confirmation${confirmations === 1 ? "" : "s"} (threshold: ${requiredConf}).`,
    };
  },

  getExplorerAddressUrl(config, address) {
    return `${config.explorerUrl}/address/${encodeURIComponent(address)}`;
  },

  getExplorerTxUrl(config, txHash) {
    return `${config.explorerUrl}/tx/${encodeURIComponent(txHash)}`;
  },
};
