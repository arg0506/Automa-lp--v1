import { NextResponse } from "next/server";
import { getUsdOracleSnapshot, listChainDirectory } from "@/lib/automa/chains";
import { isMainnetEnabled } from "@/lib/automa/near";

export async function GET() {
  const chains = listChainDirectory();
  const families = Array.from(new Set(chains.map((c) => c.family)));
  const oracle = await getUsdOracleSnapshot();

  const isServerless =
    process.env.VERCEL === "1" || Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

  return NextResponse.json(
    {
      status: oracle.ok ? "ok" : "degraded",
      timestamp: new Date().toISOString(),
      networks: chains.length,
      families,
      mainnetEnabled: isMainnetEnabled(),
      persistence: isServerless ? "sqlite-tmp-ephemeral" : "sqlite-local",
      oracle: {
        ok: oracle.ok,
        source: oracle.source,
        fetchedAt: oracle.fetchedAt,
      },
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store" },
    },
  );
}
