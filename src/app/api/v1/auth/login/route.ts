import {
  AuthError,
  assertSameOrigin,
  authenticateUser,
  createSession,
  setSessionCookie,
} from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`auth:login:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many login attempts. Try again shortly." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }

    const body = (await request.json()) as { email?: string; password?: string };
    const user = authenticateUser(
      String(body.email ?? ""),
      String(body.password ?? ""),
    );
    const session = createSession(user.id, {
      ip,
      userAgent: request.headers.get("user-agent"),
    });
    await setSessionCookie(session.rawToken, session.expiresAt, request);

    return Response.json({ user });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    return Response.json({ error: "Login failed." }, { status: 400 });
  }
}
