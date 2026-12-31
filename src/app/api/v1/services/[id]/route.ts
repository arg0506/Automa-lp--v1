import { AuthError, requireOwner } from "@/lib/automa/auth";
import { toggleServiceStatus } from "@/lib/automa/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const body = (await request.json()) as { status?: "verified" | "disabled" };
    if (body.status !== "verified" && body.status !== "disabled") {
      return Response.json(
        { error: 'status must be "verified" or "disabled".' },
        { status: 400 },
      );
    }
    const snapshot = toggleServiceStatus(user, id, body.status);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to update service.";
    return Response.json({ error: message }, { status: 400 });
  }
}
