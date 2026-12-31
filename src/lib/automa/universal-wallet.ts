"use client";

import type { ChainFamily, ChainId } from "./chains/types";
import {
  connectWithMeteorWallet,
  signMessageWithMeteorWallet,
} from "./meteor";

export type WalletConnectorId = "meteor" | "evm" | "solana" | "bitcoin" | "sui";

export interface ConnectedWalletResult {
  connector: WalletConnectorId;
  providerLabel: string;
  chainId: ChainId;
  family: ChainFamily;
  address: string;
  publicKey?: string;
}

export interface DetectedWallets {
  meteor: boolean;
  evm: boolean;
  evmLabel: string;
  solana: boolean;
  solanaLabel: string;
  bitcoin: boolean;
  sui: boolean;
}

interface Eip1193Provider {
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  isRabby?: boolean;
  isBraveWallet?: boolean;
  isRainbow?: boolean;
  request(args: { method: string; params?: unknown[] }): Promise<unknown>;
}

interface SolanaProvider {
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  connect(): Promise<{ publicKey?: { toString(): string } }>;
  signMessage?(
    message: Uint8Array,
    encoding?: string,
  ): Promise<{ signature?: Uint8Array } | Uint8Array>;
}

interface UnisatProvider {
  requestAccounts(): Promise<string[]>;
  signMessage?(message: string): Promise<string>;
}

interface SuiWindowProvider {
  requestPermissions?(): Promise<boolean>;
  getAccounts?(): Promise<Array<{ address?: string; publicKey?: Uint8Array | string } | string>>;
  signPersonalMessage?(input: { message: Uint8Array }): Promise<{ signature: string; bytes?: string }>;
}

function getWindowAny(): Record<string, unknown> | null {
  if (typeof window === "undefined") return null;
  return window as unknown as Record<string, unknown>;
}

function getEvmProvider(): Eip1193Provider | null {
  const w = getWindowAny();
  if (!w) return null;
  const eth = w.ethereum as Eip1193Provider | undefined;
  return eth && typeof eth.request === "function" ? eth : null;
}

function getSolanaProvider(): { provider: SolanaProvider; label: string } | null {
  const w = getWindowAny();
  if (!w) return null;
  const phantom = (w.phantom as { solana?: SolanaProvider } | undefined)?.solana;
  if (phantom?.connect) return { provider: phantom, label: "Phantom" };
  const solflare = w.solflare as SolanaProvider | undefined;
  if (solflare?.connect) return { provider: solflare, label: "Solflare" };
  const backpack = (w.backpack as { solana?: SolanaProvider } | undefined)?.solana;
  if (backpack?.connect) return { provider: backpack, label: "Backpack" };
  const generic = w.solana as SolanaProvider | undefined;
  if (generic?.connect) {
    const label = generic.isPhantom
      ? "Phantom"
      : generic.isSolflare
        ? "Solflare"
        : generic.isBackpack
          ? "Backpack"
          : "Solana Wallet";
    return { provider: generic, label };
  }
  return null;
}

function getUnisatProvider(): UnisatProvider | null {
  const w = getWindowAny();
  if (!w) return null;
  const u = w.unisat as UnisatProvider | undefined;
  return u && typeof u.requestAccounts === "function" ? u : null;
}

function getSuiProvider(): SuiWindowProvider | null {
  const w = getWindowAny();
  if (!w) return null;
  const s = w.suiWallet as SuiWindowProvider | undefined;
  return s && (typeof s.getAccounts === "function" || typeof s.requestPermissions === "function")
    ? s
    : null;
}

export function detectInstalledWallets(): DetectedWallets {
  const evm = getEvmProvider();
  const evmLabel = evm
    ? evm.isRabby
      ? "Rabby"
      : evm.isCoinbaseWallet
        ? "Coinbase Wallet"
        : evm.isRainbow
          ? "Rainbow"
          : evm.isBraveWallet
            ? "Brave Wallet"
            : evm.isMetaMask
              ? "MetaMask"
              : "Browser Wallet"
    : "MetaMask / EVM";

  const sol = getSolanaProvider();

  return {
    meteor: true, // @meteorwallet/sdk always works via Web, Extension, or Mobile
    evm: Boolean(evm),
    evmLabel,
    solana: Boolean(sol),
    solanaLabel: sol?.label ?? "Phantom / Solflare",
    bitcoin: Boolean(getUnisatProvider()),
    sui: Boolean(getSuiProvider()),
  };
}

