import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { assertSameOrigin, AuthError } from "@/lib/automa/auth";
import { getChainAdapter, getChainConfig } from "@/lib/automa/chains";
import { getDb } from "@/lib/automa/db";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

const NONCE_TTL_MS = 5 * 60_000;

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`auth:wallet:nonce:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in requests. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let body: { chainId?: string; address?: string };
  try {
    body = (await request.json()) as { chainId?: string; address?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const chain = getChainConfig(chainId);
  if (!chain) {
    return NextResponse.json(
      { error: `Unsupported chain: ${chainId}` },
      { status: 400 },
    );
  }

  const adapter = getChainAdapter(chain.family);
  if (!adapter.validateAddress(chain, address)) {
    return NextResponse.json(
      { error: `Invalid ${chain.family.toUpperCase()} address for ${chain.name}.` },
      { status: 422 },
    );
  }

  const normalized = adapter.normalizeAddress(chain, address);
  // 32-byte nonce satisfies NEAR NEP-413's exact 32-byte nonce requirement natively
  const nonce = randomBytes(32).toString("hex");
  const recipient = "automa";
  const now = new Date();
  const expiresAt = new Date(now.getTime() + NONCE_TTL_MS).toISOString();
  const message = [
    "Sign in to Automa Console",
    "",
    `Chain: ${chain.name} (${chain.chainId})`,
    `Address: ${normalized}`,
    `Nonce: ${nonce}`,
    `Issued At: ${now.toISOString()}`,
    `Expires At: ${expiresAt}`,
  ].join("\n");

  const db = getDb();
  // Prune expired challenges opportunistically
  db.prepare("DELETE FROM wallet_auth_nonces WHERE expires_at <= ?").run(
    now.toISOString(),
  );
  db.prepare(
    `INSERT INTO wallet_auth_nonces (nonce, chain_id, address, message, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(nonce, chain.chainId, normalized, message, expiresAt, now.toISOString());

  return NextResponse.json({
    nonce,
    recipient,
    message,
    chainId: chain.chainId,
    address: normalized,
    expiresAt,
  });
}
