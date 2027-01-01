export const site = {
  name: "Automa",
  title: "Automa — Financial Infrastructure for the Agentic Economy",
  description:
    "Automa (Open Beta) is financial infrastructure for the agentic economy — giving autonomous AI agents policy-controlled wallets and payments across NEAR, Base, Ethereum, Arbitrum, Optimism, Polygon, Solana, Bitcoin, and Sui.",
  links: {
    docs: "/docs",
    primaryCta: "/app",
    github: "",
    x: "",
    discord: "",
  },
  nav: [
    { label: "Vision", href: "#vision" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "Use Cases", href: "#use-cases" },
    { label: "NEAR", href: "#built-on-near" },
    { label: "Docs", href: "/docs" },
    { label: "Console", href: "/app" },
  ],
  hero: {
    eyebrow: "OPEN BETA · 15 NETWORK CONFIGS",
    headlineSans: "Give AI Agents the",
    headlineSerif: "Power to Transact.",
    subtitle:
      "Turn autonomous intent into safe, policy-controlled payments across NEAR, EVM, Solana, Bitcoin, and Sui.",
    primaryCta: "Launch Console",
    secondaryCta: "Docs",
    promptPlaceholder: "Welcome to Automa Beta — your multi-chain agent payment layer.",
    supportingLabel: "Built on NEAR · 15 Chains",
    prompts: [
      {
        id: "flow",
        label: "See Payment Flow",
        query: "How does an agent safely pay for an API?",
        answer:
          "The agent proposes a payment request. Automa checks pinned contract allowlists, live USD budgets, and owner rules before signing and settling on-chain.",
        href: "#how-it-works",
        linkLabel: "View the 3-step flow",
      },
      {
        id: "docs",
        label: "Ask Docs",
        query: "What keeps an agent from overspending?",
        answer:
          "Fail-closed policies, live CoinGecko/Coinbase USD oracle checks, recipient allowlists, scoped keys, and instant revocation keep every action bounded.",
        href: "/docs#security-model",
        linkLabel: "Read security model",
        external: true,
      },
      {
        id: "near",
        label: "Multi-Chain",
        query: "Which wallets and chains are supported in Beta?",
        answer:
          "Sign in with Meteor Wallet (NEAR), MetaMask/EVM, Phantom/Solana, Unisat (Bitcoin), or Sui Wallet. 15 networks across 5 chain families with NEAR Chain Signatures MPC prep.",
        href: "#built-on-near",
        linkLabel: "Explore supported networks",
      },
    ],
  },
  vision: {
    headlineLine1: "A smarter path for",
    headlineLine2: "agents to transact",
    body: "We unite AI autonomy with programmable spending rules to deliver safe, observable, and on-chain payments for the agentic economy.",
    cards: [
      {
        index: "01",
        title: "Autonomous Value Exchange",
        body: "Let agents pay for compute, data feeds, and APIs peer-to-peer without handing over unrestricted credentials.",
        image: "/card-exchange.webp",
        alt: "Minimal stippled streams converging into a balanced path",
      },
      {
        index: "02",
        title: "Programmable Policy & Settlement",
        body: "Enforce owner-defined limits, recipient allowlists, and verifiable settlement states in Automa's policy engine before on-chain settlement.",
        image: "/card-policy.webp",
        alt: "Minimal stippled concentric orbital rings representing bounded permissions",
      },
    ],
    pillars: [
      {
        index: "01",
        title: "Bounded autonomy",
        body: "Explicit permissions and scoped budgets replace unlimited wallet keys.",
      },
      {
        index: "02",
        title: "Observable activity",
        body: "Every request, policy check, and settlement leaves a clear audit trail.",
      },
      {
        index: "03",
        title: "Instant revocation",
        body: "Owners can pause an agent or adjust spending rules at any moment.",
      },
    ],
  },
  howItWorks: {
    headlineLine1: "From agent intent",
    headlineLine2: "to settled action",
    body: "Open Beta is live — connect any wallet, set fail-closed spending policies, and inspect 15 networks from one console.",
    steps: [
      {
        number: "01",
        name: "Connect",
        title: "Connect any wallet",
        description:
          "Sign in with Meteor Wallet, MetaMask/EVM, Phantom/Solana, Unisat (Bitcoin), Sui Wallet, or any chain address.",
      },
      {
        number: "02",
        name: "Enable",
        title: "Define fail-closed rules",
        description:
          "Attach pinned CAIP-2 assets, per-tx caps, live USD budgets, and human approval thresholds before value moves.",
      },
      {
        number: "03",
        name: "Transact",
        title: "Settle across chains",
        description:
          "Execute live on NEAR with direct RPC reconciliation across Base, Ethereum, Arbitrum, Optimism, Polygon, Solana, Bitcoin, and Sui.",
      },
    ],
  },
  useCases: {
    headlineLine1: "Built for an",
    headlineLine2: "agent-powered world",
    body: "Practical scenarios where machines need constrained, reliable access to economic rails.",
    items: [
      {
        number: "01",
        title: "AI Services",
        description:
          "Agents purchase inference, compute bursts, and specialized knowledge APIs on demand within strict budgets.",
        tag: "Inference & APIs",
      },
      {
        number: "02",
        title: "Agent-to-Agent Commerce",
        description:
          "Independent agents sub-contract tasks, verify outputs, and settle micro-payments peer to peer.",
        tag: "Machine Commerce",
      },
      {
        number: "03",
        title: "Autonomous Applications",
        description:
          "Software products coordinate recurring disbursements and fulfill user-approved goals automatically.",
        tag: "Protocol Operations",
      },
    ],
  },
  builtOnNear: {
    headlineLine1: "Built on NEAR.",
    headlineLine2: "Connected everywhere.",
    body: "NEAR Protocol provides the fast settlement and MPC Chain Signatures layer (v1.signer) that unifies 15 networks across 5 blockchain families under one policy engine.",
    cta: "Read the documentation",
    features: [
      {
        label: "15 networks, 5 families",
        desc: "Live adapters for NEAR, EVM (Base, Ethereum, Arbitrum, Optimism, Polygon), Solana, Bitcoin/UTXO, and Sui/Move with pinned native USDC contracts.",
      },
      {
        label: "Universal wallet login",
        desc: "Sign in with Meteor Wallet, MetaMask/Coinbase/Rabby, Phantom/Solflare, Unisat, or Sui Wallet with single-use replay-protected challenges.",
      },
      {
        label: "Fail-closed USD budgets",
        desc: "Integer micro-USD math backed by CoinGecko → Coinbase Spot failover halts spend automatically if prices go stale or limits are exceeded.",
      },
    ],
  },
  finalCta: {
    headlineLine1: "Beta is live.",
    headlineLine2: "Start building today.",
    body: "Connect any wallet, configure bounded agent policies, and inspect live multi-chain rails in one clean console.",
    primaryCta: "Open Beta Console",
    secondaryCta: "Read the Docs",
  },
  footer: {
    wordmark: "Automa",
    tagline: "Multi-chain financial infrastructure for the agentic economy.",
    builtOnLabel: "Built on NEAR · 15 Networks",
    legal: "© 2026 Automa",
  },
};

export function href(key: keyof typeof site.links): string | undefined {
  return site.links[key];
}

export const newTabProps = { target: "_blank", rel: "noopener noreferrer" } as const;

export function homeLink(to: string, onHome: boolean) {
  return to.startsWith("#") && !onHome ? `/${to}` : to;
}
