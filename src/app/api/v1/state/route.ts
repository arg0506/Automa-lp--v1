import { AuthError, requireOwner } from "@/lib/automa/auth";
import { getDashboardSnapshot } from "@/lib/automa/service";

export async function GET(request: Request) {
  try {
    const user = await requireOwner(request);
    const snapshot = getDashboardSnapshot(user);
    return Response.json(snapshot, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to load state.";
    return Response.json({ error: message }, { status: 500 });
  }
}
