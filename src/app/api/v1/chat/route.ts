import { AuthError, requireOwner } from "@/lib/automa/auth";
import { checkRateLimit, clientIpFromRequest } from "@/lib/automa/rate-limit";
import {
  buildProposedPayment,
  interpretChatMessage,
  testByokConnection,
  type ByokConfig,
  type ChatHistoryTurn,
  type ChatResponsePayload,
} from "@/lib/automa/chat-agent";
import {
  executeOwnerChatPayment,
  getDashboardSnapshot,
  syncWalletOnChain,
  updateAgentAction,
} from "@/lib/automa/service";

export async function POST(request: Request) {
  try {
    const user = await requireOwner(request);
    const ip = clientIpFromRequest(request);
    const rl = checkRateLimit(`chat:user:${user.id}:${ip}`, 30, 60_000);
    if (!rl.allowed) {
      return Response.json(
        { error: "Too many chat requests. Please wait a moment." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSeconds) } },
      );
    }
    const body = (await request.json()) as {
      action?: "test_key";
      message?: string;
      walletId?: string;
      history?: ChatHistoryTurn[];
      byok?: ByokConfig | null;
      executePayment?: {
        walletId: string;
        recipient: string;
        amountNear: string;
        purpose: string;
        idempotencyKey?: string;
      };
    };

    // 0. Real BYOK connection check — key is NEVER saved or logged server-side
    if (body.action === "test_key") {
      if (!body.byok || !body.byok.apiKey?.trim()) {
        return Response.json(
          { error: "Enter an API key before testing." },
          { status: 400 },
        );
      }
      const verified = await testByokConnection(body.byok);
      return Response.json({
        ok: true,
        provider: verified.provider,
        model: verified.model,
      });
    }

    // 1. Explicit owner confirmation of a proposed transfer card -> REAL on-chain broadcast
    if (body.executePayment) {
      const { snapshot, request: executed } = await executeOwnerChatPayment(
        user,
        body.executePayment,
      );
      const reply =
        executed.status === "confirmed"
          ? `Sent ${executed.amountNear} NEAR to ${executed.recipient} and confirmed on NEAR ${executed.network}.`
          : executed.status === "pending_confirmation"
            ? `Broadcast ${executed.amountNear} NEAR to ${executed.recipient}. Transaction is awaiting finality.`
            : `Transfer failed on-chain: ${executed.reason}`;
      const res: ChatResponsePayload = {
        reply,
        provider: "deterministic",
        engineMode: "local",
        snapshot,
        executedRequest: {
          requestId: executed.requestId,
          status: executed.status,
          txHash: executed.txHash,
          explorerUrl: executed.explorerUrl,
          amountNear: executed.amountNear,
          recipient: executed.recipient,
          reason: executed.reason,
        },
      };
      return Response.json(res);
    }

    const message = String(body.message ?? "").trim();
    if (!message) {
      return Response.json({ error: "Message is required." }, { status: 400 });
    }

    let snapshot = getDashboardSnapshot(user);
    const history = Array.isArray(body.history)
      ? body.history
          .filter(
            (h): h is ChatHistoryTurn =>
              Boolean(h) &&
              (h.role === "user" || h.role === "assistant") &&
              typeof h.content === "string",
          )
          .slice(-10)
      : [];

    const { intent, replyOverride, provider, engineMode, model } =
      await interpretChatMessage(message, snapshot, history, body.byok ?? null);

    if (intent.kind === "send_payment") {
      const proposal = buildProposedPayment(snapshot, intent, body.walletId);
      if (!proposal) {
        return Response.json({
          reply:
            replyOverride ||
            "You don't have a NEAR wallet connected yet. Click Connect wallet in the top bar to link or generate one before sending.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      return Response.json({
        reply:
          replyOverride ||
          `Prepared a ${proposal.amountNear} NEAR transfer to ${proposal.recipient}. Review and confirm below to execute on-chain.`,
        provider,
        engineMode,
        model,
        proposedPayment: proposal,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "sync_wallets") {
      if (snapshot.wallets.length === 0) {
        return Response.json({
          reply:
            replyOverride ||
            "No wallets to sync yet. Connect or generate a NEAR wallet first.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      for (const w of snapshot.wallets) {
        snapshot = await syncWalletOnChain(user, w.id);
      }
      return Response.json({
        reply:
          replyOverride ||
          `Synced ${snapshot.wallets.length} wallet(s) live from NEAR RPC. Total balance: ${snapshot.summary.totalBalanceNear} NEAR (${snapshot.summary.availableNear} NEAR spendable).`,
        provider,
        engineMode,
        model,
        snapshot,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "agent_action") {
      const match = snapshot.agents.find(
        (a) =>
          a.slug === intent.target ||
          a.name.toLowerCase().includes(intent.target),
      );
      if (!match) {
        return Response.json({
          reply: `Couldn't find an agent matching "${intent.target}".`,
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const updated = await updateAgentAction(user, match.id, intent.action);
      return Response.json({
        reply:
          replyOverride ||
          `Agent "${match.slug}" has been ${intent.action === "pause" ? "paused" : "resumed"}.`,
        provider,
        engineMode,
        model,
        snapshot: updated.snapshot,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "none" && replyOverride) {
      return Response.json({
        reply: replyOverride,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "balance") {
      if (snapshot.wallets.length === 0) {
        return Response.json({
          reply:
            "Your treasury is empty because no NEAR wallet is connected yet. Connect or generate a wallet to inspect live on-chain balances.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const lines = snapshot.wallets
        .map(
          (w) =>
            `• ${w.name} (${w.accountId}): ${w.availableNear} NEAR spendable / ${w.totalBalanceNear} total`,
        )
        .join("\n");
      return Response.json({
        reply: `Live treasury balance: ${snapshot.summary.totalBalanceNear} NEAR (${snapshot.summary.availableNear} spendable, ${snapshot.summary.reservedNear} reserved).\n\n${lines}`,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "list_wallets") {
      if (snapshot.wallets.length === 0) {
        return Response.json({
          reply: "No wallets connected yet. Use Connect wallet in the top bar.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const lines = snapshot.wallets
        .map(
          (w) =>
            `• ${w.name} — ${w.accountId} (${w.network}, ${w.custodyType === "connected" ? "watch-only" : "managed key"}, ${w.availableNear} NEAR)`,
        )
        .join("\n");
      return Response.json({
        reply: `Connected wallets (${snapshot.wallets.length}):\n\n${lines}`,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "list_agents") {
      if (snapshot.agents.length === 0) {
        return Response.json({
          reply: "No agents registered yet. Open Agents → New agent to register one.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const lines = snapshot.agents
        .map(
          (a) =>
            `• ${a.slug} (${a.status}) — ${a.spentInPeriodNear} / ${a.budgetLimitNear} NEAR used`,
        )
        .join("\n");
      return Response.json({
        reply: `Registered agents (${snapshot.agents.length}):\n\n${lines}`,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "pending_approvals") {
      const pending = snapshot.requests.filter((r) => r.status === "awaiting_approval");
      if (pending.length === 0) {
        return Response.json({
          reply: "No payments are waiting for approval right now.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const lines = pending
        .map((r) => `• ${r.requestId}: ${r.amountNear} NEAR → ${r.recipient} (${r.agentSlug})`)
        .join("\n");
      return Response.json({
        reply: `${pending.length} payment(s) awaiting approval:\n\n${lines}\n\nOpen the Activity tab to approve or reject.`,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    if (intent.kind === "recent_activity") {
      const recent = snapshot.requests.slice(0, 5);
      if (recent.length === 0) {
        return Response.json({
          reply: "No payment activity recorded yet.",
          provider,
          engineMode,
          model,
        } satisfies ChatResponsePayload);
      }
      const lines = recent
        .map((r) => `• ${r.amountNear} NEAR → ${r.recipient} [${r.status}]`)
        .join("\n");
      return Response.json({
        reply: `Recent activity:\n\n${lines}`,
        provider,
        engineMode,
        model,
      } satisfies ChatResponsePayload);
    }

    return Response.json({
      reply:
        replyOverride ||
        'I can run live commands across your Automa treasury. Add your own OpenAI, Anthropic, Gemini, or OpenRouter API key via the key icon above for full conversational AI, or try:\n• "send 0.01 NEAR to receiver.testnet for API credits"\n• "what is my balance?"\n• "sync my wallets"\n• "list my agents"\n• "pause research-agent"\n• "show pending approvals"',
      provider,
      engineMode,
      model,
    } satisfies ChatResponsePayload);
  } catch (err) {
    if (err instanceof AuthError) {
      return Response.json({ error: err.message }, { status: err.status });
    }
    const msg = err instanceof Error ? err.message : "Chat request failed.";
    return Response.json({ error: msg }, { status: 400 });
  }
}
