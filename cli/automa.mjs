#!/usr/bin/env node
/**
 * Automa CLI — Claude Code–style terminal agent for multi-chain treasury,
 * live RPC inspection, fail-closed USD policy previews, and policy-gated
 * NEAR payments using your own LLM API key (OpenAI, Anthropic, Gemini, or
 * any OpenAI-compatible endpoint such as OpenRouter / Groq / Ollama).
 */

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import readline from "node:readline/promises";
import { stdin as input, stdout as output } from "node:process";

const VERSION = "0.1.0";
const CONFIG_DIR = path.join(os.homedir(), ".automa");
const CONFIG_PATH = path.join(CONFIG_DIR, "config.json");
const DEFAULT_AUTOMA_URL = "https://automa-landing-omega.vercel.app";

const PROVIDERS = {
  anthropic: {
    label: "Anthropic (Claude)",
    defaultModel: "claude-3-5-haiku-latest",
    keyHint: "sk-ant-...",
  },
  openai: {
    label: "OpenAI",
    defaultModel: "gpt-4o-mini",
    keyHint: "sk-proj-...",
  },
  gemini: {
    label: "Google Gemini",
    defaultModel: "gemini-2.0-flash",
    keyHint: "AIza...",
  },
  openai_compatible: {
    label: "OpenRouter / Custom OpenAI-compatible",
    defaultModel: "openai/gpt-4o-mini",
    keyHint: "sk-or-v1-...",
  },
};

// True-color RGB triad echoing Automa's landing particle horizon (teal · indigo · plum)
const TTY = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const c = {
  reset: TTY ? "\x1b[0m" : "",
  bold: TTY ? "\x1b[1m" : "",
  dim: TTY ? "\x1b[2m" : "",
  teal: TTY ? "\x1b[38;2;104;168;160m" : "",
  indigo: TTY ? "\x1b[38;2;143;164;220m" : "",
  plum: TTY ? "\x1b[38;2;229;183;213m" : "",
  slate: TTY ? "\x1b[38;2;142;152;154m" : "",
  ink: TTY ? "\x1b[38;2;234;238;238m" : "",
  green: TTY ? "\x1b[38;2;114;201;146m" : "",
  red: TTY ? "\x1b[38;2;224;122;133m" : "",
  amber: TTY ? "\x1b[38;2;238;188;104m" : "",
};

const TRIAD = [
  [104, 168, 160], // #68A8A0 teal
  [143, 164, 220], // #8FA4DC periwinkle
  [229, 183, 213], // #E5B7D5 dusty plum
];

function triadColor(t, alpha = 1) {
  if (!TTY) return "";
  const clamped = Math.max(0, Math.min(1, t));
  const scaled = clamped * (TRIAD.length - 1);
  const idx = Math.min(TRIAD.length - 2, Math.floor(scaled));
  const local = scaled - idx;
  const a = TRIAD[idx];
  const b = TRIAD[idx + 1];
  const r = Math.round((a[0] + (b[0] - a[0]) * local) * alpha + 23 * (1 - alpha));
  const g = Math.round((a[1] + (b[1] - a[1]) * local) * alpha + 28 * (1 - alpha));
  const bl = Math.round((a[2] + (b[2] - a[2]) * local) * alpha + 29 * (1 - alpha));
  return `\x1b[38;2;${r};${g};${bl}m`;
}

function maskSecret(val) {
  if (!val) return `${c.dim}(not set)${c.reset}`;
  if (val.length <= 10) return "••••••••";
  return `${val.slice(0, 6)}…${val.slice(-4)}`;
}

