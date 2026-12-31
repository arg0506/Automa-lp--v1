import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import {
  assertSameOrigin,
  AuthError,
  createSession,
  setSessionCookie,
} from "@/lib/automa/auth";
import {
  getChainAdapter,
  getChainConfig,
  resolveChainAsset,
} from "@/lib/automa/chains";
import { hashPassword, makeId, sha256Hex } from "@/lib/automa/crypto";
import { getDb, runTransaction } from "@/lib/automa/db";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { verifyWalletChallengeSignature } from "@/lib/automa/wallet-signature";
import type { NearNetwork } from "@/lib/automa/types";

async function verifyNearAccessKeyOnChain(
  accountId: string,
  publicKeyBase58: string,
  network: NearNetwork,
): Promise<void> {
  const rpcUrl =
    network === "mainnet"
      ? process.env.NEAR_MAINNET_RPC_URL?.trim() || "https://rpc.mainnet.near.org"
      : process.env.NEAR_TESTNET_RPC_URL?.trim() || "https://rpc.testnet.near.org";

  const res = await fetch(rpcUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "query",
      params: {
        request_type: "view_access_key",
        finality: "final",
        account_id: accountId,
        public_key: publicKeyBase58,
      },
    }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!res.ok) {
    throw new AuthError("Unable to verify NEAR access key on-chain.", 502);
  }
  const json = (await res.json()) as {
    result?: { permission?: unknown };
    error?: { cause?: { name?: string } };
  };
  if (json.error || !json.result) {
    throw new AuthError(
      "Signing public key is not an active access key on this NEAR account.",
      401,
    );
  }
}

