import { formatNear } from "./money";
import { isValidNearAccountId } from "./near";
import {
  ESTIMATED_TRANSFER_FEE_YOCTO,
  type DashboardSnapshot,
} from "./types";

export type ByokProvider =
  | "openai"
  | "anthropic"
  | "gemini"
  | "openai_compatible";

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

export interface ChatHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export type ChatIntent =
  | {
      kind: "send_payment";
      amountNear: string;
      recipient: string;
      purpose: string;
    }
  | { kind: "balance" }
  | { kind: "list_wallets" }
  | { kind: "list_agents" }
  | { kind: "pending_approvals" }
  | { kind: "recent_activity" }
  | { kind: "sync_wallets" }
  | { kind: "agent_action"; action: "pause" | "resume"; target: string }
  | { kind: "help" }
  | { kind: "none" };

export interface ProposedPaymentAction {
  walletId: string;
  walletName: string;
  walletAccountId: string;
  network: "testnet" | "mainnet";
  recipient: string;
  amountNear: string;
  estimatedFeeNear: string;
  spendableNear: string;
  purpose: string;
  canSign: boolean;
  warning?: string;
}

export interface ChatResponsePayload {
  reply: string;
  provider: ByokProvider | "deterministic";
  engineMode: "byok" | "server" | "local";
  model?: string;
  proposedPayment?: ProposedPaymentAction;
  snapshot?: DashboardSnapshot;
  executedRequest?: {
    requestId: string;
    status: string;
    txHash: string | null;
    explorerUrl: string | null;
    amountNear: string;
    recipient: string;
    reason: string;
  };
}

export const DEFAULT_BYOK_MODELS: Record<ByokProvider, string> = {
  openai: "gpt-4o-mini",
  anthropic: "claude-3-5-haiku-latest",
  gemini: "gemini-2.0-flash",
  openai_compatible: "openai/gpt-4o-mini",
};

/**
 * Validate custom OpenAI-compatible base URLs to prevent SSRF attacks.
 */
function validateCustomBaseUrl(raw?: string): string {
  const value = (raw || "").trim().replace(/\/+$/, "");
  if (!value) {
    throw new Error("Base URL is required for OpenAI-compatible providers.");
  }
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error("Base URL must be a valid URL (e.g. https://openrouter.ai/api/v1).");
  }
  if (parsed.protocol !== "https:") {
    throw new Error("Custom provider Base URL must use HTTPS.");
  }
  const host = parsed.hostname.toLowerCase();
  const isPrivate =
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.endsWith(".local") ||
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    /^169\.254\./.test(host);
  if (isPrivate) {
    throw new Error("Private or loopback addresses are not allowed for custom Base URLs.");
  }
  return value;
}

/**
 * Build a concise, secret-free treasury context string for the user's LLM.
 * NEVER includes private keys, session tokens, or API keys.
 */
function buildTreasuryContext(snapshot: DashboardSnapshot): string {
  const wallets = snapshot.wallets
    .map(
      (w) =>
        `- ${w.name} (${w.accountId}, ${w.network}, ${w.custodyType === "connected" ? "watch-only" : "managed signing key"}, existsOnChain=${w.accountExistsOnChain}, spendable=${w.availableNear} NEAR, reserved=${w.reservedNear} NEAR)`,
    )
    .join("\n");

  const agents = snapshot.agents
    .map(
      (a) =>
        `- ${a.slug} (${a.name}, status=${a.status}, spent=${a.spentInPeriodNear}/${a.budgetLimitNear} NEAR)`,
    )
    .join("\n");

  const recent = snapshot.requests
    .slice(0, 5)
    .map((r) => `- ${r.requestId}: ${r.amountNear} NEAR -> ${r.recipient} [${r.status}] (${r.purpose})`)
    .join("\n");

  const pendingCount = snapshot.requests.filter(
    (r) => r.status === "awaiting_approval",
  ).length;

  return [
    `Total balance: ${snapshot.summary.totalBalanceNear} NEAR (spendable: ${snapshot.summary.availableNear} NEAR, reserved: ${snapshot.summary.reservedNear} NEAR)`,
    `Pending approvals: ${pendingCount}`,
    `Mainnet enabled: ${snapshot.config.mainnetEnabled}`,
    `Wallets:\n${wallets || "(none connected)"}`,
    `Agents:\n${agents || "(none registered)"}`,
    `Recent activity:\n${recent || "(none yet)"}`,
  ].join("\n\n");
}