function loadConfig() {
  try {
    if (!fs.existsSync(CONFIG_PATH)) return {};
    const raw = fs.readFileSync(CONFIG_PATH, "utf8");
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveConfig(cfg) {
  if (!fs.existsSync(CONFIG_DIR)) {
    fs.mkdirSync(CONFIG_DIR, { recursive: true, mode: 0o700 });
  }
  fs.writeFileSync(CONFIG_PATH, `${JSON.stringify(cfg, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  try {
    fs.chmodSync(CONFIG_PATH, 0o600);
  } catch {
    // ignore on platforms without POSIX chmod
  }
}

function normalizeUrl(raw) {
  return String(raw || DEFAULT_AUTOMA_URL).trim().replace(/\/+$/, "");
}

function getEffectiveConfig() {
  const saved = loadConfig();
  return {
    provider: process.env.AUTOMA_CLI_PROVIDER || saved.provider || "anthropic",
    apiKey:
      process.env.AUTOMA_CLI_API_KEY ||
      saved.apiKey ||
      process.env.ANTHROPIC_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.GEMINI_API_KEY ||
      "",
    model: process.env.AUTOMA_CLI_MODEL || saved.model || "",
    baseUrl:
      process.env.AUTOMA_CLI_BASE_URL ||
      saved.baseUrl ||
      "https://openrouter.ai/api/v1",
    automaUrl: normalizeUrl(
      process.env.AUTOMA_API_URL || saved.automaUrl || DEFAULT_AUTOMA_URL,
    ),
    agentKey: process.env.AUTOMA_AGENT_KEY || saved.agentKey || "",
    defaultChain: saved.defaultChain || "near:testnet",
  };
}

function getBannerWidth() {
  const cols = Number(process.stdout.columns || 76);
  return Math.max(46, Math.min(68, cols - 4));
}

function gradientRule(width) {
  if (!TTY) return `  ${"─".repeat(width)}`;
  let out = "  ";
  for (let i = 0; i < width; i++) {
    const t = i / Math.max(1, width - 1);
    const fade = Math.sin(t * Math.PI);
    out += `${triadColor(t, 0.28 + 0.65 * fade)}─`;
  }
  return `${out}${c.reset}`;
}

/**
 * Generates a delicate stippled particle horizon echoing Automa's landing hero.
 */
function buildParticleHorizonLines(width, phase = 0) {
  const rows = 5;
  const glyphs = [" ", "·", "‧", "˙", "◦", "•"];
  const lines = [];

  for (let r = 0; r < rows; r++) {
    const rowNorm = r / (rows - 1); // 0 = top mist, 1 = dense crest base
    let line = "  ";
    for (let x = 0; x < width; x++) {
      const u = x / Math.max(1, width - 1);
      // Center-weighted rolling horizon crest with organic harmonic undulation
      const edgeFade = Math.sin(u * Math.PI);
      const ridge =
        0.55 * Math.sin(u * Math.PI * 2.4 + phase) +
        0.28 * Math.sin(u * Math.PI * 5.2 - phase * 1.4) +
        0.17 * Math.cos(u * Math.PI * 9.0 + r * 0.9);
      const targetHeight = 0.22 + 0.72 * rowNorm + ridge * 0.16;

      // Deterministic pseudo-random stipple so the field looks hand-dithered
      const hash = Math.abs(Math.sin((x + 1) * 12.9898 + (r + 1) * 78.233 + phase * 3.1) * 43758.5453) % 1;
      const density = targetHeight * (0.28 + 0.82 * edgeFade);
      const energy = density - hash * 0.68;

      if (energy <= 0.08) {
        line += " ";
      } else {
        const gIdx = Math.min(glyphs.length - 1, Math.max(1, Math.floor(energy * glyphs.length)));
        const ch = glyphs[gIdx];
        if (!TTY) {
          line += ch;
        } else {
          const brightness = Math.min(1, 0.25 + energy * 0.85 * edgeFade);
          line += `${triadColor(u, brightness)}${ch}`;
        }
      }
    }
    lines.push(`${line}${c.reset}`);
  }
  return lines;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Exact silhouette sampled from public/automa-mark-light.png (22×16 -> 8 half-block rows)
const AUTOMA_LOGO = [
  "        ▄████▄        ",
  "      ▄████████       ",
  "     ▄████▀▀████      ",
  "    ▄████   ▀████     ",
  "   ▄███▀ ▄▄███████▄   ",
  "  █████████▀▀ ▀█████▄ ",
  " ████████▀      █████ ",
  " ▀████▀         ▀███▀ ",
];

function renderLogoLine(lineIdx, shimmerOffset = 0) {
  const raw = AUTOMA_LOGO[lineIdx] || "";
  if (!TTY) return raw;
  let out = "";
  const len = raw.length;
  for (let i = 0; i < len; i++) {
    const ch = raw[i];
    if (ch === " ") {
      out += " ";
    } else {
      // Smooth diagonal teal -> periwinkle -> dusty plum sheen across the mark
      const t = Math.max(
        0,
        Math.min(1, (i / Math.max(1, len - 1)) * 0.72 + (lineIdx / 7) * 0.28 + shimmerOffset),
      );
      out += `${triadColor(t, 1)}${ch}`;
    }
  }
  return `${out}${c.reset}`;
}

function renderBannerText(cfg, width, phase = 0) {
  const meta = PROVIDERS[cfg.provider] ?? PROVIDERS.anthropic;
  const model = cfg.model || meta.defaultModel;
  const host = cfg.automaUrl.replace(/^https?:\/\//, "");
  const horizon = buildParticleHorizonLines(width, phase);
  const shimmer = Math.sin(phase * 1.4) * 0.12;
  const sideBySide = width >= 56;

  const infoLines = [
    "",
    `${c.bold}${c.ink}Automa${c.reset}  ${c.slate}open beta · v${VERSION}${c.reset}`,
    `${c.dim}Policy-controlled AI agent treasury${c.reset}`,
    `${c.dim}15 networks · 5 chain families${c.reset}`,
    "",
    `${c.slate}model ${c.reset} ${c.indigo}${model}${c.reset} ${c.dim}· key${c.reset} ${maskSecret(cfg.apiKey)}`,
    `${c.slate}server${c.reset} ${c.ink}${host}${c.reset}`,
    `${c.slate}agent ${c.reset} ${maskSecret(cfg.agentKey)}`,
  ];

  const headerLines = sideBySide
    ? AUTOMA_LOGO.map(
        (_, i) => `  ${renderLogoLine(i, shimmer)}   ${infoLines[i] || ""}`,
      )
    : [
        ...AUTOMA_LOGO.map((_, i) => `  ${renderLogoLine(i, shimmer)}`),
        "",
        ...infoLines.filter(Boolean).map((l) => `  ${l}`),
      ];

  return [
    "",
    ...headerLines,
    "",
    gradientRule(width),
    ...horizon,
    gradientRule(width),
    `  ${c.dim}ask naturally, or type${c.reset} ${c.plum}/help${c.reset} ${c.dim}·${c.reset} ${c.plum}/config${c.reset} ${c.dim}·${c.reset} ${c.plum}/prices${c.reset} ${c.dim}·${c.reset} ${c.plum}/chains${c.reset}`,
    "",
  ];
}

function printBanner(cfg) {
  const width = getBannerWidth();
  console.log(renderBannerText(cfg, width, 0.35).join("\n"));
}

async function printAnimatedBanner(cfg) {
  const width = getBannerWidth();
  if (!TTY) {
    printBanner(cfg);
    return;
  }
  const frames = 6;
  for (let i = 0; i < frames; i++) {
    const phase = 0.35 + (frames - 1 - i) * 0.28;
    const text = renderBannerText(cfg, width, phase).join("\n");
    if (i > 0) {
      // Move cursor back up to redraw only the banner lines cleanly
      process.stdout.write(`\x1b[${text.split("\n").length}A`);
    }
    process.stdout.write(`${text}\n`);
    if (i < frames - 1) await sleep(55);
  }
}

function printHelp() {
  console.log(`
${c.bold}Commands${c.reset}
  ${c.plum}/help${c.reset}                                      Show this help
  ${c.plum}/config${c.reset}                                    Configure provider, API key, model, server & agent key
  ${c.plum}/config show${c.reset}                               Show current configuration (secrets masked)
  ${c.plum}/config reset${c.reset}                              Delete saved ~/.automa/config.json
  ${c.plum}/model <name>${c.reset}                              Switch active LLM model
  ${c.plum}/status${c.reset}                                    Live backend health & oracle status
  ${c.plum}/chains [family]${c.reset}                           List supported networks (near|evm|svm|utxo|move)
  ${c.plum}/prices [refresh]${c.reset}                          Show live USD oracle prices
  ${c.plum}/balance <chainId> <address> [asset]${c.reset}       Inspect live on-chain balance & fee
  ${c.plum}/tx <chainId> <txHash>${c.reset}                     Check live transaction finality
  ${c.plum}/budget <chain> <asset> <amt> <cap> <day> [spent]${c.reset}  Preview fail-closed USD policy check
  ${c.plum}/pay <amount> <recipient> [purpose]${c.reset}        Submit policy-gated payment (confirms [y/N])
  ${c.plum}/clear${c.reset}                                     Clear screen & reset conversation history
  ${c.plum}/exit${c.reset}                                      Quit Automa CLI

${c.bold}One-shot Usage${c.reset}
  automa config                              Run interactive setup wizard
  automa status                              Check live Automa health
  automa chains [family]                     List 15 supported networks
  automa prices                              Print live USD prices
  automa balance <chainId> <addr> [asset]    Inspect live wallet balance
  automa ask "<prompt>"                      Run one natural-language prompt with tools
`);
}

async function apiJson(cfg, route, options = {}) {
  const url = `${cfg.automaUrl}${route}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    signal: AbortSignal.timeout(15_000),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { ok: res.ok, status: res.status, data };
}

function logTool(name, detail) {
  console.log(`  ${c.teal}◦${c.reset} ${c.ink}${name}${c.reset} ${c.dim}· ${detail}${c.reset}`);
}

async function toolStatus(cfg) {
  logTool("health", cfg.automaUrl);
  const res = await apiJson(cfg, "/api/v1/health");
  if (!res.ok) return { error: `HTTP ${res.status}`, details: res.data };
  return res.data;
}

async function toolChains(cfg, family) {
  logTool("chains", family || "all");
  const res = await apiJson(cfg, "/api/v1/chains");
  if (!res.ok) return { error: `HTTP ${res.status}` };
  const all = res.data.chains || [];
  return family ? all.filter((ch) => ch.family === family.toLowerCase()) : all;
}

async function toolPrices(cfg, refresh = false) {
  logTool("prices", refresh ? "refresh=1" : "cached");
  const res = await apiJson(cfg, `/api/v1/chains/prices${refresh ? "?refresh=1" : ""}`);
  if (!res.ok && !res.data?.prices) return { error: res.data?.error || `HTTP ${res.status}` };
  return res.data;
}

async function toolBalance(cfg, chainId, address, asset) {
  logTool("inspect_balance", `${chainId}, ${address}${asset ? `, ${asset}` : ""}`);
  const res = await apiJson(cfg, "/api/v1/chains/inspect", {
    method: "POST",
    body: JSON.stringify({ chainId, address, ...(asset ? { asset } : {}) }),
  });
  if (!res.ok && !res.data?.balance) {
    return { error: res.data?.error || res.data?.detail || `HTTP ${res.status}` };
  }
  return res.data;
}

async function toolTx(cfg, chainId, txHash) {
  logTool("check_tx", `${chainId}, ${txHash.slice(0, 14)}…`);
  const res = await apiJson(cfg, "/api/v1/chains/tx-status", {
    method: "POST",
    body: JSON.stringify({ chainId, txHash }),
  });
  if (!res.ok && !res.data?.status) {
    return { error: res.data?.error || `HTTP ${res.status}` };
  }
  return res.data;
}

async function toolBudget(cfg, args) {
  logTool("budget_check", `${args.chainId} ${args.amount} ${args.asset} <= $${args.maxPerTxUsd}`);
  const res = await apiJson(cfg, "/api/v1/chains/budget-check", {
    method: "POST",
    body: JSON.stringify(args),
  });
  return res.data;
}

async function submitGatedPayment(cfg, rl, { amount, recipient, purpose, network = "testnet" }) {
  if (!cfg.agentKey) {
    console.log(
      `  ${c.red}✗${c.reset} No agent API key configured. Run ${c.plum}/config${c.reset} to add your ${c.dim}aut_test_...${c.reset} key.`,
    );
    return null;
  }

  console.log("");
  console.log(`  ${c.amber}▲ Payment Approval Required${c.reset}`);
  console.log(`    ${c.dim}amount${c.reset}    ${c.bold}${amount} NEAR${c.reset}`);
  console.log(`    ${c.dim}recipient${c.reset} ${recipient}`);
  console.log(`    ${c.dim}network${c.reset}   ${network}`);
  console.log(`    ${c.dim}purpose${c.reset}   ${purpose}`);
  console.log(`    ${c.dim}server${c.reset}    ${cfg.automaUrl}`);

  const ans = (await rl.question(`  ${c.bold}Send payment request to policy engine? [y/N]${c.reset} `))
    .trim()
    .toLowerCase();
  if (ans !== "y" && ans !== "yes") {
    console.log(`  ${c.dim}Cancelled. Nothing was sent.${c.reset}\n`);
    return { cancelled: true };
  }

  logTool("submit_payment", `${amount} NEAR -> ${recipient}`);
  const res = await apiJson(cfg, "/api/v1/payments/requests", {
    method: "POST",
    headers: { "x-agent-key": cfg.agentKey },
    body: JSON.stringify({
      idempotency_key: `cli-${randomUUID()}`,
      network,
      asset: "NEAR",
      recipient,
      amount: String(amount),
      purpose,
    }),
  });
  return res.data;
}

// ---------- Pretty Printers ----------

function renderStatus(d) {
  if (d.error) {
    console.log(`  ${c.red}✗${c.reset} Status check failed: ${d.error}`);
    return;
  }
  const ok = d.status === "ok";
  console.log(
    `  ${ok ? `${c.green}●` : `${c.amber}●`}${c.reset} ${c.bold}${String(d.status).toUpperCase()}${c.reset}  ${d.networks} networks · ${(d.families || []).join(", ")}`,
  );
  console.log(
    `    ${c.dim}persistence${c.reset} ${d.persistence}  ${c.dim}mainnet${c.reset} ${d.mainnetEnabled ? "enabled" : "locked"}  ${c.dim}oracle${c.reset} ${d.oracle?.ok ? `${c.green}${d.oracle.source}${c.reset}` : `${c.red}degraded${c.reset}`}`,
  );
}

function renderChains(chains) {
  if (!Array.isArray(chains)) {
    console.log(`  ${c.red}✗${c.reset} ${chains?.error || "Failed to load chains."}`);
    return;
  }
  console.log("");
  for (const ch of chains) {
    const mode = ch.capabilities?.directSigning
      ? `${c.green}live signing${c.reset}`
      : `${c.dim}read + MPC prep${c.reset}`;
    console.log(
      `  ${c.indigo}${ch.chainId.padEnd(40)}${c.reset} ${ch.name.padEnd(18)} ${ch.family.padEnd(5)} ${mode}`,
    );
  }
  console.log("");
}

function renderPrices(d) {
  if (!d?.prices || Object.keys(d.prices).length === 0) {
    console.log(`  ${c.red}✗${c.reset} ${d?.error || "Prices unavailable."}`);
    return;
  }
  console.log("");
  for (const p of Object.values(d.prices)) {
    const age = `${p.ageSeconds}s`;
    console.log(
      `  ${c.bold}${String(p.symbol).padEnd(6)}${c.reset} ${c.teal}${String(p.priceUsdFormatted).padEnd(12)}${c.reset} ${c.dim}${p.source} · ${age} old${p.stale ? " (stale)" : ""}${c.reset}`,
    );
  }
  console.log("");
}

function renderBalance(d) {
  if (d.error) {
    console.log(`  ${c.red}✗${c.reset} ${d.error}`);
    return;
  }
  if (d.addressValid === false) {
    console.log(`  ${c.red}✗${c.reset} Invalid address for ${d.chain?.name || "chain"}.`);
    return;
  }
  if (d.balance) {
    console.log(
      `  ${c.green}✓${c.reset} ${c.bold}${d.balance.amountFormatted} ${d.balance.symbol}${c.reset} ${c.dim}on ${d.chain?.name} (${d.balance.rpcSource})${c.reset}`,
    );
  }
  if (d.fee) {
    console.log(
      `    ${c.dim}est. fee${c.reset} ${d.fee.estimatedFeeFormatted} ${d.fee.assetSymbol}${d.fee.isFallback ? " [fallback]" : ""}`,
    );
  }
  if (d.balance?.explorerAddressUrl) {
    console.log(`    ${c.dim}explorer${c.reset} ${d.balance.explorerAddressUrl}`);
  }
}

function renderTx(d) {
  if (d.error) {
    console.log(`  ${c.red}✗${c.reset} ${d.error}`);
    return;
  }
  const color =
    d.status === "confirmed"
      ? c.green
      : d.status === "failed"
        ? c.red
        : d.status === "pending"
          ? c.amber
          : c.dim;
  console.log(`  ${color}● ${String(d.status).toUpperCase()}${c.reset}  ${d.detail}`);
  if (d.explorerTxUrl) console.log(`    ${c.dim}explorer${c.reset} ${d.explorerTxUrl}`);
}

function renderBudget(d) {
  if (d.error) {
    console.log(`  ${c.red}✗${c.reset} ${d.error}`);
    return;
  }
  const badge = d.allowed ? `${c.green}ALLOWED${c.reset}` : `${c.red}REJECTED (fail-closed)${c.reset}`;
  console.log(`  ${badge}  ${d.reason}`);
  for (const s of d.steps || []) {
    const icon = s.status === "pass" ? `${c.green}✓${c.reset}` : `${c.red}✗${c.reset}`;
    console.log(`    ${icon} ${s.step}. ${s.name} ${c.dim}— ${s.detail}${c.reset}`);
  }
}

function renderPaymentResult(d) {
  if (!d || d.cancelled) return;
  if (d.error || !d.status) {
    console.log(`  ${c.red}✗${c.reset} ${d.error || d.reason || "Payment failed."}`);
    return;
  }
  const color =
    d.status === "confirmed"
      ? c.green
      : d.status === "awaiting_approval" || d.status === "pending_confirmation"
        ? c.amber
        : c.red;
  console.log(`  ${color}● ${String(d.status).toUpperCase()}${c.reset}  ${d.reason}`);
  if (d.request_id) console.log(`    ${c.dim}request${c.reset} ${d.request_id}`);
  if (d.explorer_url) console.log(`    ${c.dim}explorer${c.reset} ${d.explorer_url}`);
}

// ---------- Interactive Setup Wizard ----------

async function runConfigWizard(rl) {
  const existing = loadConfig();
  console.log(`\n${c.bold}Configure Automa CLI${c.reset} ${c.dim}(saved to ${CONFIG_PATH} with mode 0600)${c.reset}\n`);
  console.log("  1) Anthropic (Claude)");
  console.log("  2) OpenAI");
  console.log("  3) Google Gemini");
  console.log("  4) OpenRouter / Custom OpenAI-compatible\n");

  const provChoice = (await rl.question(`  Provider [1-4] (${existing.provider || "anthropic"}): `)).trim();
  const provider =
    provChoice === "1"
      ? "anthropic"
      : provChoice === "2"
        ? "openai"
        : provChoice === "3"
          ? "gemini"
          : provChoice === "4"
            ? "openai_compatible"
            : existing.provider || "anthropic";

  const meta = PROVIDERS[provider];
  const keyPrompt = existing.apiKey
    ? `  ${meta.label} API key [Enter to keep ${maskSecret(existing.apiKey)}]: `
    : `  ${meta.label} API key (${meta.keyHint}): `;
  const apiKeyInput = (await rl.question(keyPrompt)).trim();
  const apiKey = apiKeyInput || existing.apiKey || "";

  const defaultModel = existing.provider === provider && existing.model ? existing.model : meta.defaultModel;
  const model = (await rl.question(`  Model (${defaultModel}): `)).trim() || defaultModel;

  let baseUrl = existing.baseUrl || "https://openrouter.ai/api/v1";
  if (provider === "openai_compatible") {
    baseUrl = (await rl.question(`  OpenAI-compatible Base URL (${baseUrl}): `)).trim() || baseUrl;
  }

  const automaUrl = normalizeUrl(
    (await rl.question(`  Automa Server URL (${existing.automaUrl || DEFAULT_AUTOMA_URL}): `)).trim() ||
      existing.automaUrl ||
      DEFAULT_AUTOMA_URL,
  );

  const agentPrompt = existing.agentKey
    ? `  Optional Agent API Key [Enter to keep ${maskSecret(existing.agentKey)}]: `
    : `  Optional Agent API Key (aut_test_..., press Enter to skip): `;
  const agentInput = (await rl.question(agentPrompt)).trim();
  const agentKey = agentInput || existing.agentKey || "";

  const next = { provider, apiKey, model, baseUrl, automaUrl, agentKey };
  saveConfig(next);
  console.log(`\n  ${c.green}✓${c.reset} Saved configuration to ${c.dim}${CONFIG_PATH}${c.reset}\n`);
  return next;
}

// ---------- BYOK LLM Client with Tool Loop ----------

const SYSTEM_PROMPT = `You are Automa CLI, a sharp, concise terminal assistant for Automa — policy-controlled financial infrastructure for autonomous AI agents across 15 network configs (NEAR, EVM, Solana, Bitcoin, Sui).

You can call tools by replying with ONLY a single JSON object matching:
{"tool": "<name>", "args": { ... }}

Available tools:
- get_status: {}
- list_chains: { "family"?: "near" | "evm" | "svm" | "utxo" | "move" }
- get_prices: { "refresh"?: boolean }
- inspect_balance: { "chainId": string, "address": string, "asset"?: string }
- check_tx: { "chainId": string, "txHash": string }
- budget_check: { "chainId": string, "asset": string, "amount": string, "maxPerTxUsd": string, "dailyBudgetUsd": string, "spent24hUsd"?: string }
- propose_payment: { "amount": string, "recipient": string, "purpose": string, "network"?: "testnet" | "mainnet" }

Rules:
- When a user asks for live prices, balances, tx status, chains, or budget checks, emit the JSON tool call first so you answer with real data.
- Never invent balances, prices, or tx hashes.
- Keep final answers crisp, structured, and terminal-friendly (no heavy markdown bloat).`;

async function callLlm(cfg, messages) {
  if (!cfg.apiKey) {
    throw new Error("No LLM API key configured. Run /config first.");
  }
  const meta = PROVIDERS[cfg.provider] ?? PROVIDERS.anthropic;
  const model = cfg.model || meta.defaultModel;

  if (cfg.provider === "anthropic") {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": cfg.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model,
        max_tokens: 1024,
        system: SYSTEM_PROMPT,
        messages: messages.map((m) => ({
          role: m.role === "assistant" ? "assistant" : "user",
          content: m.content,
        })),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || `Anthropic HTTP ${res.status}`);
    return json?.content?.[0]?.text || "";
  }

  if (cfg.provider === "gemini") {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
      }),
      signal: AbortSignal.timeout(30_000),
    });
    const json = await res.json();
    if (!res.ok) throw new Error(json?.error?.message || `Gemini HTTP ${res.status}`);
    return json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
  }

  // OpenAI & OpenAI-compatible (OpenRouter, Groq, Ollama, etc.)
  const base =
    cfg.provider === "openai"
      ? "https://api.openai.com/v1"
      : String(cfg.baseUrl || "https://openrouter.ai/api/v1").replace(/\/+$/, "");
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.2,
      messages: [{ role: "system", content: SYSTEM_PROMPT }, ...messages],
    }),
    signal: AbortSignal.timeout(30_000),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error?.message || `Provider HTTP ${res.status}`);
  return json?.choices?.[0]?.message?.content || "";
}

