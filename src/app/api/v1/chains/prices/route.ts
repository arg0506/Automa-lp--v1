import { NextResponse } from "next/server";
import { getUsdOracleSnapshot } from "@/lib/automa/chains";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

let lastForcedRefreshMs = 0;
const REFRESH_COOLDOWN_MS = 15_000;

export async function GET(request: Request) {
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`chains:prices:${ip}`, 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  const url = new URL(request.url);
  const wantsRefresh = url.searchParams.get("refresh") === "1";
  let forceRefresh = false;
  if (wantsRefresh) {
    const refreshRl = checkRateLimit(`chains:prices:refresh:${ip}`, 4, 60_000);
    const now = Date.now();
    if (refreshRl.allowed && now - lastForcedRefreshMs >= REFRESH_COOLDOWN_MS) {
      lastForcedRefreshMs = now;
      forceRefresh = true;
    }
  }

  const snapshot = await getUsdOracleSnapshot({ forceRefresh });
  return NextResponse.json(snapshot, {
    status: snapshot.ok ? 200 : 503,
  });
}
