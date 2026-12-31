import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { exportWalletPrivateKey } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const userRl = checkRateLimit(`wallet:export:user:${user.id}`, 5, 15 * 60_000);
    const ipRl = checkRateLimit(`wallet:export:ip:${ip}`, 10, 15 * 60_000);
    if (!userRl.allowed || !ipRl.allowed) {
      const retry = Math.max(userRl.retryAfterSeconds, ipRl.retryAfterSeconds);
      return Response.json(
        { error: "Too many key export attempts. Try again later." },
        { status: 429, headers: { "Retry-After": String(retry) } },
      );
    }

    const { id } = await context.params;
    const body = (await request.json()) as { password?: string };
    if (!body.password || typeof body.password !== "string") {
      return Response.json(
        { error: "Account password is required to export a private key." },
        { status: 400 },
      );
    }
    const exported = exportWalletPrivateKey(user, id, body.password);
    return Response.json(exported, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Key export failed.";
    return Response.json({ error: msg }, { status: 403 });
  }
}
