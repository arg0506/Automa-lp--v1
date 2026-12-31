import { AuthError, requireOwner } from "@/lib/automa/auth";
import { updatePolicy } from "@/lib/automa/service";
import type { BudgetPeriod } from "@/lib/automa/types";

export async function PUT(
  request: Request,
  context: { params: Promise<{ agentId: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { agentId } = await context.params;
    const body = (await request.json()) as {
      enabled?: boolean;
      maxPerPayment?: string;
      minPerPayment?: string;
      budgetPeriod?: BudgetPeriod;
      budgetLimit?: string;
      approvedRecipients?: string[];
      requireHumanApprovalForNewRecipients?: boolean;
      humanApprovalThreshold?: string | null;
      expiresAt?: string | null;
    };

    const validPeriods: BudgetPeriod[] = ["hourly", "daily", "weekly", "monthly"];
    if (!body.budgetPeriod || !validPeriods.includes(body.budgetPeriod)) {
      return Response.json(
        { error: "budgetPeriod must be hourly, daily, weekly, or monthly." },
        { status: 400 },
      );
    }

    const snapshot = updatePolicy(user, agentId, {
      enabled: Boolean(body.enabled),
      maxPerPayment: String(body.maxPerPayment ?? ""),
      minPerPayment: body.minPerPayment ? String(body.minPerPayment) : undefined,
      budgetPeriod: body.budgetPeriod,
      budgetLimit: String(body.budgetLimit ?? ""),
      approvedRecipients: Array.isArray(body.approvedRecipients)
        ? body.approvedRecipients
        : [],
      requireHumanApprovalForNewRecipients: Boolean(
        body.requireHumanApprovalForNewRecipients,
      ),
      humanApprovalThreshold:
        body.humanApprovalThreshold && body.humanApprovalThreshold.trim()
          ? body.humanApprovalThreshold
          : null,
      expiresAt: body.expiresAt ?? null,
    });

    return Response.json(snapshot);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to update policy.";
    return Response.json({ error: message }, { status: 400 });
  }
}
