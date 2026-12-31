import { timingSafeEqual } from "node:crypto";
import { ed25519 } from "@noble/curves/ed25519.js";
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { blake2b } from "@noble/hashes/blake2.js";
import { ripemd160 } from "@noble/hashes/legacy.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { base58check, bech32 } from "@scure/base";
import bs58 from "bs58";
import type { ChainFamily } from "./chains/types";

export interface SignatureVerificationInput {
  family: ChainFamily;
  address: string;
  message: string;
  signature: string;
  publicKey?: string;
  /** 32-byte hex nonce for NEAR NEP-413 verification */
  nonceHex?: string;
  /** Recipient string for NEAR NEP-413 verification */
  recipient?: string;
  /** True for Bitcoin testnet4/signet/testnet addresses */
  isTestnet?: boolean;
}

export interface SignatureVerificationResult {
  verified: boolean;
  scheme:
    | "eip191"
    | "ed25519-solana"
    | "nep413-near"
    | "ed25519-sui"
    | "bip137-bitcoin";
  recoveredAddress?: string;
  publicKeyHex?: string;
  nearPublicKeyBase58?: string;
}

const b58check = base58check(sha256);

function constantTimeStringEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a.toLowerCase(), "utf8");
  const bufB = Buffer.from(b.toLowerCase(), "utf8");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function decodeHex(input: string, expectedBytes?: number): Uint8Array | null {
  const clean =
    input.startsWith("0x") || input.startsWith("0X") ? input.slice(2) : input;
  if (!clean || clean.length % 2 !== 0 || !/^[0-9a-fA-F]+$/.test(clean)) {
    return null;
  }
  const bytes = Uint8Array.from(Buffer.from(clean, "hex"));
  if (expectedBytes !== undefined && bytes.length !== expectedBytes) return null;
  return bytes;
}

function decodeSignatureBytes(raw: string, expectedBytes: number): Uint8Array | null {
  const trimmed = raw.trim();
  const hex = decodeHex(trimmed, expectedBytes);
  if (hex) return hex;
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(trimmed)) {
    const b64 = Uint8Array.from(Buffer.from(trimmed, "base64"));
    if (b64.length === expectedBytes) return b64;
  }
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

function encodeU32LE(value: number): Uint8Array {
  const buf = new Uint8Array(4);
  new DataView(buf.buffer).setUint32(0, value, true);
  return buf;
}

function encodeBorshString(str: string): Uint8Array {
  const bytes = Buffer.from(str, "utf8");
  const out = new Uint8Array(4 + bytes.length);
  out.set(encodeU32LE(bytes.length), 0);
  out.set(bytes, 4);
  return out;
}

function encodeUleb128(value: number): Uint8Array {
  const out: number[] = [];
  let v = value >>> 0;
  do {
    let byte = v & 0x7f;
    v >>>= 7;
    if (v !== 0) byte |= 0x80;
    out.push(byte);
  } while (v !== 0);
  return Uint8Array.from(out);
}

function encodeBitcoinVarInt(n: number): Uint8Array {
  if (n < 0xfd) return Uint8Array.from([n]);
  if (n <= 0xffff) return Uint8Array.from([0xfd, n & 0xff, (n >> 8) & 0xff]);
  const buf = new Uint8Array(5);
  buf[0] = 0xfe;
  new DataView(buf.buffer).setUint32(1, n, true);
  return buf;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((sum, a) => sum + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const a of arrays) {
    out.set(a, offset);
    offset += a.length;
  }
  return out;
}

function hash160(bytes: Uint8Array): Uint8Array {
  return ripemd160(sha256(bytes));
}

