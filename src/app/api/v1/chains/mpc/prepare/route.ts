import { NextResponse } from "next/server";
import { AuthError, requireOwner } from "@/lib/automa/auth";
import { prepareMpcSignIntent } from "@/lib/automa/chains";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

const MAX_PAYLOAD_CHARS = 16_384;

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`chains:mpc:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let user;
  try {
    user = await requireOwner(request);
  } catch (err) {
    if (err instanceof AuthError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  let body: {
    chainId?: unknown;
    agentSlug?: unknown;
    unsignedTxPayload?: unknown;
    keyVersion?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const agentSlug =
    typeof body.agentSlug === "string" && body.agentSlug.trim()
      ? body.agentSlug.trim().slice(0, 64)
      : "default-agent";
  const unsignedTxPayload =
    typeof body.unsignedTxPayload === "string" && body.unsignedTxPayload.trim()
      ? body.unsignedTxPayload.trim()
      : "";

  if (!chainId || !unsignedTxPayload) {
    return NextResponse.json(
      { error: "Both chainId and unsignedTxPayload are required." },
      { status: 400 },
    );
  }
  if (unsignedTxPayload.length > MAX_PAYLOAD_CHARS) {
    return NextResponse.json(
      { error: `unsignedTxPayload exceeds maximum length (${MAX_PAYLOAD_CHARS} chars).` },
      { status: 413 },
    );
  }

  let keyVersion = 1;
  if (body.keyVersion !== undefined) {
    if (
      typeof body.keyVersion !== "number" ||
      !Number.isSafeInteger(body.keyVersion) ||
      body.keyVersion < 1 ||
      body.keyVersion > 1000
    ) {
      return NextResponse.json(
        { error: "keyVersion must be an integer between 1 and 1000." },
        { status: 400 },
      );
    }
    keyVersion = body.keyVersion;
  }

  try {
    const preview = prepareMpcSignIntent({
      userId: user.id,
      agentSlug,
      chainId,
      unsignedTxPayload,
      keyVersion,
    });
    return NextResponse.json(preview);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Could not prepare MPC signing intent.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
