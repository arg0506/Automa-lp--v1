import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import { registerAgent } from "@/lib/automa/service";
import type { BudgetPeriod } from "@/lib/automa/types";

export async function POST(request: Request) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`agents:write:${user.id}:${ip}`, 20, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many agent creation requests. Please slow down." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }
    const body = (await request.json()) as {
      slug?: string;
      name?: string;
      role?: string;
      walletId?: string;
      maxPerPayment?: string;
      budgetPeriod?: BudgetPeriod;
      budgetLimit?: string;
      approvedRecipients?: string[];
      requireHumanApprovalForNewRecipients?: boolean;
      humanApprovalThreshold?: string | null;
      rateLimitPerMin?: number;
    };

    if (!body.name || !body.walletId || !body.maxPerPayment || !body.budgetLimit) {
      return Response.json(
        { error: "name, walletId, maxPerPayment, and budgetLimit are required." },
        { status: 400 },
      );
    }

    const result = registerAgent(user, {
      slug: body.slug,
      name: body.name,
      role: body.role ?? "",
      walletId: body.walletId,
      maxPerPayment: String(body.maxPerPayment),
      budgetPeriod: body.budgetPeriod ?? "daily",
      budgetLimit: String(body.budgetLimit),
      approvedRecipients: Array.isArray(body.approvedRecipients)
        ? body.approvedRecipients
        : [],
      requireHumanApprovalForNewRecipients: Boolean(
        body.requireHumanApprovalForNewRecipients ?? true,
      ),
      humanApprovalThreshold: body.humanApprovalThreshold ?? null,
      rateLimitPerMin: body.rateLimitPerMin,
    });

    return Response.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to register agent.";
    return Response.json({ error: message }, { status: 400 });
  }
}
