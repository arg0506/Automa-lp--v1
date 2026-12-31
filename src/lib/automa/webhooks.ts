import { decryptSecret, makeId, signWebhookPayload } from "./crypto";
import { getDb } from "./db";
import { validateOutboundUrl } from "./ssrf";
import type { WebhookEventName } from "./types";

export async function validateWebhookUrl(rawUrl: string): Promise<string> {
  const allowLocal = process.env.AUTOMA_ALLOW_LOCAL_WEBHOOKS === "true";
  const validated = await validateOutboundUrl(rawUrl, {
    allowHttp: allowLocal,
    allowLocal,
    label: "Webhook URL",
  });
  return validated.url;
}

/**
 * Delivers real HMAC-SHA256 signed webhook HTTP POST notifications.
 * Re-validates DNS immediately before dispatch to mitigate DNS rebinding and
 * refuses 3xx redirects to prevent redirect-based SSRF.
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
        // Re-validate immediately before dispatch to defend against DNS rebinding
        const safeTarget = await validateWebhookUrl(row.url);

        const secret = decryptSecret(row.encrypted_secret);
        const signature = signWebhookPayload(secret, body, timestamp);
        const res = await fetch(safeTarget, {
          method: "POST",
          redirect: "manual",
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

        if (statusCode >= 300 && statusCode < 400) {
          throw new Error("Webhook redirect blocked for SSRF protection.");
        }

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
