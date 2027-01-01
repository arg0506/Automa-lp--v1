import crypto from "crypto";

const KEY_LENGTH_BYTES = 32;
const IV_LENGTH_BYTES = 12;

function getMasterKey(): Buffer {
  const hex = process.env.AUTOMA_MASTER_KEY?.trim();
  if (!hex || !/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error(
      "AUTOMA_MASTER_KEY must be set to a 64-character hex string (32 bytes). Generate one in .env.local.",
    );
  }
  return Buffer.from(hex, "hex");
}

export function isMasterKeyConfigured(): boolean {
  const hex = process.env.AUTOMA_MASTER_KEY?.trim();
  return Boolean(hex && /^[0-9a-fA-F]{64}$/.test(hex));
}

/**
 * AES-256-GCM envelope encryption for custodial NEAR private keys & webhook secrets.
 * Format: v1:<iv_b64>:<authTag_b64>:<ciphertext_b64>
 */
export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(IV_LENGTH_BYTES);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptSecret(envelope: string): string {
  const key = getMasterKey();
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Unsupported or corrupted encrypted secret envelope.");
  }
  const iv = Buffer.from(parts[1], "base64");
  const tag = Buffer.from(parts[2], "base64");
  const ciphertext = Buffer.from(parts[3], "base64");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]).toString("utf8");
}

/**
 * Password hashing using Node's built-in scrypt with per-user 16-byte random salt.
 */
const MAX_PASSWORD_LENGTH = 1024;

export function hashPassword(password: string): string {
  if (password.length > MAX_PASSWORD_LENGTH) {
    throw new Error("Password exceeds maximum allowed length.");
  }
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt.toString("base64")}:${derived.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  if (password.length > MAX_PASSWORD_LENGTH) return false;
  const parts = stored.split(":");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  const salt = Buffer.from(parts[1], "base64");
  const expected = Buffer.from(parts[2], "base64");
  const derived = crypto.scryptSync(password, salt, expected.length, {
    N: 16384,
    r: 8,
    p: 1,
  });
  return (
    derived.length === expected.length &&
    crypto.timingSafeEqual(derived, expected)
  );
}

export function sha256Hex(value: string): string {
  return crypto.createHash("sha256").update(value.trim()).digest("hex");
}

export function hashApiKey(rawKey: string): string {
  return sha256Hex(rawKey);
}

export interface GeneratedApiKey {
  rawKey: string;
  prefix: string;
  hash: string;
}

export function generateAgentApiKey(network: "testnet" | "mainnet"): GeneratedApiKey {
  const random = crypto.randomBytes(24).toString("base64url");
  const tag = network === "mainnet" ? "live" : "test";
  const rawKey = `atm_${tag}_${random}`;
  return {
    rawKey,
    prefix: rawKey.slice(0, 15),
    hash: hashApiKey(rawKey),
  };
}

export function verifyApiKey(rawKey: string, storedHash: string): boolean {
  if (!rawKey || !rawKey.trim()) return false;
  const candidate = hashApiKey(rawKey);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateSessionToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(KEY_LENGTH_BYTES).toString("base64url");
  return { raw, hash: sha256Hex(raw) };
}

export function generateWebhookSecret(): string {
  return `whsec_${crypto.randomBytes(24).toString("base64url")}`;
}

export function signWebhookPayload(secret: string, body: string, timestamp: string): string {
  return crypto
    .createHmac("sha256", secret)
    .update(`${timestamp}.${body}`)
    .digest("hex");
}

export function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(8).toString("hex")}`;
}