function verifyEip191(
  address: string,
  message: string,
  signature: string,
): SignatureVerificationResult {
  const sig = decodeHex(signature.trim(), 65);
  if (!sig) {
    throw new Error("Invalid EVM signature format (expected 65-byte hex string).");
  }

  const r = sig.slice(0, 32);
  const s = sig.slice(32, 64);
  const rawV = sig[64];
  let recovery: number;
  if (rawV === 0 || rawV === 1) recovery = rawV;
  else if (rawV === 27 || rawV === 28) recovery = rawV - 27;
  else throw new Error("Invalid EVM signature recovery byte.");

  const msgBytes = Buffer.from(message, "utf8");
  const prefix = Buffer.from(`\x19Ethereum Signed Message:\n${msgBytes.length}`, "utf8");
  const digest = keccak_256(concatBytes(prefix, msgBytes));

  const recoveredFormat = new Uint8Array(65);
  recoveredFormat[0] = recovery;
  recoveredFormat.set(r, 1);
  recoveredFormat.set(s, 33);

  let pubCompressed: Uint8Array;
  try {
    pubCompressed = secp256k1.recoverPublicKey(recoveredFormat, digest, {
      prehash: false,
    });
  } catch {
    throw new Error("Could not recover public key from EVM signature.");
  }

  const pubUncompressed = secp256k1.Point.fromBytes(pubCompressed).toBytes(false);
  const addrBytes = keccak_256(pubUncompressed.slice(1)).slice(-20);
  const recoveredAddress = `0x${Buffer.from(addrBytes).toString("hex")}`;

  if (!constantTimeStringEqual(recoveredAddress, address.trim())) {
    throw new Error("Signature does not match the provided EVM address.");
  }

  return { verified: true, scheme: "eip191", recoveredAddress };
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
  if (!ed25519.verify(sig, msgBytes, pubkey)) {
    throw new Error("Solana Ed25519 signature verification failed.");
  }

  return {
    verified: true,
    scheme: "ed25519-solana",
    recoveredAddress: address.trim(),
    publicKeyHex: Buffer.from(pubkey).toString("hex"),
  };
}

/**
 * Verifies NEAR NEP-413 signed message payloads (used by Meteor Wallet & NEAR Wallet Selector):
 *   digest = sha256(u32le(2147484061) || borsh_string(message) || nonce32 || borsh_string(recipient) || Option::None)
 */