function tryParseToolCall(text) {
  const trimmed = text.trim();
  const match = trimmed.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[0]);
    if (parsed && typeof parsed.tool === "string" && parsed.args && typeof parsed.args === "object") {
      return { tool: parsed.tool, args: parsed.args };
    }
  } catch {
    return null;
  }
  return null;
}

async function runAgentTurn(cfg, rl, history, userText) {
  history.push({ role: "user", content: userText });

  for (let step = 0; step < 3; step++) {
    process.stdout.write(`  ${c.dim}thinking…${c.reset}`);
    let reply;
    try {
      reply = await callLlm(cfg, history);
    } finally {
      if (TTY) process.stdout.write("\r\x1b[2K");
      else process.stdout.write("\n");
    }

    const toolCall = tryParseToolCall(reply);
    if (!toolCall) {
      history.push({ role: "assistant", content: reply });
      console.log(`\n${reply.trim()}\n`);
      return;
    }

    let toolResult;
    switch (toolCall.tool) {
      case "get_status":
        toolResult = await toolStatus(cfg);
        break;
      case "list_chains":
        toolResult = await toolChains(cfg, toolCall.args.family);
        break;
      case "get_prices":
        toolResult = await toolPrices(cfg, Boolean(toolCall.args.refresh));
        break;
      case "inspect_balance":
        toolResult = await toolBalance(
          cfg,
          String(toolCall.args.chainId || ""),
          String(toolCall.args.address || ""),
          toolCall.args.asset ? String(toolCall.args.asset) : undefined,
        );
        break;
      case "check_tx":
        toolResult = await toolTx(
          cfg,
          String(toolCall.args.chainId || ""),
          String(toolCall.args.txHash || ""),
        );
        break;
      case "budget_check":
        toolResult = await toolBudget(cfg, {
          chainId: String(toolCall.args.chainId || ""),
          asset: String(toolCall.args.asset || ""),
          amount: String(toolCall.args.amount || ""),
          maxPerTxUsd: String(toolCall.args.maxPerTxUsd || ""),
          dailyBudgetUsd: String(toolCall.args.dailyBudgetUsd || ""),
          spent24hUsd: toolCall.args.spent24hUsd ? String(toolCall.args.spent24hUsd) : "0",
        });
        break;
      case "propose_payment":
        if (!rl) {
          toolResult = {
            error: "Payment proposals require interactive confirmation in the Automa REPL.",
          };
        } else {
          toolResult = await submitGatedPayment(cfg, rl, {
            amount: String(toolCall.args.amount || ""),
            recipient: String(toolCall.args.recipient || ""),
            purpose: String(toolCall.args.purpose || "CLI agent payment"),
            network: toolCall.args.network === "mainnet" ? "mainnet" : "testnet",
          });
        }
        break;
      default:
        toolResult = { error: `Unknown tool: ${toolCall.tool}` };
    }

    history.push({ role: "assistant", content: reply });
    history.push({
      role: "user",
      content: `Tool result for ${toolCall.tool}:\n${JSON.stringify(toolResult).slice(0, 4000)}\nNow give a concise, grounded answer to the user.`,
    });
  }

  console.log(`  ${c.amber}Reached max tool steps for this turn.${c.reset}\n`);
}

