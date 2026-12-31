import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { decideApproval } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`payments:decision:${user.id}:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many approval requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }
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