function buildSystemPrompt(snapshot: DashboardSnapshot): string {
  return `You are Automa, a calm, concise financial assistant for programmable AI agent payments on NEAR Protocol.

LIVE TREASURY STATE (authoritative, secret-free):
${buildTreasuryContext(snapshot)}

RULES:
1. Be direct, crisp, and accurate. Never invent balances, addresses, or transaction hashes.
2. You CANNOT sign or broadcast transactions directly. When the user asks to send/pay/transfer NEAR, emit a "send_payment" action so Automa displays a confirmation card for the human owner to approve.
3. Always respond with ONLY a valid JSON object matching this exact schema (no markdown fences):
{
  "reply": "Clear natural-language message to the user",
  "action": null
    | { "kind": "send_payment", "amountNear": "0.05", "recipient": "receiver.testnet", "purpose": "short reason" }
    | { "kind": "sync_wallets" }
    | { "kind": "agent_action", "action": "pause" | "resume", "target": "agent-slug" }
}
4. If the user simply asks a question about balances, agents, wallets, history, or NEAR concepts, answer clearly in "reply" and set "action": null.`;
}

function extractJsonObject(raw: string): { reply: string; action: ChatIntent } {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate) as {
      reply?: unknown;
      action?: unknown;
    };
    const reply =
      typeof parsed.reply === "string" && parsed.reply.trim()
        ? parsed.reply.trim()
        : trimmed;
    const rawAction = parsed.action as Record<string, unknown> | null | undefined;
    if (rawAction && typeof rawAction === "object" && typeof rawAction.kind === "string") {
      if (rawAction.kind === "send_payment") {
        const amountNear = String(rawAction.amountNear ?? "").trim();
        const recipient = String(rawAction.recipient ?? "").trim().toLowerCase();
        const purpose = String(rawAction.purpose ?? "Payment initiated via AI Chat").trim();
        if (/^\d+(?:\.\d+)?$/.test(amountNear) && isValidNearAccountId(recipient)) {
          return {
            reply,
            action: { kind: "send_payment", amountNear, recipient, purpose },
          };
        }
      } else if (rawAction.kind === "sync_wallets") {
        return { reply, action: { kind: "sync_wallets" } };
      } else if (rawAction.kind === "agent_action") {
        const act = rawAction.action === "pause" ? "pause" : "resume";
        const target = String(rawAction.target ?? "").trim().toLowerCase();
        if (target) {
          return { reply, action: { kind: "agent_action", action: act, target } };
        }
      }
    }
    return { reply, action: { kind: "none" } };
  } catch {
    return { reply: trimmed, action: { kind: "none" } };
  }
}

async function callOpenAiLike(
  endpointUrl: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatHistoryTurn[],
  message: string,
  jsonMode: boolean,
): Promise<string> {
  const messages = [
    { role: "system", content: systemPrompt },
    ...history.slice(-10).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: message },
  ];

  const payload: Record<string, unknown> = {
    model,
    temperature: 0.2,
    messages,
  };
  if (jsonMode) {
    payload.response_format = { type: "json_object" };
  }

  const res = await fetch(endpointUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(18000),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(
      `Provider error (HTTP ${res.status})${detail ? `: ${detail.slice(0, 180)}` : ""}`,
    );
  }

  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("Provider returned an empty response.");
  return content;
}

async function callAnthropic(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatHistoryTurn[],
  message: string,
): Promise<string> {
  const messages = [
    ...history.slice(-10).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: message },
  ];

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 600,
      temperature: 0.2,
      system: systemPrompt,
      messages,
    }),
    signal: AbortSignal.timeout(18000),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(
      `Anthropic error (HTTP ${res.status})${detail ? `: ${detail.slice(0, 180)}` : ""}`,
    );
  }

  const data = (await res.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };
  const text = data.content?.find((b) => b.type === "text")?.text;
  if (!text) throw new Error("Anthropic returned an empty response.");
  return text;
}

