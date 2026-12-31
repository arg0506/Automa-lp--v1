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
    return Response.json({ error: "Failed to load state." }, { status: 500 });
  }
}
