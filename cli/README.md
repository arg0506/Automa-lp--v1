# Automa CLI

A Claude Code–style terminal agent for **Automa** — configure it with your own LLM API key (**Anthropic Claude**, **OpenAI**, **Google Gemini**, or any OpenAI-compatible endpoint such as OpenRouter / Groq / Ollama).

## Quick Start

```bash
# Run interactive setup wizard (writes ~/.automa/config.json with mode 0600)
npm run cli -- config

# Launch the interactive Automa terminal session
npm run cli
```

Or link the `automa` command globally:

```bash
npm link
automa
```

## One-Shot Commands

```bash
automa status
automa chains
automa chains evm
automa prices
automa balance eip155:8453 0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045 USDC
automa tx eip155:1 0x...
automa ask "Check live NEAR and SOL prices and see if 12.50 USDC on Base fits a $50 cap"
```

## Interactive Slash Commands

| Command | Action |
|---|---|
| `/config` | Configure provider, API key, model, Automa server URL, and optional Agent Key |
| `/config show` | View current config (secrets masked) |
| `/config reset` | Delete `~/.automa/config.json` |
| `/model <name>` | Hot-swap active LLM model |
| `/status` | Live health, persistence mode, and oracle status |
| `/chains [family]` | List all 15 supported network configs |
| `/prices [refresh]` | Live CoinGecko / Coinbase USD oracle prices |
| `/balance <chainId> <address> [asset]` | Live on-chain balance & fee estimate |
| `/tx <chainId> <txHash>` | Live transaction finality check |
| `/budget <chain> <asset> <amt> <cap> <day> [spent]` | Fail-closed USD budget preview |
| `/pay <amount> <recipient> [purpose]` | Policy-gated payment request (**requires `[y/N]` confirmation**) |
| `/clear` | Clear terminal and reset conversation |
| `/help` | Show command reference |

## Environment Overrides

- `AUTOMA_CLI_PROVIDER` (`anthropic` | `openai` | `gemini` | `openai_compatible`)
- `AUTOMA_CLI_API_KEY` (or `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`)
- `AUTOMA_CLI_MODEL`
- `AUTOMA_CLI_BASE_URL`
- `AUTOMA_API_URL` (defaults to `https://automa-landing-omega.vercel.app`)
- `AUTOMA_AGENT_KEY` (`aut_test_...` for `/pay` policy-gated requests)