function shortAddress(address: string): string {
  if (address.length <= 16) return address;
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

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
  const rl = checkRateLimit(`auth:wallet:verify:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many sign-in attempts. Please wait a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let body: {
    nonce?: string;
    chainId?: string;
    address?: string;
    providerLabel?: string;
    signature?: string;
    publicKey?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const nonce = typeof body.nonce === "string" ? body.nonce.trim() : "";
  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const signature = typeof body.signature === "string" ? body.signature.trim() : "";
  const publicKey = typeof body.publicKey === "string" ? body.publicKey.trim() : undefined;
  const providerLabel =
    typeof body.providerLabel === "string" && body.providerLabel.trim()
      ? body.providerLabel.trim().slice(0, 48)
      : "Wallet";

  if (!nonce || !chainId || !address) {
    return NextResponse.json(
      { error: "nonce, chainId, and address are required." },
      { status: 400 },
    );
  }
  if (!signature) {
    return NextResponse.json(
      { error: "A cryptographic wallet signature is required to sign in." },
      { status: 401 },
    );
  }

  const chain = getChainConfig(chainId);
  if (!chain) {
    return NextResponse.json({ error: "Unsupported chain." }, { status: 400 });
  }
  const adapter = getChainAdapter(chain.family);
  if (!adapter.validateAddress(chain, address)) {
    return NextResponse.json({ error: "Invalid wallet address." }, { status: 422 });
  }
  const normalized = adapter.normalizeAddress(chain, address);

  // Read challenge row first, cryptographically verify signature (and for NEAR,
  // verify the public key belongs to the account on-chain) before consuming nonce.
  const challengeRow = getDb()
    .prepare(
      `SELECT nonce, chain_id, address, message, expires_at, used_at
       FROM wallet_auth_nonces WHERE nonce = ?`,
    )
    .get(nonce) as
    | {
        nonce: string;
        chain_id: string;
        address: string;
        message: string;
        expires_at: string;
        used_at: string | null;
      }
    | undefined;

  if (!challengeRow) {
    return NextResponse.json(
      { error: "Invalid or expired sign-in challenge." },
      { status: 401 },
    );
  }
  if (challengeRow.used_at) {
    return NextResponse.json(
      { error: "Sign-in challenge already used." },
      { status: 401 },
    );
  }
  if (Date.parse(challengeRow.expires_at) <= Date.now()) {
    return NextResponse.json(
      { error: "Sign-in challenge expired. Please try again." },
      { status: 401 },
    );
  }
  if (challengeRow.chain_id !== chain.chainId || challengeRow.address !== normalized) {
    return NextResponse.json({ error: "Challenge mismatch." }, { status: 401 });
  }

  let verification;
  try {
    verification = verifyWalletChallengeSignature({
      family: chain.family,
      address: normalized,
      message: challengeRow.message,
      signature,
      publicKey,
      nonceHex: chain.family === "near" ? nonce : undefined,
      recipient: chain.family === "near" ? "automa" : undefined,
      isTestnet: chain.environment === "testnet",
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Invalid wallet signature.",
      },
      { status: 401 },
    );
  }

  if (!verification.verified) {
    return NextResponse.json(
      { error: "Wallet signature verification failed." },
      { status: 401 },
    );
  }

  // On NEAR, confirm the signing Ed25519 key is an active access key on the claimed account
  if (chain.family === "near" && verification.nearPublicKeyBase58) {
    try {
      await verifyNearAccessKeyOnChain(
        normalized,
        verification.nearPublicKeyBase58,
        chain.environment === "mainnet" ? "mainnet" : "testnet",
      );
    } catch (err) {
      if (err instanceof AuthError) {
        return NextResponse.json({ error: err.message }, { status: err.status });
      }
      return NextResponse.json(
        { error: "Could not confirm NEAR access key on-chain." },
        { status: 502 },
      );
    }
  }

  // Atomically consume single-use nonce and create/load account
  let verifiedScheme: string;
  let user: { id: string; email: string; name: string; createdAt: string };
  try {
    const result = runTransaction((db) => {
      const fresh = db
        .prepare(
          "SELECT used_at, expires_at FROM wallet_auth_nonces WHERE nonce = ?",
        )
        .get(nonce) as { used_at: string | null; expires_at: string } | undefined;
      if (!fresh || fresh.used_at || Date.parse(fresh.expires_at) <= Date.now()) {
        throw new AuthError("Sign-in challenge already used or expired.", 401);
      }

      const nowIso = new Date().toISOString();
      db.prepare("UPDATE wallet_auth_nonces SET used_at = ? WHERE nonce = ?").run(
        nowIso,
        nonce,
      );

      // Deterministic synthetic identity keyed by (chain, address) hash
      const walletKey = sha256Hex(`${chain.chainId}:${normalized}`).slice(0, 20);
      const email = `${walletKey}@wallet.automa.local`;

      let existing = db
        .prepare("SELECT id, email, name, created_at FROM users WHERE email = ?")
        .get(email) as
        | { id: string; email: string; name: string; created_at: string }
        | undefined;

      const isNewUser = !existing;
      if (!existing) {
        const id = makeId("usr");
        const displayName = `${shortAddress(normalized)} (${chain.shortName})`;
        const randomPassHash = hashPassword(randomBytes(32).toString("hex"));
        db.prepare(
          "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
        ).run(id, email, displayName, randomPassHash, nowIso);
        existing = { id, email, name: displayName, created_at: nowIso };
      }

      const explorerUrl = adapter.getExplorerAddressUrl(chain, normalized);
      db.prepare(
        `INSERT INTO linked_wallets (
           id, user_id, chain_id, family, address, wallet_provider, label,
           last_symbol, explorer_url, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, chain_id, address) DO UPDATE SET
           wallet_provider = excluded.wallet_provider,
           explorer_url = excluded.explorer_url`,
      ).run(
        makeId("lw"),
        existing.id,
        chain.chainId,
        chain.family,
        normalized,
        providerLabel,
        shortAddress(normalized),
        chain.nativeSymbol,
        explorerUrl,
        nowIso,
      );

      db.prepare(
        "INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      ).run(
        makeId("aud"),
        existing.id,
        nowIso,
        isNewUser ? "user.registered" : "user.login",
        `${providerLabel}:${shortAddress(normalized)}`,
        existing.id,
        `${isNewUser ? "Registered" : "Signed in"} via verified ${verification.scheme} signature (${chain.chainId}).`,
        JSON.stringify({ chainId: chain.chainId, scheme: verification.scheme }),
      );

      return {
        scheme: verification.scheme,
        user: {
          id: existing.id,
          email: existing.email,
          name: existing.name,
          createdAt: existing.created_at,
        },
      };
    });
    verifiedScheme = result.scheme;
    user = result.user;
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Wallet sign-in verification failed." },
      { status: 400 },
    );
  }

  // Best-effort live RPC balance sync right on sign-in
  try {
    const asset = resolveChainAsset(chain);
    if (asset) {
      const bal = await adapter.getBalance(chain, normalized, asset);
      getDb()
        .prepare(
          `UPDATE linked_wallets
           SET last_balance_raw = ?, last_balance_formatted = ?, last_symbol = ?,
               explorer_url = ?, last_synced_at = ?
           WHERE user_id = ? AND chain_id = ? AND address = ?`,
        )
        .run(
          bal.amountRaw,
          bal.amountFormatted,
          bal.symbol,
          bal.explorerAddressUrl,
          new Date().toISOString(),
          user.id,
          chain.chainId,
          normalized,
        );
    }
  } catch {
    // Non-blocking: login succeeds even if public RPC is momentarily slow
  }

  const session = createSession(user.id, {
    ip,
    userAgent: request.headers.get("user-agent"),
  });
  await setSessionCookie(session.rawToken, session.expiresAt, request);

  return NextResponse.json({
    user,
    signedWithWallet: true,
    verificationScheme: verifiedScheme,
  });
}
