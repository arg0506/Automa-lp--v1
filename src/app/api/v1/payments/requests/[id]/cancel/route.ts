import { AuthError, requireOwner } from "@/lib/automa/auth";
import { cancelRequest } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const snapshot = cancelRequest(user, id);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Cancellation failed.";
    return Response.json({ error: message }, { status: 400 });
  }
}
