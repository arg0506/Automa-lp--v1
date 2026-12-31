import { AuthError, requireOwner } from "@/lib/automa/auth";
import { decideApproval } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const body = (await request.json()) as {
      action?: "approve" | "reject";
      note?: string;
    };
    if (body.action !== "approve" && body.action !== "reject") {
      return Response.json(
        { error: 'action must be "approve" or "reject".' },
        { status: 400 },
      );
    }
    const snapshot = await decideApproval(user, id, body.action, body.note);
    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Approval action failed.";
    return Response.json({ error: message }, { status: 400 });
  }
}