async function callGemini(
  apiKey: string,
  model: string,
  systemPrompt: string,
  history: ChatHistoryTurn[],
  message: string,
): Promise<string> {
  const contents = [
    ...history.slice(-10).map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.content }],
    })),
    { role: "user", parts: [{ text: message }] },
  ];

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        generationConfig: {
          temperature: 0.2,
          responseMimeType: "application/json",
        },
        contents,
      }),
      signal: AbortSignal.timeout(18000),
    },
  );

  if (!res.ok) {
    let detail = "";
    try {
      const errJson = (await res.json()) as { error?: { message?: string } };
      detail = errJson.error?.message || "";
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(
      `Gemini error (HTTP ${res.status})${detail ? `: ${detail.slice(0, 180)}` : ""}`,
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error("Gemini returned an empty response.");
  return text;
}

export async function testByokConnection(
  config: ByokConfig,
): Promise<{ provider: ByokProvider; model: string }> {
  const key = config.apiKey.trim();
  if (!key || key.length < 8) {
    throw new Error("Please enter a valid API key.");
  }
  const model = (config.model || "").trim() || DEFAULT_BYOK_MODELS[config.provider];
  const pingSystem = 'Return ONLY valid JSON: {"reply":"ok","action":null}';

  if (config.provider === "openai") {
    await callOpenAiLike(
      "https://api.openai.com/v1/chat/completions",
      key,
      model,
      pingSystem,
      [],
      "Ping",
      true,
    );
  } else if (config.provider === "anthropic") {
    await callAnthropic(key, model, pingSystem, [], "Ping");
  } else if (config.provider === "gemini") {
    await callGemini(key, model, pingSystem, [], "Ping");
  } else if (config.provider === "openai_compatible") {
    const base = validateCustomBaseUrl(config.baseUrl);
    await callOpenAiLike(
      `${base}/chat/completions`,
      key,
      model,
      pingSystem,
      [],
      "Ping",
      false,
    );
  } else {
    throw new Error("Unsupported AI provider.");
  }

  return { provider: config.provider, model };
}

export async function runByokChat(
  config: ByokConfig,
  snapshot: DashboardSnapshot,
  message: string,
  history: ChatHistoryTurn[],
): Promise<{
  reply: string;
  intent: ChatIntent;
  provider: ByokProvider;
  model: string;
}> {
  const key = config.apiKey.trim();
  if (!key) throw new Error("API key is missing.");
  const model = (config.model || "").trim() || DEFAULT_BYOK_MODELS[config.provider];
  const systemPrompt = buildSystemPrompt(snapshot);

  let raw: string;
  if (config.provider === "openai") {
    raw = await callOpenAiLike(
      "https://api.openai.com/v1/chat/completions",
      key,
      model,
      systemPrompt,
      history,
      message,
      true,
    );
  } else if (config.provider === "anthropic") {
    raw = await callAnthropic(key, model, systemPrompt, history, message);
  } else if (config.provider === "gemini") {
    raw = await callGemini(key, model, systemPrompt, history, message);
  } else if (config.provider === "openai_compatible") {
    const base = validateCustomBaseUrl(config.baseUrl);
    raw = await callOpenAiLike(
      `${base}/chat/completions`,
      key,
      model,
      systemPrompt,
      history,
      message,
      false,
    );
  } else {
    throw new Error("Unsupported AI provider.");
  }

  const parsed = extractJsonObject(raw);
  return {
    reply: parsed.reply,
    intent: parsed.action,
    provider: config.provider,
    model,
  };
}

/**
 * Deterministic natural-language parser used when neither BYOK nor server LLM
 * key is configured — zero mocks, real parsing + real backend execution.
 */
function parseDeterministicIntent(text: string): ChatIntent {
  const cleaned = text.trim();
  const lower = cleaned.toLowerCase();

  const sendMatch =
    cleaned.match(
      /(?:send|pay|transfer|give)\s+(\d+(?:\.\d+)?)\s*(?:near)?\s*(?:to)?\s+([a-z0-9._-]{2,64})(?:\s+(?:for|memo|purpose|because|—|-)\s+(.+))?/i,
    ) ||
    cleaned.match(
      /(?:send|pay|transfer)\s+([a-z0-9._-]{2,64})\s+(\d+(?:\.\d+)?)\s*(?:near)?(?:\s+(?:for|memo)\s+(.+))?/i,
    );

  if (sendMatch) {
    const firstIsAmount = /^\d+(?:\.\d+)?$/.test(sendMatch[1]);
    const amountNear = firstIsAmount ? sendMatch[1] : sendMatch[2];
    const recipient = (firstIsAmount ? sendMatch[2] : sendMatch[1]).toLowerCase();
    const purpose = (sendMatch[3] || "Payment initiated via AI Chat").trim();
    if (isValidNearAccountId(recipient)) {
      return { kind: "send_payment", amountNear, recipient, purpose };
    }
  }

  const agentMatch = lower.match(/(pause|stop|resume|start|unpause)\s+(?:agent\s+)?([a-z0-9-]+)/i);
  if (agentMatch) {
    const action =
      agentMatch[1] === "pause" || agentMatch[1] === "stop" ? "pause" : "resume";
    return { kind: "agent_action", action, target: agentMatch[2].toLowerCase() };
  }

  if (/sync|refresh/.test(lower) && /wallet|balance/.test(lower)) {
    return { kind: "sync_wallets" };
  }
  if (/pending|approval|approve|review/.test(lower)) {
    return { kind: "pending_approvals" };
  }
  if (/recent|history|activity|transactions|txs/.test(lower)) {
    return { kind: "recent_activity" };
  }
  if (/wallet|wallets|address/.test(lower) && !/balance/.test(lower)) {
    return { kind: "list_wallets" };
  }
  if (/agent|agents|bots/.test(lower)) {
    return { kind: "list_agents" };
  }
  if (/balance|how much|funds|treasury|money/.test(lower)) {
    return { kind: "balance" };
  }

  return { kind: "help" };
}

export async function interpretChatMessage(
  message: string,
  snapshot: DashboardSnapshot,
  history: ChatHistoryTurn[],
  byok?: ByokConfig | null,
): Promise<{
  intent: ChatIntent;
  replyOverride?: string;
  provider: ByokProvider | "deterministic";
  engineMode: "byok" | "server" | "local";
  model?: string;
}> {
  // 1. User's own BYOK API key takes top priority (never falls back silently on key error!)
  if (byok && byok.apiKey && byok.apiKey.trim()) {
    const out = await runByokChat(byok, snapshot, message, history);
    return {
      intent: out.intent,
      replyOverride: out.reply,
      provider: out.provider,
      engineMode: "byok",
      model: out.model,
    };
  }

  // 2. Optional server-level env keys
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    try {
      const out = await runByokChat(
        {
          provider: "openai",
          apiKey: openAiKey,
          model: process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini",
        },
        snapshot,
        message,
        history,
      );
      return {
        intent: out.intent,
        replyOverride: out.reply,
        provider: "openai",
        engineMode: "server",
        model: out.model,
      };
    } catch {
      // fall through to local deterministic command parser
    }
  }

  const geminiKey = process.env.GEMINI_API_KEY?.trim();
  if (geminiKey) {
    try {
      const out = await runByokChat(
        {
          provider: "gemini",
          apiKey: geminiKey,
          model: process.env.GEMINI_MODEL?.trim() || "gemini-2.0-flash",
        },
        snapshot,
        message,
        history,
      );
      return {
        intent: out.intent,
        replyOverride: out.reply,
        provider: "gemini",
        engineMode: "server",
        model: out.model,
      };
    } catch {
      // fall through
    }
  }

  return {
    intent: parseDeterministicIntent(message),
    provider: "deterministic",
    engineMode: "local",
  };
}

export function buildProposedPayment(
  snapshot: DashboardSnapshot,
  intent: Extract<ChatIntent, { kind: "send_payment" }>,
  preferredWalletId?: string,
): ProposedPaymentAction | null {
  if (snapshot.wallets.length === 0) return null;

  const chosen =
    snapshot.wallets.find((w) => w.id === preferredWalletId) ||
    snapshot.wallets.find((w) => w.custodyType === "custodial" && w.accountExistsOnChain) ||
    snapshot.wallets.find((w) => w.custodyType === "custodial") ||
    snapshot.wallets[0];

  const canSign = chosen.custodyType === "custodial" && chosen.accountExistsOnChain;
  let warning: string | undefined;
  if (chosen.custodyType !== "custodial") {
    warning =
      "This wallet is connected watch-only (no signing key stored). Import its FullAccess key or create a managed testnet wallet to send directly from chat.";
  } else if (!chosen.accountExistsOnChain) {
    warning = `This wallet is not funded on NEAR ${chosen.network} yet. Fund ${chosen.accountId} and sync balance first.`;
  }

  return {
    walletId: chosen.id,
    walletName: chosen.name,
    walletAccountId: chosen.accountId,
    network: chosen.network,
    recipient: intent.recipient,
    amountNear: intent.amountNear,
    estimatedFeeNear: formatNear(ESTIMATED_TRANSFER_FEE_YOCTO, 6),
    spendableNear: chosen.availableNear,
    purpose: intent.purpose,
    canSign,
    warning,
  };
}