function verifyNearNep413(
  message: string,
  signature: string,
  publicKey?: string,
  nonceHex?: string,
  recipient?: string,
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

  let verified = false;
  if (nonceHex && recipient) {
    const nonceBytes = decodeHex(nonceHex, 32);
    if (nonceBytes) {
      const NEP413_TAG = 2147484061; // 2^31 + 413
      const payload = concatBytes(
        encodeU32LE(NEP413_TAG),
        encodeBorshString(message),
        nonceBytes,
        encodeBorshString(recipient),
        Uint8Array.from([0]), // callbackUrl: Option::None
      );
      const digest = sha256(payload);
      verified = ed25519.verify(sig, digest, pubkey);
    }
  }

  // Fallback for raw Ed25519 message signing when caller did not use NEP-413 envelope
  if (!verified && !nonceHex) {
    verified = ed25519.verify(sig, Buffer.from(message, "utf8"), pubkey);
  }

  if (!verified) {
    throw new Error("NEAR NEP-413 signature verification failed.");
  }

  return {
    verified: true,
    scheme: "nep413-near",
    publicKeyHex: Buffer.from(pubkey).toString("hex"),
    nearPublicKeyBase58: `ed25519:${bs58.encode(pubkey)}`,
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

  // Sui Ed25519 address = 0x + blake2b_256(0x00 || pubkey)
  const flagged = new Uint8Array(33);
  flagged[0] = 0x00;
  flagged.set(pubkey, 1);
  const derivedAddress = `0x${Buffer.from(blake2b(flagged, { dkLen: 32 })).toString("hex")}`;
  if (!constantTimeStringEqual(derivedAddress, address.trim())) {
    throw new Error("Sui public key does not correspond to the provided address.");
  }

  // Sui wallets return either raw 64-byte Ed25519 sig OR serialized flag(1)|sig(64)|pubkey(32) = 97 bytes base64
  let sig: Uint8Array | null = decodeSignatureBytes(signature, 64);
  if (!sig) {
    const serialized = decodeSignatureBytes(signature, 97);
    if (serialized && serialized[0] === 0x00) {
      sig = serialized.slice(1, 65);
    }
  }
  if (!sig) {
    throw new Error("Invalid Sui Ed25519 signature format.");
  }

  const msgBytes = Buffer.from(message, "utf8");
  // 1) Official Sui PersonalMessage intent digest: blake2b_256([3, 0, 0] || uleb128(len) || msg)
  const intentPayload = concatBytes(
    Uint8Array.from([3, 0, 0]),
    encodeUleb128(msgBytes.length),
    msgBytes,
  );
  const intentDigest = blake2b(intentPayload, { dkLen: 32 });
  const okIntent = ed25519.verify(sig, intentDigest, pubkey);
  // 2) Direct raw Ed25519 message verification fallback
  const okRaw = !okIntent && ed25519.verify(sig, msgBytes, pubkey);

  if (!okIntent && !okRaw) {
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
 * Verifies Bitcoin BIP-137 compact signed messages (Unisat, Sparrow, Electrum, etc.)
 * across P2PKH (1.../m.../n...), P2SH-P2WPKH (3.../2...), and native SegWit P2WPKH (bc1q.../tb1q...).
 */
function verifyBitcoinBip137(
  address: string,
  message: string,
  signature: string,
  isTestnet?: boolean,
): SignatureVerificationResult {
  const sigBytes = Uint8Array.from(Buffer.from(signature.trim(), "base64"));
  if (sigBytes.length !== 65) {
    throw new Error(
      "Invalid Bitcoin BIP-137 signature (expected 65-byte base64 signature).",
    );
  }

  const header = sigBytes[0];
  let recovery: number;
  if (header >= 27 && header <= 30) recovery = header - 27;
  else if (header >= 31 && header <= 34) recovery = header - 31;
  else if (header >= 35 && header <= 38) recovery = header - 35;
  else if (header >= 39 && header <= 42) recovery = header - 39;
  else throw new Error("Unsupported Bitcoin BIP-137 header byte.");

  const msgBytes = Buffer.from(message, "utf8");
  const prefix = Buffer.from("\x18Bitcoin Signed Message:\n", "utf8");
  const payload = concatBytes(prefix, encodeBitcoinVarInt(msgBytes.length), msgBytes);
  const digest = sha256(sha256(payload));

  const recFormat = new Uint8Array(65);
  recFormat[0] = recovery;
  recFormat.set(sigBytes.slice(1), 1);

  let pubCompressed: Uint8Array;
  try {
    pubCompressed = secp256k1.recoverPublicKey(recFormat, digest, {
      prehash: false,
    });
  } catch {
    throw new Error("Could not recover public key from Bitcoin signature.");
  }

  const pubKeyHash = hash160(pubCompressed);
  const p2wpkh = bech32.encode(
    isTestnet ? "tb" : "bc",
    [0, ...bech32.toWords(pubKeyHash)],
  );
  const p2pkh = b58check.encode(
    concatBytes(Uint8Array.from([isTestnet ? 0x6f : 0x00]), pubKeyHash),
  );
  const redeemScript = concatBytes(Uint8Array.from([0x00, 0x14]), pubKeyHash);
  const p2sh = b58check.encode(
    concatBytes(Uint8Array.from([isTestnet ? 0xc4 : 0x05]), hash160(redeemScript)),
  );

  const claimed = address.trim();
  const matches =
    constantTimeStringEqual(claimed, p2wpkh) ||
    claimed === p2pkh ||
    claimed === p2sh;

  if (!matches) {
    throw new Error(
      "Bitcoin signature does not match the provided address (P2WPKH/P2SH/P2PKH).",
    );
  }

  return {
    verified: true,
    scheme: "bip137-bitcoin",
    recoveredAddress: claimed,
    publicKeyHex: Buffer.from(pubCompressed).toString("hex"),
  };
}

/**
 * Cryptographically verifies a wallet ownership signature against the
 * server-issued challenge message across ALL 5 chain families.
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
      return verifyNearNep413(
        input.message,
        input.signature,
        input.publicKey,
        input.nonceHex,
        input.recipient,
      );
    case "move":
      return verifySuiEd25519(
        input.address,
        input.message,
        input.signature,
        input.publicKey,
      );
    case "utxo":
      return verifyBitcoinBip137(
        input.address,
        input.message,
        input.signature,
        input.isTestnet,
      );
  }
}
