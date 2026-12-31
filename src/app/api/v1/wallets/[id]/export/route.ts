import { AuthError, requireOwner } from "@/lib/automa/auth";
import { exportWalletPrivateKey } from "@/lib/automa/service";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const user = await requireOwner(request);
    const { id } = await context.params;
    const body = (await request.json()) as { password?: string };
    if (!body.password) {
      return Response.json(
        { error: "Account password is required to export a private key." },
        { status: 400 },
      );
    }
    const exported = exportWalletPrivateKey(user, id, body.password);
    return Response.json(exported, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Key export failed.";
    return Response.json({ error: msg }, { status: 403 });
  }
}
