import { AuthError, requireOwner } from "@/lib/automa/auth";
import { updateAgentAction } from "@/lib/automa/service";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: "pause" | "resume" | "revoke" | "rotate_key";
    };
    if (
      body.action !== "pause" &&
      body.action !== "resume" &&
      body.action !== "revoke" &&
      body.action !== "rotate_key"
    ) {
      return Response.json(
        { error: "action must be pause, resume, revoke, or rotate_key." },
        { status: 400 },
      );
    }
    const result = await updateAgentAction(user, id, body.action);
    return Response.json(result);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to update agent.";
    return Response.json({ error: message }, { status: 400 });
  }
}
