import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { createWebhook } from "@/lib/automa/service";
import type { WebhookEventName } from "@/lib/automa/types";

export async function POST(request: Request) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`webhooks:write:${user.id}:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many webhook requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }
    const body = (await request.json()) as {
      url?: string;
      events?: WebhookEventName[];
    };
    if (!body.url) {
      return Response.json({ error: "Webhook URL is required." }, { status: 400 });
    }
    const result = await createWebhook(user, {
      url: body.url,
      events: Array.isArray(body.events) && body.events.length > 0
        ? body.events
        : ["payment.confirmed", "payment.rejected", "payment.awaiting_approval"],
    });
    return Response.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Webhook creation failed.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
