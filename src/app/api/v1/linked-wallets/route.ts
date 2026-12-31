import { NextResponse } from "next/server";
import { AuthError, requireOwner } from "@/lib/automa/auth";
import {
  getChainAdapter,
  getChainConfig,
  resolveChainAsset,
} from "@/lib/automa/chains";
import { makeId } from "@/lib/automa/crypto";
import { getDb } from "@/lib/automa/db";

export interface LinkedWalletView {
  id: string;
  chainId: string;
  family: string;
  address: string;
  walletProvider: string;
  label: string;
  lastBalanceRaw: string;
  lastBalanceFormatted: string;
  lastSymbol: string;
  explorerUrl: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
}

function mapLinked(row: Record<string, unknown>): LinkedWalletView {
  return {
    id: String(row.id),
    chainId: String(row.chain_id),
    family: String(row.family),
    address: String(row.address),
    walletProvider: String(row.wallet_provider),
    label: String(row.label),
    lastBalanceRaw: String(row.last_balance_raw),
    lastBalanceFormatted: String(row.last_balance_formatted),
    lastSymbol: String(row.last_symbol),
    explorerUrl: row.explorer_url ? String(row.explorer_url) : null,
    lastSyncedAt: row.last_synced_at ? String(row.last_synced_at) : null,
    createdAt: String(row.created_at),
  };
}

function listForUser(userId: string): LinkedWalletView[] {
  const rows = getDb()
    .prepare(
      `SELECT * FROM linked_wallets WHERE user_id = ? ORDER BY created_at DESC`,
    )
    .all(userId) as Array<Record<string, unknown>>;
  return rows.map(mapLinked);
}

export async function GET(request: Request) {
  try {
    const user = await requireOwner(request);
    return NextResponse.json({ wallets: listForUser(user.id) });
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
}

export async function POST(request: Request) {
  let user;
  try {
    user = await requireOwner(request);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  let body: {
    action?: "link" | "sync";
    id?: string;
    chainId?: string;
    address?: string;
    walletProvider?: string;
    label?: string;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const db = getDb();

  if (body.action === "sync" && body.id) {
    const row = db
      .prepare("SELECT * FROM linked_wallets WHERE id = ? AND user_id = ?")
      .get(body.id, user.id) as Record<string, unknown> | undefined;
    if (!row) {
      return NextResponse.json({ error: "Wallet not found." }, { status: 404 });
    }
    const chain = getChainConfig(String(row.chain_id));
    const asset = chain ? resolveChainAsset(chain) : undefined;
    if (!chain || !asset) {
      return NextResponse.json({ error: "Unsupported chain." }, { status: 400 });
    }
    try {
      const bal = await getChainAdapter(chain.family).getBalance(
        chain,
        String(row.address),
        asset,
      );
      db.prepare(
        `UPDATE linked_wallets
         SET last_balance_raw = ?, last_balance_formatted = ?, last_symbol = ?,
             explorer_url = ?, last_synced_at = ?
         WHERE id = ? AND user_id = ?`,
      ).run(
        bal.amountRaw,
        bal.amountFormatted,
        bal.symbol,
        bal.explorerAddressUrl,
        new Date().toISOString(),
        body.id,
        user.id,
      );
    } catch (err) {
      return NextResponse.json(
        {
          error:
            err instanceof Error ? err.message : "Could not sync live RPC balance.",
        },
        { status: 502 },
      );
    }
    return NextResponse.json({ wallets: listForUser(user.id) });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const chain = getChainConfig(chainId);
  if (!chain) {
    return NextResponse.json({ error: "Unsupported chainId." }, { status: 400 });
  }
  const adapter = getChainAdapter(chain.family);
  if (!adapter.validateAddress(chain, address)) {
    return NextResponse.json(
      { error: `Invalid ${chain.family.toUpperCase()} address for ${chain.name}.` },
      { status: 422 },
    );
  }
  const normalized = adapter.normalizeAddress(chain, address);
  const label =
    typeof body.label === "string" && body.label.trim()
      ? body.label.trim().slice(0, 60)
      : normalized.length > 16
        ? `${normalized.slice(0, 6)}…${normalized.slice(-4)}`
        : normalized;
  const provider =
    typeof body.walletProvider === "string" && body.walletProvider.trim()
      ? body.walletProvider.trim().slice(0, 48)
      : "Connected Wallet";

  let balanceRaw = "0";
  let balanceFormatted = "0.00";
  let symbol = chain.nativeSymbol;
  let lastSyncedAt: string | null = null;
  const explorerUrl = adapter.getExplorerAddressUrl(chain, normalized);

  try {
    const asset = resolveChainAsset(chain);
    if (asset) {
      const bal = await adapter.getBalance(chain, normalized, asset);
      balanceRaw = bal.amountRaw;
      balanceFormatted = bal.amountFormatted;
      symbol = bal.symbol;
      lastSyncedAt = new Date().toISOString();
    }
  } catch {
    // Allow linking even if public RPC times out
  }

  db.prepare(
    `INSERT INTO linked_wallets (
       id, user_id, chain_id, family, address, wallet_provider, label,
       last_balance_raw, last_balance_formatted, last_symbol, explorer_url,
       last_synced_at, created_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id, chain_id, address) DO UPDATE SET
       wallet_provider = excluded.wallet_provider,
       label = excluded.label,
       last_balance_raw = excluded.last_balance_raw,
       last_balance_formatted = excluded.last_balance_formatted,
       last_symbol = excluded.last_symbol,
       last_synced_at = excluded.last_synced_at`,
  ).run(
    makeId("lw"),
    user.id,
    chain.chainId,
    chain.family,
    normalized,
    provider,
    label,
    balanceRaw,
    balanceFormatted,
    symbol,
    explorerUrl,
    lastSyncedAt,
    new Date().toISOString(),
  );

  return NextResponse.json({ wallets: listForUser(user.id) });
}

export async function DELETE(request: Request) {
  let user;
  try {
    user = await requireOwner(request);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "Missing wallet id." }, { status: 400 });
  }
  getDb()
    .prepare("DELETE FROM linked_wallets WHERE id = ? AND user_id = ?")
    .run(id, user.id);
  return NextResponse.json({ wallets: listForUser(user.id) });
}
