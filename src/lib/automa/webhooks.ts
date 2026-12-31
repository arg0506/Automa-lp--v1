import dns from "dns/promises";
import net from "net";
import { decryptSecret, makeId, signWebhookPayload } from "./crypto";
import { getDb } from "./db";
import type { WebhookEventName } from "./types";

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    return low === "::1" || low.startsWith("fc") || low.startsWith("fd") || low.startsWith("fe80");
  }
  return true;
}

export async function validateWebhookUrl(rawUrl: string): Promise<string> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error("Enter a valid webhook URL.");
  }

  const allowLocal = process.env.AUTOMA_ALLOW_LOCAL_WEBHOOKS === "true";
  if (parsed.protocol !== "https:" && !(allowLocal && parsed.protocol === "http:")) {
    throw new Error("Webhook URL must use HTTPS.");
  }

  if (!allowLocal) {
    const host = parsed.hostname.toLowerCase();
    if (host === "localhost" || host.endsWith(".local")) {
      throw new Error("Private/localhost webhook URLs are blocked for SSRF protection.");
    }
    if (net.isIP(host)) {
      if (isPrivateIp(host)) {
        throw new Error("Private IP webhook targets are blocked.");
      }
    } else {
      try {
        const records = await dns.lookup(host, { all: true });
        if (records.some((r) => isPrivateIp(r.address))) {
          throw new Error("Webhook hostname resolves to a private IP address.");
        }
      } catch (err) {
        if (err instanceof Error && err.message.includes("private IP")) throw err;
        throw new Error(`Could not resolve webhook hostname "${host}".`);
      }
    }
  }

  return parsed.toString();
}

/**
 * Delivers real HMAC-SHA256 signed webhook HTTP POST notifications.
 * Runs best-effort with a 5s timeout and logs HTTP outcomes to SQLite.
 */
export async function dispatchWebhooks(
  userId: string,
  event: WebhookEventName,
  payload: Record<string, unknown>,
): Promise<void> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT id, url, encrypted_secret, events_json FROM webhooks WHERE user_id = ? AND enabled = 1",
    )
    .all(userId) as Array<{
    id: string;
    url: string;
    encrypted_secret: string;
    events_json: string;
  }>;

  if (rows.length === 0) return;

  const timestamp = new Date().toISOString();
  const body = JSON.stringify({ event, timestamp, data: payload });

  await Promise.allSettled(
    rows.map(async (row) => {
      const events = JSON.parse(row.events_json) as string[];
      if (!events.includes(event)) return;

      let statusCode = 0;
      try {
        const secret = decryptSecret(row.encrypted_secret);
        const signature = signWebhookPayload(secret, body, timestamp);
        const res = await fetch(row.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Automa-Webhooks/1.0",
            "X-Automa-Event": event,
            "X-Automa-Timestamp": timestamp,
            "X-Automa-Signature": `sha256=${signature}`,
          },
          body,
          signal: AbortSignal.timeout(5000),
        });
        statusCode = res.status;

        db.prepare(
          "UPDATE webhooks SET last_status = ?, last_delivered_at = ? WHERE id = ?",
        ).run(statusCode, new Date().toISOString(), row.id);

        db.prepare(
          "INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).run(
          makeId("aud"),
          userId,
          new Date().toISOString(),
          res.ok ? "webhook.delivered" : "webhook.failed",
          "webhook-dispatcher",
          row.id,
          `Webhook ${event} → ${row.url} returned HTTP ${statusCode}.`,
          JSON.stringify({ event, statusCode }),
        );
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        db.prepare(
          "UPDATE webhooks SET last_status = ?, last_delivered_at = ? WHERE id = ?",
        ).run(statusCode, new Date().toISOString(), row.id);
        db.prepare(
          "INSERT INTO audit_log (id, user_id, timestamp, type, actor, subject_id, summary, metadata_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ).run(
          makeId("aud"),
          userId,
          new Date().toISOString(),
          "webhook.failed",
          "webhook-dispatcher",
          row.id,
          `Webhook ${event} → ${row.url} failed: ${msg.slice(0, 160)}`,
          JSON.stringify({ event }),
        );
      }
    }),
  );
}