// ---------- Main CLI Entrypoint ----------

async function main() {
  const args = process.argv.slice(2);
  let cfg = getEffectiveConfig();

  if (args[0] === "--help" || args[0] === "-h" || args[0] === "help") {
    printBanner(cfg);
    printHelp();
    return;
  }

  if (args[0] === "--version" || args[0] === "-v") {
    console.log(VERSION);
    return;
  }

  if (args[0] === "status") {
    renderStatus(await toolStatus(cfg));
    return;
  }

  if (args[0] === "chains") {
    renderChains(await toolChains(cfg, args[1]));
    return;
  }

  if (args[0] === "prices") {
    renderPrices(await toolPrices(cfg, args[1] === "refresh"));
    return;
  }

  if (args[0] === "balance") {
    if (!args[1] || !args[2]) {
      console.error("Usage: automa balance <chainId> <address> [asset]");
      process.exitCode = 1;
      return;
    }
    renderBalance(await toolBalance(cfg, args[1], args[2], args[3]));
    return;
  }

  if (args[0] === "tx") {
    if (!args[1] || !args[2]) {
      console.error("Usage: automa tx <chainId> <txHash>");
      process.exitCode = 1;
      return;
    }
    renderTx(await toolTx(cfg, args[1], args[2]));
    return;
  }

  if (args[0] === "ask") {
    const prompt = args.slice(1).join(" ").trim();
    if (!prompt) {
      console.error('Usage: automa ask "<your question>"');
      process.exitCode = 1;
      return;
    }
    await runAgentTurn(cfg, null, [], prompt);
    return;
  }

  const rl = readline.createInterface({ input, output, terminal: TTY });
  try {
    if (args[0] === "config") {
      await runConfigWizard(rl);
      return;
    }

    await printAnimatedBanner(cfg);
    if (!cfg.apiKey) {
      console.log(
        `  ${c.amber}◦${c.reset} ${c.dim}No LLM key set yet — slash commands work now. Run${c.reset} ${c.plum}/config${c.reset} ${c.dim}to connect yours.${c.reset}\n`,
      );
    }

    const history = [];
    while (true) {
      let line;
      try {
        line = await rl.question(`  ${c.plum}❯${c.reset} `);
      } catch {
        break;
      }
      const trimmed = line.trim();
      if (!trimmed) continue;

      if (trimmed === "/exit" || trimmed === "/quit") {
        console.log(`${c.dim}Goodbye.${c.reset}`);
        break;
      }

      if (trimmed === "/help") {
        printHelp();
        continue;
      }

      if (trimmed === "/clear") {
        history.length = 0;
        console.clear();
        await printAnimatedBanner(cfg);
        continue;
      }

      if (trimmed === "/config" || trimmed.startsWith("/config ")) {
        const sub = trimmed.split(/\s+/)[1];
        if (sub === "show") {
          const meta = PROVIDERS[cfg.provider] ?? PROVIDERS.anthropic;
          console.log(`  provider  ${meta.label}`);
          console.log(`  model     ${cfg.model || meta.defaultModel}`);
          console.log(`  apiKey    ${maskSecret(cfg.apiKey)}`);
          console.log(`  server    ${cfg.automaUrl}`);
          console.log(`  agentKey  ${maskSecret(cfg.agentKey)}`);
          console.log(`  file      ${CONFIG_PATH}\n`);
        } else if (sub === "reset") {
          if (fs.existsSync(CONFIG_PATH)) fs.unlinkSync(CONFIG_PATH);
          cfg = getEffectiveConfig();
          console.log(`  ${c.green}✓${c.reset} Removed ${CONFIG_PATH}\n`);
        } else {
          await runConfigWizard(rl);
          cfg = getEffectiveConfig();
        }
        continue;
      }

      if (trimmed.startsWith("/model ")) {
        const nextModel = trimmed.slice(7).trim();
        if (nextModel) {
          const saved = loadConfig();
          saveConfig({ ...saved, model: nextModel });
          cfg = getEffectiveConfig();
          console.log(`  ${c.green}✓${c.reset} Model set to ${c.indigo}${nextModel}${c.reset}\n`);
        }
        continue;
      }

      if (trimmed === "/status") {
        renderStatus(await toolStatus(cfg));
        console.log("");
        continue;
      }

      if (trimmed === "/chains" || trimmed.startsWith("/chains ")) {
        const fam = trimmed.split(/\s+/)[1];
        renderChains(await toolChains(cfg, fam));
        continue;
      }

      if (trimmed === "/prices" || trimmed.startsWith("/prices ")) {
        const refresh = trimmed.split(/\s+/)[1] === "refresh";
        renderPrices(await toolPrices(cfg, refresh));
        continue;
      }

      if (trimmed.startsWith("/balance ")) {
        const [, cid, addr, asset] = trimmed.split(/\s+/);
        if (!cid || !addr) {
          console.log(`  Usage: ${c.plum}/balance <chainId> <address> [asset]${c.reset}\n`);
        } else {
          renderBalance(await toolBalance(cfg, cid, addr, asset));
          console.log("");
        }
        continue;
      }

      if (trimmed.startsWith("/tx ")) {
        const [, cid, hash] = trimmed.split(/\s+/);
        if (!cid || !hash) {
          console.log(`  Usage: ${c.plum}/tx <chainId> <txHash>${c.reset}\n`);
        } else {
          renderTx(await toolTx(cfg, cid, hash));
          console.log("");
        }
        continue;
      }

      if (trimmed.startsWith("/budget ")) {
        const [, chainId, asset, amount, maxPerTxUsd, dailyBudgetUsd, spent24hUsd] =
          trimmed.split(/\s+/);
        if (!chainId || !asset || !amount || !maxPerTxUsd || !dailyBudgetUsd) {
          console.log(
            `  Usage: ${c.plum}/budget <chainId> <asset> <amount> <maxPerTxUsd> <dailyBudgetUsd> [spent24hUsd]${c.reset}\n`,
          );
        } else {
          renderBudget(
            await toolBudget(cfg, {
              chainId,
              asset,
              amount,
              maxPerTxUsd,
              dailyBudgetUsd,
              spent24hUsd: spent24hUsd || "0",
            }),
          );
          console.log("");
        }
        continue;
      }

      if (trimmed.startsWith("/pay ")) {
        const parts = trimmed.split(/\s+/);
        const amount = parts[1];
        const recipient = parts[2];
        const purpose = parts.slice(3).join(" ") || "CLI payment";
        if (!amount || !recipient) {
          console.log(`  Usage: ${c.plum}/pay <amount> <recipient> [purpose]${c.reset}\n`);
        } else {
          const out = await submitGatedPayment(cfg, rl, { amount, recipient, purpose });
          renderPaymentResult(out);
          console.log("");
        }
        continue;
      }

      // Natural language prompt -> configured BYOK LLM with live Automa tools
      try {
        await runAgentTurn(cfg, rl, history, trimmed);
      } catch (err) {
        console.log(
          `  ${c.red}✗${c.reset} ${err instanceof Error ? err.message : String(err)}\n`,
        );
      }
    }
  } finally {
    rl.close();
  }
}

main().catch((err) => {
  console.error(`${c.red}Fatal:${c.reset}`, err instanceof Error ? err.message : err);
  process.exit(1);
});
