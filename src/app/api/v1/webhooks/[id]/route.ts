import { AuthError, requireOwner } from "@/lib/automa/auth";
import { deleteWebhook } from "@/lib/automa/service";

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const snapshot = deleteWebhook(user, id);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: "Failed to delete webhook." }, { status: 400 });
  }
}