function evmChainHexToCaip2(hex: string): ChainId {
  const parsed = Number.parseInt(hex, 16);
  switch (parsed) {
    case 1:
      return "eip155:1";
    case 8453:
      return "eip155:8453";
    case 84532:
      return "eip155:84532";
    case 11155111:
      return "eip155:11155111";
    case 42161:
      return "eip155:42161";
    case 10:
      return "eip155:10";
    case 137:
      return "eip155:137";
    default:
      return "eip155:8453";
  }
}

export async function connectUniversalWallet(
  connector: WalletConnectorId,
  options: { nearNetwork?: "testnet" | "mainnet"; preferredEvmChainId?: ChainId } = {},
): Promise<ConnectedWalletResult> {
  if (connector === "meteor") {
    const net = options.nearNetwork ?? "testnet";
    const res = await connectWithMeteorWallet(net);
    return {
      connector: "meteor",
      providerLabel: "Meteor Wallet",
      chainId: net === "mainnet" ? "near:mainnet" : "near:testnet",
      family: "near",
      address: res.accountId,
      publicKey: res.publicKey,
    };
  }

  if (connector === "evm") {
    const eth = getEvmProvider();
    if (!eth) {
      throw new Error(
        "No EVM wallet detected. Install MetaMask, Coinbase Wallet, Rabby, or Rainbow — or connect by address.",
      );
    }
    const accounts = (await eth.request({
      method: "eth_requestAccounts",
    })) as string[];
    const address = accounts?.[0];
    if (!address) throw new Error("No EVM account returned by wallet.");

    let chainId: ChainId = options.preferredEvmChainId ?? "eip155:8453";
    try {
      const hex = (await eth.request({ method: "eth_chainId" })) as string;
      if (typeof hex === "string" && hex.startsWith("0x")) {
        chainId = evmChainHexToCaip2(hex);
      }
    } catch {
      // Fallback to preferred chain
    }

    const detected = detectInstalledWallets();
    return {
      connector: "evm",
      providerLabel: detected.evmLabel,
      chainId,
      family: "evm",
      address,
    };
  }

  if (connector === "solana") {
    const sol = getSolanaProvider();
    if (!sol) {
      throw new Error(
        "No Solana wallet detected. Install Phantom, Solflare, or Backpack — or connect by address.",
      );
    }
    const resp = await sol.provider.connect();
    const address = resp?.publicKey?.toString();
    if (!address) throw new Error("Solana wallet did not return a public key.");
    return {
      connector: "solana",
      providerLabel: sol.label,
      chainId: "solana:mainnet",
      family: "svm",
      address,
      publicKey: address,
    };
  }

  if (connector === "bitcoin") {
    const unisat = getUnisatProvider();
    if (!unisat) {
      throw new Error(
        "No Bitcoin wallet extension detected. Install Unisat — or connect any BTC address directly.",
      );
    }
    const accounts = await unisat.requestAccounts();
    const address = accounts?.[0];
    if (!address) throw new Error("No Bitcoin address returned by Unisat.");
    const isTestnet = address.startsWith("tb1") || /^[mn2]/.test(address);
    return {
      connector: "bitcoin",
      providerLabel: "Unisat",
      chainId: isTestnet
        ? "bip122:00000000da84f2bafbbc53dee25a72ae"
        : "bip122:000000000019d6689c085ae165831e93",
      family: "utxo",
      address,
    };
  }

  // Sui
  const sui = getSuiProvider();
  if (!sui) {
    throw new Error(
      "No Sui wallet extension detected. Install Sui Wallet — or connect any 0x Sui address directly.",
    );
  }
  if (typeof sui.requestPermissions === "function") {
    await sui.requestPermissions();
  }
  const accounts = (await sui.getAccounts?.()) ?? [];
  const first = accounts[0];
  const address = typeof first === "string" ? first : first?.address;
  const rawPub =
    typeof first === "object" && first && first.publicKey
      ? typeof first.publicKey === "string"
        ? first.publicKey
        : bytesToHex(first.publicKey)
      : undefined;
  if (!address) throw new Error("No Sui account returned by wallet.");
  return {
    connector: "sui",
    providerLabel: "Sui Wallet",
    chainId: "sui:mainnet",
    family: "move",
    address,
    publicKey: rawPub,
  };
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/**
 * Requests a real wallet signature over the server-issued sign-in challenge
 * across ALL 5 families: NEAR (NEP-413), EVM (EIP-191), Solana (Ed25519),
 * Bitcoin (BIP-137), and Sui (PersonalMessage Ed25519).
 */
export async function signChallengeWithWallet(
  wallet: ConnectedWalletResult,
  message: string,
  meta: { nonceHex: string; recipient: string },
): Promise<{ signature: string; publicKey?: string } | null> {
  if (wallet.connector === "meteor") {
    const net = wallet.chainId === "near:mainnet" ? "mainnet" : "testnet";
    const signed = await signMessageWithMeteorWallet({
      accountId: wallet.address,
      network: net,
      message,
      recipient: meta.recipient,
      nonceHex: meta.nonceHex,
    });
    return { signature: signed.signature, publicKey: signed.publicKey };
  }

  if (wallet.connector === "evm") {
    const eth = getEvmProvider();
    if (!eth) return null;
    const msgHex = `0x${bytesToHex(new TextEncoder().encode(message))}`;
    const sig = (await eth.request({
      method: "personal_sign",
      params: [msgHex, wallet.address],
    })) as string;
    return typeof sig === "string" ? { signature: sig } : null;
  }

  if (wallet.connector === "solana") {
    const sol = getSolanaProvider();
    if (!sol?.provider.signMessage) return null;
    const encoded = new TextEncoder().encode(message);
    const out = await sol.provider.signMessage(encoded, "utf8");
    const sigBytes = out instanceof Uint8Array ? out : out?.signature;
    return sigBytes ? { signature: bytesToHex(sigBytes) } : null;
  }

  if (wallet.connector === "bitcoin") {
    const unisat = getUnisatProvider();
    if (!unisat?.signMessage) return null;
    const sig = await unisat.signMessage(message);
    return typeof sig === "string" ? { signature: sig } : null;
  }

  if (wallet.connector === "sui") {
    const sui = getSuiProvider();
    if (!sui?.signPersonalMessage) return null;
    const encoded = new TextEncoder().encode(message);
    const signed = await sui.signPersonalMessage({ message: encoded });
    if (!signed?.signature) return null;
    return { signature: signed.signature, publicKey: wallet.publicKey };
  }

  return null;
}

/**
 * Full end-to-end wallet sign-in flow: connect -> request nonce -> sign -> verify session.
 * Always requires a real cryptographic signature; refuses unsigned sign-in attempts.
 */
export async function authenticateWithWallet(
  wallet: ConnectedWalletResult,
): Promise<{ user: { id: string; email: string; name: string; createdAt: string } }> {
  const nonceRes = await fetch("/api/v1/auth/wallet/nonce", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chainId: wallet.chainId,
      address: wallet.address,
    }),
  });
  const nonceJson = (await nonceRes.json()) as {
    nonce?: string;
    recipient?: string;
    message?: string;
    error?: string;
  };
  if (!nonceRes.ok || !nonceJson.nonce || !nonceJson.message) {
    throw new Error(nonceJson.error || "Could not create sign-in challenge.");
  }

  let signed: { signature: string; publicKey?: string } | null = null;
  try {
    signed = await signChallengeWithWallet(wallet, nonceJson.message, {
      nonceHex: nonceJson.nonce,
      recipient: nonceJson.recipient || "automa",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/reject|cancel|denied/i.test(msg)) {
      throw new Error("Signature request was cancelled.");
    }
    throw err;
  }

  if (!signed?.signature) {
    throw new Error(
      `${wallet.providerLabel} did not return a verifiable signature. Check that your wallet extension supports message signing.`,
    );
  }

  const verifyRes = await fetch("/api/v1/auth/wallet/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      nonce: nonceJson.nonce,
      chainId: wallet.chainId,
      address: wallet.address,
      providerLabel: wallet.providerLabel,
      signature: signed.signature,
      publicKey: signed.publicKey ?? wallet.publicKey,
    }),
  });
  const verifyJson = (await verifyRes.json()) as {
    user?: { id: string; email: string; name: string; createdAt: string };
    error?: string;
  };
  if (!verifyRes.ok || !verifyJson.user) {
    throw new Error(verifyJson.error || "Wallet sign-in failed.");
  }
  return { user: verifyJson.user };
}
