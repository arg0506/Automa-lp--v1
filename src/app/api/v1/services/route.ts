import { AuthError, requireOwner } from "@/lib/automa/auth";
import { addService } from "@/lib/automa/service";

export async function POST(request: Request) {
  try {
    const user = await requireOwner(request);
    const body = (await request.json()) as {
      name?: string;
      recipientId?: string;
      category?: string;
      unitPrice?: string;
    };
    if (!body.name || !body.recipientId || !body.unitPrice) {
      return Response.json(
        { error: "name, recipientId, and unitPrice are required." },
        { status: 400 },
      );
    }
    const snapshot = addService(user, {
      name: body.name,
      recipientId: body.recipientId,
      category: body.category ?? "Digital Service",
      unitPrice: String(body.unitPrice),
    });
    return Response.json(snapshot, { status: 201 });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const message = err instanceof Error ? err.message : "Failed to add service.";
    return Response.json({ error: message }, { status: 400 });
  }
}
