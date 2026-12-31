import { createHash } from "node:crypto";
import { getChainConfig } from "./registry";
import type { ChainFamily, ChainId } from "./types";

/**
 * Official NEAR Chain Signatures MPC contracts:
 *   Mainnet: v1.signer
 *   Testnet: v1.signer-prod.testnet
 *
 * domain_id mapping:
 *   0 -> Secp256k1 (ECDSA) for EVM chains (Ethereum, Base, Arbitrum, etc.) & Bitcoin
 *   1 -> Ed25519 (FROST EdDSA) for Solana, NEAR, Sui
 */
export function getMpcContractId(environment: "testnet" | "mainnet"): string {
  return environment === "mainnet" ? "v1.signer" : "v1.signer-prod.testnet";
}

export function getMpcDomainForFamily(family: ChainFamily): {
  domainId: 0 | 1;
  curve: "secp256k1" | "ed25519";
  scheme: "ECDSA" | "EdDSA (FROST)";
} {
  if (family === "evm" || family === "utxo") {
    return { domainId: 0, curve: "secp256k1", scheme: "ECDSA" };
  }
  return { domainId: 1, curve: "ed25519", scheme: "EdDSA (FROST)" };
}

function hashSegment(value: string, length: number): string {
  return createHash("sha256").update(value, "utf8").digest("hex").slice(0, length);
}

/**
 * Collision-resistant derivation path using full SHA-256 hashing of userId and
 * agentSlug instead of lossy character stripping or UUID truncation.
 */
export function deriveMpcPath(params: {
  userId: string;
  agentSlug: string;
  chainId: ChainId;
  keyVersion?: number;
}): string {
  const userHash = hashSegment(params.userId, 24);
  const agentHash = hashSegment(params.agentSlug, 24);
  const safeChain = params.chainId.replace(/:/g, "-");
  const version =
    typeof params.keyVersion === "number" &&
    Number.isSafeInteger(params.keyVersion) &&
    params.keyVersion >= 1 &&
    params.keyVersion <= 1000
      ? params.keyVersion
      : 1;
  return `automa/${userHash}/${agentHash}/${safeChain}/v${version}`;
}

export interface MpcSignIntentPreview {
  readyToBroadcast: false;
  dryRunOnly: true;
  blockReason: string;
  mpcContractId: string;
  nearEnvironment: "testnet" | "mainnet";
  targetChainId: ChainId;
  targetChainName: string;
  derivationPath: string;
  domainId: 0 | 1;
  curve: "secp256k1" | "ed25519";
  scheme: "ECDSA" | "EdDSA (FROST)";
  payloadDigestHex: string;
  payloadBytesCount: number;
  nearCallPreview: {
    contractId: string;
    methodName: "sign";
    args: {
      request: {
        payload_v2: { Ecdsa: string } | { Eddsa: string };
        path: string;
        domain_id: 0 | 1;
      };
    };
    attachedDepositYocto: string;
    gas: string;
  };
  requiredEnvVars: string[];
}

/**
 * Prepares a deterministic, unsigned NEAR Chain Signatures (`v1.signer`) `payload_v2`
 * dry-run preview. ALWAYS sets `readyToBroadcast: false` until per-chain unsigned
 * transaction serializers/sighashes and MPC broadcast + signature recovery are wired.
 */
export function prepareMpcSignIntent(params: {
  userId: string;
  agentSlug: string;
  chainId: string;
  unsignedTxPayload: string;
  keyVersion?: number;
}): MpcSignIntentPreview {
  const config = getChainConfig(params.chainId);
  if (!config) {
    throw new Error(`Unsupported target chainId: ${params.chainId}`);
  }

  const nearEnv: "testnet" | "mainnet" =
    config.environment === "mainnet" ? "mainnet" : "testnet";
  const mpcContractId = getMpcContractId(nearEnv);
  const domain = getMpcDomainForFamily(config.family);
  const derivationPath = deriveMpcPath({
    userId: params.userId,
    agentSlug: params.agentSlug,
    chainId: config.chainId,
    keyVersion: params.keyVersion,
  });

  // Preview digest only — NOT a broadcastable chain sighash (EVM keccak256, BTC BIP-143/341, etc.)
  const digest = createHash("sha256")
    .update(params.unsignedTxPayload, "utf8")
    .digest();
  const digestHex = digest.toString("hex");
  const payloadV2 =
    domain.domainId === 0 ? { Ecdsa: digestHex } : { Eddsa: digestHex };

  return {
    readyToBroadcast: false,
    dryRunOnly: true,
    blockReason:
      "Dry-run preview only. Live MPC broadcast requires per-chain transaction serialization (EVM RLP/keccak256, BTC BIP-143/341, Solana/Sui message bytes) and v1.signer signature assembly.",
    mpcContractId,
    nearEnvironment: nearEnv,
    targetChainId: config.chainId,
    targetChainName: config.name,
    derivationPath,
    domainId: domain.domainId,
    curve: domain.curve,
    scheme: domain.scheme,
    payloadDigestHex: `0x${digestHex}`,
    payloadBytesCount: digest.length,
    nearCallPreview: {
      contractId: mpcContractId,
      methodName: "sign",
      args: {
        request: {
          payload_v2: payloadV2,
          path: derivationPath,
          domain_id: domain.domainId,
        },
      },
      // 300 TGas baseline for NEAR Chain Signatures yield/resume MPC calls
      attachedDepositYocto: "1",
      gas: "300000000000000",
    },
    requiredEnvVars: [
      "AUTOMA_MPC_SIGNER_ACCOUNT_ID",
      "AUTOMA_MPC_SIGNER_PRIVATE_KEY",
      ...(nearEnv === "mainnet" ? ["AUTOMA_ENABLE_MAINNET=true"] : []),
    ],
  };
}
