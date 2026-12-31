import { NextResponse } from "next/server";
import { listChainDirectory } from "@/lib/automa/chains";

export async function GET() {
  const chains = listChainDirectory();
  return NextResponse.json({
    chains,
    families: ["near", "evm", "svm", "utxo", "move"],
    summary: {
      totalChains: chains.length,
      directSigningChains: chains.filter((c) => c.capabilities.directSigning).length,
      readAndVerifyChains: chains.filter((c) => c.capabilities.readNativeBalance).length,
    },
  });
}
