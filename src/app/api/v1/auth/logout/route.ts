import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  assertSameOrigin,
  clearSessionCookie,
  revokeSession,
} from "@/lib/automa/auth";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const store = await cookies();
    const raw = store.get(SESSION_COOKIE_NAME)?.value;
    if (raw) revokeSession(raw);
    await clearSessionCookie(request);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Logout failed." }, { status: 400 });
  }
}
