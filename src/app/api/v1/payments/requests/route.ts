import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { resolveAgentByApiKey, submitRealPaymentRequest } from "@/lib/automa/service";
import type { SubmitPaymentInput } from "@/lib/automa/types";

export async function POST(request: Request) {
  try {
    const ip = clientIpFromRequest(request);
    const ipRl = checkRateLimit(`pay:ip:${ip}`, 60, 60_000);
    if (!ipRl.allowed) {
      return Response.json(
        {
          error_code: "SERVICE_UNAVAILABLE",
          reason: "IP rate limit exceeded. Retry shortly.",
        },
        { status: 429, headers: { "Retry-After": String(ipRl.retryAfterSeconds) } },
      );
    }

    const rawApiKey = request.headers.get("x-agent-key");
    const agentAuth = resolveAgentByApiKey(rawApiKey);
    if (agentAuth) {
      const agRl = checkRateLimit(
        `pay:agent:${agentAuth.agent.id}`,
        agentAuth.agent.rateLimitPerMin,
        60_000,
      );
      if (!agRl.allowed) {
        return Response.json(
          {
            error_code: "SERVICE_UNAVAILABLE",
            reason: `Agent rate limit (${agentAuth.agent.rateLimitPerMin}/min) exceeded.`,
          },
          { status: 429, headers: { "Retry-After": String(agRl.retryAfterSeconds) } },
        );
      }
    }

    const body = (await request.json()) as Partial<SubmitPaymentInput>;
    const response = await submitRealPaymentRequest(
      {
        request_id: body.request_id,
        idempotency_key: String(body.idempotency_key ?? ""),
        agent_id: String(body.agent_id ?? agentAuth?.agent.slug ?? ""),
        network: String(body.network ?? agentAuth?.wallet.network ?? "testnet"),
        asset: String(body.asset ?? "NEAR"),
        recipient: String(body.recipient ?? ""),
        amount: String(body.amount ?? ""),
        purpose: String(body.purpose ?? ""),
        service_reference: body.service_reference ?? null,
        expires_at: body.expires_at ?? null,
      },
      rawApiKey,
    );

    const statusCode =
      response.status === "awaiting_approval" ||
      response.status === "pending_confirmation"
        ? 202
        : response.status === "rejected"
          ? response.error_code === "UNAUTHORIZED_AGENT"
            ? 401
            : 422
          : response.status === "failed"
            ? 502
            : 200;

    return Response.json(response, { status: statusCode });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Malformed payment request.";
    return Response.json(
      { error_code: "INVALID_REQUEST", reason: message },
      { status: 400 },
    );
  }
}
