import { cookies } from "next/headers";
import {
  generateSessionToken,
  hashPassword,
  makeId,
  sha256Hex,
  verifyPassword,
} from "./crypto";
import { getDb } from "./db";
import type { UserPublic } from "./types";

export const SESSION_COOKIE_NAME = "automa_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export class AuthError extends Error {
  status: number;
  constructor(message: string, status = 401) {
    super(message);
    this.status = status;
  }
}

export function assertSameOrigin(request: Request): void {
  const secFetchSite = request.headers.get("sec-fetch-site");
  if (secFetchSite === "cross-site") {
    throw new AuthError("Cross-site request blocked (CSRF protection).", 403);
  }

  const configuredOrigin = process.env.AUTOMA_APP_ORIGIN?.trim();
  const host = request.headers.get("host")?.trim();
  const origin = request.headers.get("origin")?.trim();
  const referer = request.headers.get("referer")?.trim();

  const candidate = origin || referer;
  if (!candidate) {
    // Allow non-browser / server-to-server callers only when Sec-Fetch-Site isn't cross-site
    return;
  }

  try {
    const parsed = new URL(candidate);
    if (configuredOrigin) {
      const expected = new URL(configuredOrigin);
      if (parsed.origin !== expected.origin) {
        throw new AuthError("Cross-origin request blocked (CSRF protection).", 403);
      }
      return;
    }
    if (!host) {
      throw new AuthError("Missing Host header for origin verification.", 403);
    }
    if (parsed.host !== host) {
      throw new AuthError("Cross-origin request blocked (CSRF protection).", 403);
    }
  } catch (err) {
    if (err instanceof AuthError) throw err;
    throw new AuthError("Invalid Origin header.", 403);
  }
}

export function createUserAccount(input: {
  email: string;
  name: string;
  password: string;
}): UserPublic {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new AuthError("Enter a valid email address.", 400);
  }
  if (name.length < 2 || name.length > 80) {
    throw new AuthError("Name must be between 2 and 80 characters.", 400);
  }
  if (input.password.length < 10) {
    throw new AuthError("Password must be at least 10 characters.", 400);
  }
  if (input.password.length > 256) {
    throw new AuthError("Password must be 256 characters or fewer.", 400);
  }

  const db = getDb();
  const existing = db
    .prepare("SELECT id FROM users WHERE email = ?")
    .get(email) as { id: string } | undefined;
  if (existing) {
    throw new AuthError("An account with this email already exists.", 409);
  }

  const id = makeId("usr");
  const now = new Date().toISOString();
  const passwordHash = hashPassword(input.password);

  db.prepare(
    "INSERT INTO users (id, email, name, password_hash, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(id, email, name, passwordHash, now);

  db.prepare(
    "INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    makeId("aud"),
    id,
    now,
    "user.registered",
    email,
    id,
    `Created owner account for ${email}.`,
    "{}",
  );

  return { id, email, name, createdAt: now };
}

export function authenticateUser(email: string, password: string): UserPublic {
  if (password.length > 256) {
    throw new AuthError("Invalid email or password.", 401);
  }
  const normalized = email.trim().toLowerCase();
  const db = getDb();
  const row = db
    .prepare(
      "SELECT id, email, name, password_hash, created_at FROM users WHERE email = ?",
    )
    .get(normalized) as
    | {
        id: string;
        email: string;
        name: string;
        password_hash: string;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new AuthError("Invalid email or password.", 401);
  }

  const now = new Date().toISOString();
  db.prepare(
    "INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    makeId("aud"),
    row.id,
    now,
    "user.login",
    row.email,
    row.id,
    `Owner signed in (${row.email}).`,
    "{}",
  );

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
  };
}

export function verifyUserPassword(userId: string, password: string): boolean {
  if (password.length > 256) return false;
  const db = getDb();
  const row = db
    .prepare("SELECT password_hash FROM users WHERE id = ?")
    .get(userId) as { password_hash: string } | undefined;
  if (!row) return false;
  return verifyPassword(password, row.password_hash);
}

export function createSession(
  userId: string,
  meta: { ip?: string | null; userAgent?: string | null },
): { rawToken: string; expiresAt: string } {
  const db = getDb();
  const { raw, hash } = generateSessionToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS).toISOString();

  // Opportunistically prune expired sessions and wallet auth nonces
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(now.toISOString());
  db.prepare("DELETE FROM wallet_auth_nonces WHERE expires_at <= ?").run(
    now.toISOString(),
  );

  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, expires_at, created_at, ip_address, user_agent) VALUES (?, ?, ?, ?, ?, ?)",
  ).run(
    hash,
    userId,
    expiresAt,
    now.toISOString(),
    meta.ip ?? null,
    meta.userAgent ?? null,
  );

  return { rawToken: raw, expiresAt };
}

export function revokeSession(rawToken: string): void {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(
    sha256Hex(rawToken),
  );
}

function shouldUseSecureCookie(request?: Request): boolean {
  if (process.env.AUTOMA_ALLOW_INSECURE_COOKIES === "true") return false;
  if (process.env.NODE_ENV === "production") return true;
  if (request) {
    return (
      request.url.startsWith("https://") ||
      request.headers.get("x-forwarded-proto") === "https"
    );
  }
  return false;
}

export async function setSessionCookie(
  rawToken: string,
  expiresAt: string,
  request?: Request,
) {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(expiresAt),
    secure: shouldUseSecureCookie(request),
  });
}

export async function clearSessionCookie(request?: Request) {
  const store = await cookies();
  store.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
    secure: shouldUseSecureCookie(request),
  });
}

export async function getSessionUser(): Promise<UserPublic | null> {
  const store = await cookies();
  const raw = store.get(SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.email, u.name, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(sha256Hex(raw)) as
    | {
        id: string;
        email: string;
        name: string;
        created_at: string;
        expires_at: string;
      }
    | undefined;

  if (!row) return null;
  if (Date.parse(row.expires_at) <= Date.now()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha256Hex(raw));
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    name: row.name,
    createdAt: row.created_at,
  };
}

export async function requireOwner(request?: Request): Promise<UserPublic> {
  if (request && request.method !== "GET" && request.method !== "HEAD") {
    assertSameOrigin(request);
  }
  const user = await getSessionUser();
  if (!user) {
    throw new AuthError("Authentication required.", 401);
  }
  return user;
}
