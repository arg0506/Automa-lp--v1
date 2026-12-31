# Automa CLI

A Claude Code–style terminal agent for **Automa** featuring the official pixel-sampled Automa logo, stippled particle horizon UI, bring-your-own LLM API key (**Anthropic**, **OpenAI**, **Gemini**, **OpenRouter**), and **real on-chain NEAR transactions** directly from your terminal (plus policy-gated Agent API payments via `/pay`).

## Quick Start

```bash
# 1. Configure your LLM API key (saved to ~/.automa/config.json with mode 0600)
npm run cli -- config

# 2. Import an existing NEAR FullAccess key OR generate a new testnet wallet
npm run cli -- wallet setup

# 3. Launch the interactive Automa terminal session
npm run cli
```

Or install the `automa` command locally:

```bash
npm link
automa
```

## Real Transactions (`/send`, `/wallet`, `/policy`, `/history`)

- **Direct on-chain NEAR transfers (`/send`):** Signs locally with `near-api-js` (`KeyPairSigner` + `FailoverRpcProvider`, `waitUntil: "FINAL"`). Your private key stays inside `~/.automa/config.json` (`0600`) and is **never sent to any LLM or server**.
- **Local guardrails (`/policy set`):** Enforces exact `BigInt` yoctoNEAR per-tx caps, rolling 24h daily budgets (tracked in `~/.automa/ledger.json`), and optional recipient allowlists before every transfer.
- **Explicit confirmation:** Both `/send` and AI-proposed transfers **always pause for `[y/N]` confirmation**.
- **Agent API mode (`/pay`):** Still available if you use a server-issued `aut_test_...` agent key against `POST /api/v1/payments/requests`.

## One-Shot Commands

```bash
automa config
automa wallet [setup]
automa send 0.05 receiver.testnet "API credits"
automa history
automa status
automa chains [family]
automa prices
automa balance eip155:8453 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 USDC
automa tx eip155:1 0x...
automa ask "Check my wallet balance and live NEAR price"
```
