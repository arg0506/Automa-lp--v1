import { AuthError, requireOwner } from "@/lib/automa/auth";
import { disconnectWallet } from "@/lib/automa/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const snapshot = disconnectWallet(user, id);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Could not disconnect wallet.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
