import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import {
  connectExternalWallet,
  createRealWallet,
  importRealWallet,
} from "@/lib/automa/service";
import type { NearNetwork } from "@/lib/automa/types";

export async function POST(request: Request) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`wallets:write:${user.id}:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many wallet requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }
    const body = (await request.json()) as {
      action?: "create" | "import" | "connect";
      name?: string;
      preferredAccountId?: string;
      accountId?: string;
      privateKeyEd25519?: string;
      publicKey?: string;
      network?: NearNetwork;
    };

    if (body.action === "connect") {
      if (!body.accountId) {
        return Response.json(
          { error: "accountId is required to connect a wallet." },
          { status: 400 },
        );
      }
      const snapshot = await connectExternalWallet(user, {
        name: body.name,
        accountId: body.accountId,
        network: body.network === "mainnet" ? "mainnet" : "testnet",
        publicKey: body.publicKey,
      });
      return Response.json({ snapshot }, { status: 201 });
    }

    if (body.action === "import") {
      if (!body.name || !body.accountId || !body.privateKeyEd25519) {
        return Response.json(
          { error: "name, accountId, and privateKeyEd25519 are required." },
          { status: 400 },
        );
      }
      const snapshot = await importRealWallet(user, {
        name: body.name,
        accountId: body.accountId,
        privateKeyEd25519: body.privateKeyEd25519,
        network: body.network === "mainnet" ? "mainnet" : "testnet",
      });
      return Response.json({ snapshot }, { status: 201 });
    }

    if (!body.name) {
      return Response.json({ error: "Wallet name is required." }, { status: 400 });
    }
    const result = await createRealWallet(user, {
      name: body.name,
      preferredAccountId: body.preferredAccountId,
    });
    return Response.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Wallet operation failed.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
