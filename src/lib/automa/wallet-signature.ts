import { timingSafeEqual } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import bs58 from "bs58";
import type { ChainFamily } from "./chains/types";

export interface SignatureVerificationInput {
  family: ChainFamily;
  address: string;
  message: string;
  signature: string;
  publicKey?: string;
}

export interface SignatureVerificationResult {
  verified: boolean;
  scheme: "eip191" | "ed25519-solana" | "ed25519-near" | "ed25519-sui";
  recoveredAddress?: string;
  publicKeyHex?: string;
}

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), "utf8");
  const bufB = Buffer.from(b.toLowerCase(), "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function decodeHex(input: string, expectedBytes?: number): Uint8Array | null {
  const clean = input.startsWith("0x") || input.startsWith("0X") ? input.slice(2) : input;
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) return null;
  const bytes = Uint8Array.from(Buffer.from(clean, "hex"));
  if (expectedBytes !== undefined && bytes.length !== expectedBytes) return null;
  return bytes;
}

function decodeSignatureBytes(raw: string, expectedBytes: number): Uint8Array | null {
  const trimmed = raw.trim();
  const hex = decodeHex(trimmed, expectedBytes);
  if (hex) return hex;
  // Base64 fallback
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    const b64 = Uint8Array.from(Buffer.from(trimmed, "base64"));
    if (b64.length === expectedBytes) return b64;
  }
  // Base58 fallback
  try {
    const b58 = bs58.decode(trimmed);
    if (b58.length === expectedBytes) return b58;
  } catch {
    // not base58
  }
  return null;
}

function decodeEd25519PublicKey(raw: string): Uint8Array | null {
  const trimmed = raw.trim();
  const withoutPrefix = trimmed.startsWith("ed25519:") ? trimmed.slice(8) : trimmed;
  const hex = decodeHex(withoutPrefix, 32);
  if (hex) return hex;
  try {
    const b58 = bs58.decode(withoutPrefix);
    if (b58.length === 32) return b58;
  } catch {
    // not base58
  }
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(withoutPrefix)) {
    const b64 = Uint8Array.from(Buffer.from(withoutPrefix, "base64"));
    if (b64.length === 32) return b64;
  }
  return null;
}

function verifyEip191(address: string, message: string, signature: string): SignatureVerificationResult {
  const sig = decodeHex(signature.trim(), 65);
  if (!sig) {
    throw new Error("Invalid EVM signature format (expected 65-byte hex string).");
  }

  // Ethereum personal_sign encodes r(32) || s(32) || v(1) where v in {0,1,27,28}
  const r = sig.slice(0, 32);
  const s = sig.slice(32, 64);
  const rawV = sig[64];
  let recovery: number;
  if (rawV === 0 || rawV === 1) {
    recovery = rawV;
  } else if (rawV === 27 || rawV === 28) {
    recovery = rawV - 27;
  } else {
    throw new Error("Invalid EVM signature recovery byte.");
  }

  const msgBytes = Buffer.from(message, "utf8");
  const prefix = Buffer.from(`\x19Ethereum Signed Message:\n${msgBytes.length}`, "utf8");
  const digest = keccak_256(Buffer.concat([prefix, msgBytes]));

  // @noble/curves v2 recovered format is recovery(1) || r(32) || s(32)
  const recoveredFormat = new Uint8Array(65);
  recoveredFormat[0] = recovery;
  recoveredFormat.set(r, 1);
  recoveredFormat.set(s, 33);

  let pubCompressed: Uint8Array;
  try {
    pubCompressed = secp256k1.recoverPublicKey(recoveredFormat, digest, { prehash: false });
  } catch {
    throw new Error("Could not recover public key from EVM signature.");
  }

  const pubUncompressed = secp256k1.Point.fromBytes(pubCompressed).toBytes(false);
  const addrBytes = keccak_256(pubUncompressed.slice(1)).slice(-20);
  const recoveredAddress = `0x${Buffer.from(addrBytes).toString("hex")}`;

  if (!constantTimeStringEqual(recoveredAddress, address.trim())) {
    throw new Error("Signature does not match the provided EVM address.");
  }

  return {
    verified: true,
    scheme: "eip191",
    recoveredAddress,
  };
}

