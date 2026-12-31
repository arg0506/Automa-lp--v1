export const site = {
  name: "Automa",
  title: "Automa — Financial Infrastructure for the Agentic Economy",
  description:
    "Automa is building financial infrastructure for the agentic economy, helping autonomous AI agents participate in programmable, on-chain economic activity on NEAR Protocol.",
  links: {
    docs: "/docs",
    primaryCta: "/app",
    github: "https://github.com",
    x: "https://x.com",
    discord: "https://discord.com",
  },
  nav: [
    { label: "Vision", href: "#vision" },
    { label: "How It Works", href: "#how-it-works" },
    { label: "Use Cases", href: "#use-cases" },
    { label: "NEAR", href: "#built-on-near" },
    { label: "Docs", href: "/docs", newTab: true },
    { label: "Console", href: "/app" },
  ],
  hero: {
    eyebrow: "THE AGENTIC ECONOMY",
    headlineSans: "Give AI Agents the",
    headlineSerif: "Power to Transact.",
    subtitle: "Turn autonomous intent into safe, policy-controlled on-chain payments.",
    primaryCta: "Explore",
    secondaryCta: "Docs",
    promptPlaceholder: "Welcome to Automa — your agent payment layer.",
    supportingLabel: "Built on NEAR",
    prompts: [
      {
        id: "flow",
        label: "See Payment Flow",
        query: "How does an agent safely pay for an API?",
        answer:
          "The agent proposes a payment request. Automa checks owner-defined spending limits and recipient rules before signing and settling on NEAR.",
        href: "#how-it-works",
        linkLabel: "View the 3-step flow",
      },
      {
        id: "docs",
        label: "Ask Docs",
        query: "What keeps an agent from overspending?",
        answer:
          "Bounded autonomy, least-privilege keys, recipient allowlists, and instant revocation keep every machine action constrained and observable.",
        href: "/docs#security-model",
        linkLabel: "Read security model",
        external: true,
      },
      {
        id: "near",
        label: "NEAR",
        query: "Why is Automa built on NEAR Protocol?",
        answer:
          "Sub-second finality, native account abstraction, and sub-cent fees make high-frequency machine-to-machine settlement practical.",
        href: "#built-on-near",
        linkLabel: "Explore NEAR foundation",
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
        body: "Enforce owner-defined limits, recipient allowlists, and verifiable settlement states directly on NEAR Protocol.",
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
    body: "A streamlined framework for autonomous economic participation — early stage, built openly in public.",
    steps: [
      {
        number: "01",
        name: "Connect",
        title: "Bring agents in",
        description:
          "Integrate agent-powered apps using lightweight SDK hooks and scoped cryptographic keys.",
      },
      {
        number: "02",
        name: "Enable",
        title: "Define the rules",
        description:
          "Attach budgets, recipient allowlists, and approval logic before a single unit of value moves.",
      },
      {
        number: "03",
        name: "Transact",
        title: "Settle on-chain",
        description:
          "Execute verifiable payments on NEAR with fast finality, low overhead, and clear status states.",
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
    headlineLine2: "Designed for what’s next.",
    body: "Automa builds on NEAR Protocol for fast machine settlement, flexible key permissions, and predictable micro-fees.",
    cta: "Read the documentation",
    features: [
      {
        label: "Sub-second finality",
        desc: "Fast consensus lets machine-to-machine payments resolve inside active agent workflows.",
      },
      {
        label: "Account abstraction",
        desc: "Named accounts and scoped access keys enable least-privilege authority per agent.",
      },
      {
        label: "Predictable micro-fees",
        desc: "Sub-cent costs keep high-frequency API calls and fractional transfers viable.",
      },
    ],
  },
  finalCta: {
    headlineLine1: "Build for the",
    headlineLine2: "agentic economy.",
    body: "The next generation of software won’t just respond. It will act—safely, transparently, and within rules you control.",
    primaryCta: "Explore Automa",
    secondaryCta: "Read the Docs",
  },
  footer: {
    wordmark: "Automa",
    tagline: "Financial infrastructure for the agentic economy.",
    builtOnLabel: "Built on NEAR Protocol",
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
