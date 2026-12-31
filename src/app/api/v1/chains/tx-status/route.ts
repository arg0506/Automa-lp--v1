import { NextResponse } from "next/server";
import { checkMultiChainTx } from "@/lib/automa/chains";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`chains:tx:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let body: { chainId?: string; txHash?: string };
  try {
    body = (await request.json()) as { chainId?: string; txHash?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const txHash = typeof body.txHash === "string" ? body.txHash.trim() : "";
  if (!chainId || !txHash) {
    return NextResponse.json(
      { error: "Both chainId and txHash are required." },
      { status: 400 },
    );
  }

  try {
    const result = await checkMultiChainTx(chainId, txHash);
    return NextResponse.json(result, {
      status: result.status === "unknown" && /invalid/i.test(result.detail) ? 422 : 200,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const isClientErr = /unsupported/i.test(msg);
    return NextResponse.json(
      {
        error: isClientErr
          ? msg
          : "Upstream transaction lookup is temporarily unavailable.",
      },
      { status: isClientErr ? 400 : 502 },
    );
  }
}
