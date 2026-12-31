import { AuthError, requireOwner } from "@/lib/automa/auth";
import { syncWalletOnChain } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const snapshot = await syncWalletOnChain(user, id);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Sync failed.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