function verifySolanaEd25519(
  address: string,
  message: string,
  signature: string,
): SignatureVerificationResult {
  let pubkey: Uint8Array;
  try {
    pubkey = bs58.decode(address.trim());
  } catch {
    throw new Error("Invalid Solana base58 public key address.");
  }
  if (pubkey.length !== 32) {
    throw new Error("Invalid Solana public key byte length.");
  }

  const sig = decodeSignatureBytes(signature, 64);
  if (!sig) {
    throw new Error("Invalid Solana signature format (expected 64-byte signature).");
  }

  const msgBytes = Buffer.from(message, "utf8");
  const ok = ed25519.verify(sig, msgBytes, pubkey);
  if (!ok) {
    throw new Error("Solana Ed25519 signature verification failed.");
  }

  return {
    verified: true,
    scheme: "ed25519-solana",
    recoveredAddress: address.trim(),
    publicKeyHex: Buffer.from(pubkey).toString("hex"),
  };
}

function verifyNearEd25519(
  message: string,
  signature: string,
  publicKey?: string,
): SignatureVerificationResult {
  if (!publicKey || !publicKey.trim()) {
    throw new Error("NEAR wallet sign-in requires the account's Ed25519 publicKey.");
  }
  const pubkey = decodeEd25519PublicKey(publicKey);
  if (!pubkey) {
    throw new Error("Invalid NEAR Ed25519 public key format.");
  }
  const sig = decodeSignatureBytes(signature, 64);
  if (!sig) {
    throw new Error("Invalid NEAR Ed25519 signature format (expected 64 bytes).");
  }

  const msgBytes = Buffer.from(message, "utf8");
  const ok = ed25519.verify(sig, msgBytes, pubkey);
  if (!ok) {
    throw new Error("NEAR Ed25519 signature verification failed.");
  }

  return {
    verified: true,
    scheme: "ed25519-near",
    publicKeyHex: Buffer.from(pubkey).toString("hex"),
  };
}

function verifySuiEd25519(
  address: string,
  message: string,
  signature: string,
  publicKey?: string,
): SignatureVerificationResult {
  if (!publicKey || !publicKey.trim()) {
    throw new Error("Sui wallet sign-in requires the account's Ed25519 publicKey.");
  }
  const pubkey = decodeEd25519PublicKey(publicKey);
  if (!pubkey) {
    throw new Error("Invalid Sui Ed25519 public key format.");
  }
  const sig = decodeSignatureBytes(signature, 64);
  if (!sig) {
    throw new Error("Invalid Sui Ed25519 signature format (expected 64 bytes).");
  }

  // Sui Ed25519 address = 0x + blake2b_256(0x00 || pubkey)
  const flagged = new Uint8Array(33);
  flagged[0] = 0x00;
  flagged.set(pubkey, 1);
  const derivedAddress = `0x${Buffer.from(blake2b(flagged, { dkLen: 32 })).toString("hex")}`;
  if (!constantTimeStringEqual(derivedAddress, address.trim())) {
    throw new Error("Sui public key does not correspond to the provided address.");
  }

  const msgBytes = Buffer.from(message, "utf8");
  const ok = ed25519.verify(sig, msgBytes, pubkey);
  if (!ok) {
    throw new Error("Sui Ed25519 signature verification failed.");
  }

  return {
    verified: true,
    scheme: "ed25519-sui",
    recoveredAddress: derivedAddress,
    publicKeyHex: Buffer.from(pubkey).toString("hex"),
  };
}

/**
 * Cryptographically verifies a wallet ownership signature against the
 * server-issued challenge message. Fails closed for unsupported schemes.
 */
export function verifyWalletChallengeSignature(
  input: SignatureVerificationInput,
): SignatureVerificationResult {
  if (!input.signature || !input.signature.trim()) {
    throw new Error("A cryptographic wallet signature is required to sign in.");
  }

  switch (input.family) {
    case "evm":
      return verifyEip191(input.address, input.message, input.signature);
    case "svm":
      return verifySolanaEd25519(input.address, input.message, input.signature);
    case "near":
      return verifyNearEd25519(input.message, input.signature, input.publicKey);
    case "move":
      return verifySuiEd25519(input.address, input.message, input.signature, input.publicKey);
    case "utxo":
      throw new Error(
        "Bitcoin BIP-322 signature verification is not yet enabled for sign-in. Sign in with an EVM, Solana, or NEAR wallet (or email/password), then link your BTC address.",
      );
  }
}
