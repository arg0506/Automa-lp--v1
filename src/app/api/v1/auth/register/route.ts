import {
  AuthError,
  assertSameOrigin,
  createSession,
  createUserAccount,
  setSessionCookie,
} from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`auth:register:${ip}`, 10, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many signup attempts. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = (await request.json()) as {
      email?: string;
      name?: string;
      password?: string;
    };
    const user = createUserAccount({
      email: String(body.email ?? ""),
      name: String(body.name ?? ""),
      password: String(body.password ?? ""),
    });
    const session = createSession(user.id, {
      ip,
      userAgent: request.headers.get("user-agent"),
    });
    await setSessionCookie(session.rawToken, session.expiresAt, request);

    return Response.json({ user }, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Registration failed.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
