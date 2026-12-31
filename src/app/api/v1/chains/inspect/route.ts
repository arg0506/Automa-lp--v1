import { NextResponse } from "next/server";
import { inspectMultiChainAccount } from "@/lib/automa/chains";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`chains:inspect:${ip}`, 30, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let body: { chainId?: string; address?: string; asset?: string };
  try {
    body = (await request.json()) as {
      chainId?: string;
      address?: string;
      asset?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const address = typeof body.address === "string" ? body.address.trim() : "";
  const asset = typeof body.asset === "string" ? body.asset.trim() : undefined;

  if (!chainId || !address) {
    return NextResponse.json(
      { error: "Both chainId and address are required." },
      { status: 400 },
    );
  }

  try {
    const result = await inspectMultiChainAccount({
      chainId,
      address,
      assetIdOrSymbol: asset,
    });
    return NextResponse.json(result, {
      status: result.addressValid ? 200 : 422,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    const isClientErr = /unsupported|missing|not pinned/i.test(msg);
    return NextResponse.json(
      {
        error: isClientErr
          ? msg
          : "Upstream chain RPC inspection is temporarily unavailable.",
      },
      { status: isClientErr ? 400 : 502 },
    );
  }
}
