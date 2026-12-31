import { NextResponse } from "next/server";
import { evaluateCrossChainUsdBudget } from "@/lib/automa/chains";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

export async function POST(request: Request) {
  const ip = clientIpFromRequest(request);
  const rl = checkRateLimit(`chains:budget:${ip}`, 40, 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Rate limit exceeded. Try again in a moment." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
    );
  }

  let body: {
    chainId?: unknown;
    asset?: unknown;
    amount?: unknown;
    maxPerTxUsd?: unknown;
    dailyBudgetUsd?: unknown;
    spent24hUsd?: unknown;
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const chainId = typeof body.chainId === "string" ? body.chainId.trim() : "";
  const asset = typeof body.asset === "string" ? body.asset.trim() : "";
  const amount = typeof body.amount === "string" ? body.amount.trim() : "";
  const maxPerTxUsd = typeof body.maxPerTxUsd === "string" ? body.maxPerTxUsd.trim() : "";
  const dailyBudgetUsd =
    typeof body.dailyBudgetUsd === "string" ? body.dailyBudgetUsd.trim() : "";
  const spent24hUsd =
    typeof body.spent24hUsd === "string" && body.spent24hUsd.trim()
      ? body.spent24hUsd.trim()
      : "0";

  if (!chainId || !asset || !amount || !maxPerTxUsd || !dailyBudgetUsd) {
    return NextResponse.json(
      {
        error:
          "Required string fields: chainId, asset, amount, maxPerTxUsd, dailyBudgetUsd.",
      },
      { status: 400 },
    );
  }

  const result = await evaluateCrossChainUsdBudget({
    chainId,
    assetIdOrSymbol: asset,
    amountDecimal: amount,
    maxPerTxUsd,
    dailyBudgetUsd,
    spent24hUsd,
  });

  // Explicit previewOnly flag: spent24hUsd is caller-supplied for dry-run simulation
  return NextResponse.json(
    { ...result, previewOnly: true },
    { status: result.allowed ? 200 : 422 },
  );
}
