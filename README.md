# Automa Landing Page

The marketing site and documentation for **Automa**, a project concept for programmable, policy-controlled financial infrastructure for autonomous AI agents, built on NEAR Protocol.

This repository contains two parts:

- **Landing page** (`/`): an editorial light-paper and deep-slate experience with stippled particle artwork, an interactive policy prompt, full-site animations, a particle loading screen, and a dark mode radial particle wipe.
- **Documentation** (`/docs`): a 22-section technical reference covering concepts, policies, the payment lifecycle, architecture, security, limitations, FAQ, and a glossary — styled in the same editorial system with full dark mode support.

> **Status.** Automa is an early-stage concept. Nothing described on the site or in the documentation should be read as a released, audited, or production-ready product. Features are labeled *Planned*, *In development*, *Test environments*, or *Production*. Nothing is marked Production in this repository.

---

## Screenshots

> *Note: Existing screenshots below reflect an earlier layout prior to the editorial `#F0F0EF` / `#22292A` redesign and dark mode wipe. Refresh them with new captures before launch.*

### Landing page

![Automa landing page](docs/screenshots/landing.png)

### Documentation

![Automa documentation](docs/screenshots/documentation.png)

---

## Table of contents

1. [Features](#features)
2. [Product overview](#product-overview)
3. [Architecture](#architecture)
4. [Tech stack](#tech-stack)
5. [Getting started](#getting-started)
6. [Project structure](#project-structure)
7. [Routes](#routes)
8. [Content management](#content-management)
9. [Landing page sections](#landing-page-sections)
10. [Documentation page](#documentation-page)
11. [Motion & theme wipe system](#motion--theme-wipe-system)
12. [Brand assets & performance](#brand-assets--performance)
13. [Design system](#design-system)
14. [Accessibility](#accessibility)
15. [SEO & AEO](#seo--aeo)
16. [Deployment](#deployment)
17. [Known issues and open decisions](#known-issues-and-open-decisions)
18. [Roadmap](#roadmap)
19. [Contributing](#contributing)

---

## Features

- **Editorial light/dark design** combining warm paper (`#F0F0EF`), deep slate (`#22292A`), and obsidian dark mode (`#171C1D`) with `Newsreader` serif display type and `Inter` UI copy.
- **Radial particle dark mode wipe** built with the View Transitions API and a synchronized HTML5 `<canvas>` stippled particle wave expanding out of the theme toggle button (`1450ms` sweep + `480ms` sparkling tail).
- **Particle loading screen** (`LoadingScreen.tsx`) on `/` with a live Retina `<canvas>` wave echoing the hero horizon, progress bar, status progression, and click/`Escape` skip.
- **Interactive Hero prompt** with a live idle typewriter preview, topic-routed policy responses (`See Payment Flow`, `Ask Docs`, `NEAR`), streamed answers, and keyboard handling.
- **Full documentation site** at `/docs`: 22 sections, searchable sidebar with `IntersectionObserver` scroll-spy, quick-start cards, status legend, dark-mode-aware callouts, and 8 inline SVG diagrams.
- **Cohesive GPU-accelerated motion layer** (`MotionPrimitives.tsx`) with scroll progress bar, masked headline reveals, drawing hairline rules, scroll-linked parallax, cursor-spotlight cards, and animated flow rails — all with `prefers-reduced-motion` fallbacks.
- **SEO & AEO ready**: JSON-LD `@graph` schemas (`Organization`, `WebSite`, `SoftwareApplication`, `HowTo`, `TechArticle`, `BreadcrumbList`, `FAQPage`), `/llms.txt`, `/llms-full.txt`, dynamic Open Graph image, explicit AI-crawler `robots.txt`, and `sitemap.xml`.
- **Fast pre-compressed WebP assets** (77%–93% smaller than source JPG/PNGs), eager hero loading without double preloads, and immutable production cache headers.
- **Supersampled brand kit**: transparent light/dark Automa marks (`AutomaLogo.tsx`), matching favicon, and a `1500×500` Twitter/X banner with matching `800×800` profile avatars.
- **Centralized copy** in `src/content/site.ts` and `src/content/docs.ts`.

---

## Product overview

Automa's core idea is simple: **AI agents should be able to use money to complete tasks, but they should not receive unrestricted control over it.**

The intended model separates two things:

- The agent's **ability to request** a payment.
- The **authority to approve and execute** it.

A user funds an agent wallet, defines policies (limits, budgets, approved recipients, human approval rules), and lets the agent submit payment requests. A policy engine checks each request before anything reaches the network. Every request, decision, and outcome is recorded so the user can inspect it.

| Concept | Meaning |
|---|---|
| **Agent** | Software that performs tasks and may request eligible payments. Registration does not make it trusted. |
| **Agent wallet** | A financial context that holds only the funds allocated to agent activity. |
| **Policy** | Rules for what an agent may do: per-payment limits, budgets, recipient allowlists, approval requirements. |
| **Budget** | A spending allowance over a period or task, evaluated against prior spend and pending reservations. |
| **Payment request** | A structured proposal: amount, asset, destination, purpose, requesting agent, and a unique ID. |
| **Authorization decision** | The outcome of policy evaluation: allowed, rejected, or awaiting human approval. |
| **Transaction** | The on-chain operation, if one is submitted. A request is not a transaction. |
| **Audit trail** | The record of what happened, with secrets excluded. |

What Automa is **not**: a promise that every agent can spend freely, that every service accepts crypto, or that every payment is automatically safe.

---

## Architecture

### Layered model (conceptual)

```mermaid
flowchart TB
    subgraph Users["People"]
        U["Owner / user<br/>funds wallets, sets policies, approves"]
    end
    subgraph Apps["Agent applications"]
        A["AI agent<br/>reasons, requests payments"]
        S["Service provider<br/>price, identity, payment flow"]
    end
    subgraph Automa["Automa (planned)"]
        P["Policy engine"]
        W["Agent wallets"]
        L["Audit trail"]
    end
    N["NEAR Protocol<br/>base chain"]

    U -->|funds and sets rules| Automa
    A -->|payment request| P
    P -->|allowed| W
    W -->|pays| S
    W -->|settles on-chain| N
    L -. records .- P
    L -. records .- W
```

### Reasoning versus authority

```mermaid
flowchart LR
    Agent["Agent<br/>reasons and requests"] -- "1 · request" --> Policy["Policy engine<br/>checks every request"]
    Owner["Owner<br/>sets rules and approvals"] -. "rules & approvals" .-> Policy
    Policy -- "2 · allowed" --> Wallet["Agent wallet<br/>executes only if allowed"]
    Policy -. "3 · denied or held" .-> Held["Rejected or held<br/>returned to owner"]
```

The agent never holds an unrestricted signing key in this model.

### Payment lifecycle

```mermaid
stateDiagram-v2
    [*] --> Created
    Created --> Validating
    Validating --> Awaiting_approval: needs human
    Awaiting_approval --> Authorized: approved
    Validating --> Authorized: passes all checks
    Authorized --> Submitted
    Submitted --> Pending_confirmation
    Pending_confirmation --> Confirmed
    Confirmed --> [*]

    Validating --> Rejected
    Submitted --> Failed
    Created --> Expired
    Authorized --> Cancelled
    Rejected --> [*]
    Failed --> [*]
    Expired --> [*]
    Cancelled --> [*]
```

Only **Confirmed** means the payment has settled. Terminal outcomes such as Rejected, Failed, Expired, and Cancelled can occur before confirmation.

### Policy evaluation order

```mermaid
flowchart TD
    C1["1. Agent registered and active?"] --> C2["2. Request authenticated and well-formed?"]
    C2 --> C3["3. Fresh and not a duplicate?"]
    C3 --> C4["4. Asset and network supported?"]
    C4 --> C5["5. Destination permitted?"]
    C5 --> C6["6. Within per-transaction limit?"]
    C6 --> C7["7. Cumulative spend within budget?"]
    C7 --> C8["8. Balance covers amount and estimated fees?"]
    C8 --> C9["9. Human approval required?"]
    C9 --> C10["10. Risk checks and safeguards pass?"]
    C10 --> OK["Authorized"]
    C1 & C2 & C3 & C4 & C5 & C6 & C7 & C8 & C10 -. "any failure" .-> NO["Rejected"]
    C9 -. "yes" .-> HOLD["Awaiting approval"]
```

Each check must pass in order. If a required check cannot be completed, the request is rejected or sent for review. It is never silently bypassed.

### Trust boundary

```mermaid
flowchart LR
    subgraph OFF["Off-chain: application and operations"]
        D["Dashboard and UI"]
        O["Agent orchestration and discovery"]
        PE["Policy evaluation<br/>(unless enforced by a contract)"]
        X["Notifications, indexing, analytics"]
    end
    subgraph ON["On-chain: NEAR Protocol"]
        T["Asset transfers<br/>(as supported by the network)"]
        R["Contract rules<br/>(only if implemented)"]
        Q["Public records<br/>and contract state"]
    end
    OFF -. trust boundary .- ON
```

A rule enforced only off-chain has different guarantees from one enforced by a contract. The documentation states which is which, section by section.

### Site structure

```mermaid
flowchart TD
    Layout["app/layout.tsx<br/>fonts, metadata, theme init, skip link, noscript"]
    Layout --> Home["app/page.tsx  (/)"]
    Layout --> Docs["app/docs/page.tsx  (/docs)"]

    Home --> Loader["ui/LoadingScreen (canvas particles)"]
    Home --> Prog["ui/MotionPrimitives (ScrollProgressBar)"]
    Home --> Nav["layout/Nav (+ ui/ThemeToggle particle wipe)"]
    Home --> Hero["sections/Hero (interactive prompt + horizon)"]
    Home --> Vision["sections/Vision (dark band + spotlight cards)"]
    Home --> HIW["sections/HowItWorks (3-step flow rail)"]
    Home --> UC["sections/UseCases (spotlight cards)"]
    Home --> NEAR["sections/BuiltOnNear (dark band)"]
    Home --> CTA["sections/FinalCTA (breathing aura)"]
    Home --> Foot["layout/Footer (parallax skyline)"]

    Docs --> Side["docs/DocsSidebar (client search + scroll-spy)"]
    Docs --> Block["docs/DocBlock"]
    Block --> Diag["docs/Diagrams (CSS-variable SVGs)"]

    SEO["seo/StructuredData (JSON-LD)"] -.-> Home
    SEO -.-> Docs
    SiteCfg["content/site.ts"] -. copy & links .-> Home
    DocCfg["content/docs.ts"] -. documentation & FAQ .-> Docs
    DocCfg -. generated export .-> LLMS["public/llms-full.txt"]
```

---

## Tech stack

| Area | Choice |
|---|---|
| Framework | Next.js `16.4.2` (App Router, Turbopack) |
| UI | React `19.3.0` |
| Language | TypeScript `5` |
| Styling | Tailwind CSS `4` (`@tailwindcss/postcss`, `@tailwindcss/turbopack`), class-based dark mode via `@custom-variant dark` |
| Motion | `framer-motion` `14.5.0`, CSS keyframes, View Transitions API, and HTML5 `<canvas>` particle systems |
| Icons | `lucide-react` |
| Utilities | `clsx` |
| Linting | ESLint `9` with `eslint-config-next` |

---

## Getting started

### Prerequisites

- Node.js 20 or newer (the project declares `@types/node` `^20`)
- npm

### Install and run

```bash
git clone https://github.com/arg0506/Automa-lp--v1.git
cd Automa-lp--v1
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) for the landing page and [http://localhost:3000/docs](http://localhost:3000/docs) for the documentation. (If port `3000` is busy, Next.js selects the next free port automatically.)

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Starts the development server with Turbopack. |
| `npm run build` | Creates an optimized production build (requires access to Google Fonts for `Inter` & `Newsreader`). |
| `npm run start` | Serves the production build. |
| `npm run lint` | Runs ESLint. |
| `npx tsc --noEmit` | Typechecks the project. |

---

## Project structure

```
Automa-lp--v1/
├── public/
│   ├── automa-mark-dark.png        Supersampled transparent mark (#1D2425)
│   ├── automa-mark-light.png       Supersampled transparent mark (#F0F0EF)
│   ├── automa-twitter-banner.png   1500×500 Twitter/X header banner
│   ├── automa-twitter-logo.png     800×800 dark slate + particle avatar
│   ├── automa-twitter-logo-light.png 800×800 light paper + particle avatar
│   ├── particle-horizon.webp       Hero particle wave (light, 132 KB)
│   ├── particle-horizon-dark.webp  Hero particle wave (dark, alpha WebP, 237 KB)
│   ├── card-exchange.webp          Vision card 01 illustration (42 KB)
│   ├── card-policy.webp            Vision card 02 illustration (24 KB)
│   ├── footer-skyline.webp         Architectural skyline (83 KB)
│   ├── near-dark.png               NEAR Protocol mark (2.1 KB)
│   ├── llms.txt                    Concise AI-crawler summary
│   ├── llms-full.txt               Full markdown documentation export
│   ├── collage/                    Legacy halftone illustrations
│   └── ...                         Original source JPG/PNG artwork
├── src/
│   ├── app/
│   │   ├── layout.tsx              Fonts, SEO/AEO metadata, llms.txt link, next/script theme init
│   │   ├── page.tsx                Landing page (/), canonical metadata, JSON-LD
│   │   ├── globals.css             Palette tokens, dark variables, View Transitions, keyframes
│   │   ├── docs/page.tsx           Documentation page (/docs), metadata, JSON-LD
│   │   ├── opengraph-image.tsx     Dynamic 1200×630 Open Graph card
│   │   ├── robots.ts               Search & AI-crawler rules
│   │   ├── sitemap.ts              Lists /, /docs, /llms.txt, /llms-full.txt
│   │   └── icon.png                192×192 dark slate + particle favicon (37 KB)
│   ├── components/
│   │   ├── layout/                 Nav.tsx, Footer.tsx
│   │   ├── sections/               Hero, Vision, HowItWorks, UseCases, BuiltOnNear, FinalCTA
│   │   ├── docs/                   DocBlock.tsx, Diagrams.tsx, DocsSidebar.tsx
│   │   ├── seo/                    StructuredData.tsx (JSON-LD @graph schemas)
│   │   └── ui/                     AutomaLogo, LoadingScreen, MotionPrimitives, Reveal, ThemeToggle
│   ├── content/
│   │   ├── site.ts                 All landing-page copy, links, prompts, and navigation
│   │   └── docs.ts                 All documentation content (22 sections)
│   └── lib/
│       └── cn.ts                   Class-name helper
├── docs/
│   ├── screenshots/                Screenshots referenced in this README
│   ├── product-requirements-document.md
│   ├── software-requirements-specification.md
│   ├── technical-design-document.md
│   ├── architecture-design-document.md
│   └── backlog.md
├── video/                          Launch & docs demo videos with render scripts
├── next.config.ts                  Compression, AVIF/WebP config, prod cache headers
├── postcss.config.mjs              Tailwind CSS v4 PostCSS config
├── LICENSE                         Repository license
├── AGENTS.md                       Notes for AI agents working in this repo
├── GEMINI.md                       Project context notes
└── LEARNINGS.gemini.md             Historical iteration log
```

---

## Routes

| Path | Purpose |
|---|---|
| `/` | Landing page with loading screen, interactive hero prompt, and 6 editorial bands. |
| `/docs` | Documentation (22 sections, search, scroll-spy, 8 SVG diagrams). |
| `/opengraph-image` | Generated 1200×630 Open Graph card matching the `#F0F0EF` / `#22292A` brand. |
| `/llms.txt` | Concise markdown summary for AI search and answer engines. |
| `/llms-full.txt` | Full markdown documentation reference generated from `src/content/docs.ts`. |
| `/robots.txt` | Generated from `src/app/robots.ts` (allows search and AI answer-engine bots). |
| `/sitemap.xml` | Generated from `src/app/sitemap.ts`. |

---

## Content management

Most copy lives in two files:

### `src/content/site.ts`

- `name`, `title`, `description`: brand identity and default metadata.
- `links`: `docs`, `primaryCta`, `github`, `x`, `discord`.
- `nav`: primary navigation items (shared by `Nav` and `Footer`).
- `hero`, `vision`, `howItWorks`, `useCases`, `builtOnNear`, `finalCta`, `footer`: section copy and Hero demo prompt items.
- Helpers: `href(key)`, `homeLink(to, onHome)`, and `newTabProps`.

### `src/content/docs.ts`

- `docs`: title, intro, network focus, status copy, and status legend.
- `sections`: 22 sections with `id`, `number`, `title`, `group`, and `blocks`.
- Block types: `p`, `h3`, `list`, `olist`, `defs`, `table`, `code`, `note`, and `diagram`.
- Inline markup: `**bold**` and `` `code` ``.
- FAQ entries in section `20. FAQ` automatically feed the `FAQPage` JSON-LD schema on both `/` and `/docs`.

---

## Landing page sections

Order on the home page (`src/app/page.tsx`):

| # | Section | Anchor | What it does |
|---|---|---|---|
| 1 | Loading screen | (overlay) | Full-screen `#1D2425` canvas with animated stippled particle wave, progress bar, status labels, and click/`Escape` skip (~`1.15s` + `480ms` reveal). Skipped on `/docs`. |
| 2 | Navigation | `Nav` | Sticky frosted bar that adapts tone to light/dark bands, glides a `layoutId` active underline, includes `ThemeToggle` (particle wipe), and animates a mobile drawer. |
| 3 | Hero | `#hero` | `Newsreader` headline *"Give AI Agents the Power to Transact."*, subtitle, interactive dark slate command box with live typewriter preview & streamed answers, and scroll-parallax stippled particle horizon (dedicated light & dark WebP assets). |
| 4 | Vision | `#vision` | Deep-slate band with two `SpotlightCard`s featuring scroll-parallax stippled artwork (`card-exchange.webp`, `card-policy.webp`) and a 3-column principles row (*Bounded autonomy*, *Observable activity*, *Instant revocation*). |
| 5 | How It Works | `#how-it-works` | Three-step flow (*Connect*, *Enable*, *Transact*) with animated horizontal signal rail, nudging directional arrows, and spring-hover icon chips. |
| 6 | Use Cases | `#use-cases` | Three scenario cards (*AI Services*, *Agent-to-Agent Commerce*, *Autonomous Applications*) with cursor-tracking pearl spotlight and hover lift. |
| 7 | Built on NEAR | `#built-on-near` | Deep-slate band with pulsing NEAR Protocol badge, drifting atmospheric glow, and 3-column capability row (*Sub-second finality*, *Account abstraction*, *Predictable micro-fees*). |
| 8 | Final CTA | `#final-cta` | Centered closer with breathing plum/indigo/teal radial aura, drawn top divider, and tactile primary/secondary CTAs. |
| 9 | Footer | (none) | Framed brand stamp, navigation & community columns, and scroll-parallax architectural skyline (`footer-skyline.webp` — graphite in light mode, silver-etched in dark mode). |

---

## Documentation page

`/docs` is a dedicated long-form reading experience:

- **Top bar**: `AutomaLogo`, `Docs` badge, *Back to Home*, `ThemeToggle` (radial particle wipe), and primary CTA.
- **Hero**: editorial title, intro, dark slate status panel with the four status pills, and four quick-start cards.
- **Sidebar** (desktop): grouped sections, live search (`Escape` clears), and `IntersectionObserver` scroll-spy with active indicator bar. Collapsible `<details>` menu on mobile.
- **22 sections** across 6 groups: *Get started*, *Wallets and policies*, *Integration*, *Network and security*, *Use and risk*, *Reference*.
- **8 inline SVG diagrams**: styled via CSS variables (`--diagram-*`) so every node, arrow, label, and trust boundary adapts cleanly to light and dark mode.

| Diagram | Section | Shows |
|---|---|---|
| `overview` | 1. Introduction | User, agent, Automa, service provider, NEAR. |
| `separation` | 3. The Automa Approach | Request, policy decision, execution, and the denied path. |
| `sequence` | 5. How Automa Works | Six stages from need to record, with the actor for each. |
| `balance` | 6. Wallets and Fund Management | Wallet balance split into spent, reserved, and available, plus daily budget. Values are illustrative. |
| `policy-pipeline` | 7. Spending Policies | Ten checks leading to Authorized, Awaiting approval, or Rejected. |
| `lifecycle` | 8. Payments | Payment states and terminal outcomes. |
| `integration` | 9. Agent and Service Integration | Connector components, request path, and status path. |
| `trust-boundary` | 11. NEAR Protocol and Network Design | Off-chain and on-chain responsibilities with the trust boundary. |

---

## Motion & theme wipe system

| Pattern | Where | Implementation |
|---|---|---|
| Particle loading screen | `/` | Retina HTML5 `<canvas>` stippled harmonic wave + ascending sparks (`LoadingScreen.tsx`). Click/`Escape` skips. |
| Radial particle theme wipe | Site-wide toggle | `document.startViewTransition` expanding `clip-path: circle(...)` (`1450ms`, `cubic-bezier(0.25, 0.85, 0.35, 1)`) paired with a synchronized `popover="manual"` top-layer `<canvas>` particle wave (`480ms` trailing fade). |
| Scroll progress rail | `/` and `/docs` | `ScrollProgressBar` using `useScroll` + `useSpring` with teal→indigo→plum gradient. |
| Masked heading reveals | Section headings | `TextLineReveal` observes the outer non-transformed wrapper (`viewport={{ once: true, amount: "some" }}`) so clipped spans never get stuck hidden. |
| Rule drawing | Section dividers | `DividerDraw` scales `scaleX: 0 → 1` on scroll. |
| Parallax depth | Hero horizon, Vision cards, Footer skyline | `useScroll` + `useTransform` (`ParallaxShift` keeps `h-full w-full` on its inner layer). |
| Cursor spotlight | Vision & Use Cases cards | `SpotlightCard` tracks pointer coordinates for a subtle radial sheen + hover lift. |
| Flow & ambient loops | How It Works rail, Hero prompt border, NEAR glow, Final CTA aura | Pure CSS keyframes (`flow-pulse`, `aura-drift`, `breathe`). |
| Active nav glide | Desktop navbar | Framer Motion `layoutId="nav-active-indicator"`. |

All motion honors `prefers-reduced-motion: reduce`, collapsing loops and transitions cleanly and keeping final states visible. `<noscript>` disables `.automa-loader` and forces `[data-reveal]` visible.

---

## Brand assets & performance

### WebP optimization

All active raster artwork was converted to WebP with `unoptimized` direct serving (avoiding runtime image-transcoding overhead) and `loading="eager"` on active hero/vision/footer visuals:

| Asset | Source size | Optimized size | Reduction |
|---|---|---|---|
| `card-policy.webp` | `355 KB` | `24 KB` | **-93%** |
| `card-exchange.webp` | `388 KB` | `42 KB` | **-89%** |
| `footer-skyline.webp` | `568 KB` | `83 KB` | **-85%** |
| `src/app/icon.png` (`192×192`) | `248 KB` | `37 KB` | **-85%** |
| `particle-horizon.webp` | `719 KB` | `132 KB` | **-82%** |
| `particle-horizon-dark.webp` (alpha) | `1,011 KB` | `237 KB` | **-77%** |

Production responses set `Cache-Control: public, max-age=31536000, immutable` on static assets (scoped to `NODE_ENV === "production"` in `next.config.ts` so dev updates stay fresh).

### Social & brand kit

- `public/automa-mark-dark.png` & `public/automa-mark-light.png`: supersampled (`1024 → 512`) transparent PNG marks (`6.8 KB` each).
- `public/automa-twitter-banner.png`: `1500×500` X/Twitter header banner with exact `Newsreader` + `Inter` typography and the hero stippled particle wave.
- `public/automa-twitter-logo.png` & `public/automa-twitter-logo-light.png`: matching `800×800` profile avatars with circular safe-zone framing.

---

## Design system

Tokens live in `src/app/globals.css` (`@theme`, `:root`, and `.dark`):

| Role | Light mode | Dark mode |
|---|---|---|
| Page canvas | `#F0F0EF` (warm paper) | `#171C1D` (obsidian slate) |
| Alternating bands | `#22292A` (deep slate) | `#1C2224` (stepped slate) |
| Card surface | `#FFFFFF/75` / `#282F31` | `#21282A` / `#22292B` |
| Primary ink | `#1F2627` / `#1D2425` | `#F0F0EF` |
| Muted ink | `#4E5657` / `#555E60` | `#B4BCBE` |
| Subtle ink | `#6E7778` / `#788081` | `#8E989A` |
| Stipple accents | `#68A8A0` (teal) · `#8FA4DC` (indigo) · `#E5B7D5` (plum) · `#D8B088` (amber) | Same |

- **Typography**: `Inter` (sans) and `Newsreader` (serif, `300/400/500`, normal & italic) loaded via `next/font/google` with `display: swap`.
- **Theme persistence**: stored in `localStorage` under `automa-theme` and applied pre-paint via `next/script` (`strategy="beforeInteractive"`) to avoid flash of wrong theme.

---

## Accessibility

- Skip-to-content links on both `/` and `/docs`.
- Semantic landmarks (`header`, labelled `nav`, `main`, `section`, `footer`) and a single `h1` per page.
- Theme toggle exposes dynamic `aria-label` (*Switch to light mode* / *Switch to dark mode*) and `title`.
- Hero interactive answer panel uses `role="status"` and `aria-live="polite"`; `Escape` clears the preview.
- Active navigation and sidebar links set `aria-current="location"`.
- Decorative artwork uses `alt=""` and `aria-hidden="true"`.
- Full `prefers-reduced-motion: reduce` support across Framer Motion, CSS animations, loading screen, and theme wipe.

---

## SEO & AEO

- **Metadata**: `title.template`, `description`, `keywords`, `authors`, `creator`, `publisher`, `category`, explicit `canonical` URLs on `/` and `/docs`, Open Graph and Twitter card metadata, and `googleBot` max-preview directives.
- **JSON-LD structured data** (`src/components/seo/StructuredData.tsx`):
  - `/`: `Organization`, `WebSite`, `SoftwareApplication`, `HowTo` (3-step flow), and `FAQPage` (synced from `src/content/docs.ts`).
  - `/docs`: `TechArticle`, `BreadcrumbList`, and `FAQPage`.
- **LLM & Answer Engine files**:
  - [`/llms.txt`](public/llms.txt) — linked via `<link rel="alternate" type="text/plain" href="/llms.txt">` in `layout.tsx`.
  - [`/llms-full.txt`](public/llms-full.txt) — full markdown reference (`~45 KB`) exported directly from `src/content/docs.ts`.
- **Crawl rules**: `src/app/robots.ts` explicitly permits `*`, `OAI-SearchBot`, `GPTBot`, `ClaudeBot`, `PerplexityBot`, `Google-Extended`, `Applebot-Extended`, and `Bingbot`.
- **Sitemap**: `src/app/sitemap.ts` includes `/`, `/docs`, `/llms.txt`, and `/llms-full.txt`.

---

## Deployment

Standard Next.js App Router app — deploys cleanly to Vercel or any Node 20+ host:

```bash
npm run build
npm run start
```

Before deploying publicly, review [Known issues and open decisions](#known-issues-and-open-decisions).

---

## Known issues and open decisions

- **Placeholder community links.** `site.links.github`, `x`, and `discord` in `src/content/site.ts` still point to generic root URLs (`https://github.com`, `https://x.com`, `https://discord.com`). Replace with real Automa links or remove before launch.
- **Domain assumption.** `https://automa.xyz` is configured across `layout.tsx`, `page.tsx`, `docs/page.tsx`, `robots.ts`, `sitemap.ts`, `StructuredData.tsx`, `llms.txt`, and `llms-full.txt`. Confirm the production domain before launch.
- **README screenshots.** `docs/screenshots/landing.png` and `docs/screenshots/documentation.png` predate the editorial `#F0F0EF` / `#22292A` redesign and dark mode wipe. Capture updated light & dark screenshots.
- **Production build verification in offline sandboxes.** `npx tsc --noEmit` and `npm run lint` pass with 0 errors and 0 warnings; `npm run build` requires outbound network access to `fonts.googleapis.com` for `Inter` and `Newsreader` (or self-hosted `next/font/local`).
- **Legacy unused assets in `public/`.** Original JPGs/PNGs (`hsi*.png`, `Automalogo.png`, `currency-engraving*.png`, `collage/`) remain on disk alongside the optimized `.webp` files for reference and `README`/archive compatibility.

---

## Roadmap

Directional product roadmap from the documentation (no committed dates):

1. **Foundation**: reliable wallet connection, network selection, funding and balance views, agent registration and revocation, basic per-transaction and cumulative limits.
2. **Policy and oversight**: approved-recipient controls, human approval flows, budget reservations, better audit history, safe pause and emergency revocation.
3. **Developer experience**: documented, versioned API/SDK once released, examples, webhooks/status notifications, sandbox workflows, clear error codes.
4. **Ecosystem**: service-provider integrations, machine-readable pricing and identity, cross-agent budget management, configurable risk alerts, and additional network/asset support after validation.

---

## Contributing

1. Create a branch from `main`.
2. Keep copy centralized in `src/content/site.ts` and `src/content/docs.ts` (and regenerate `public/llms-full.txt` when editing docs).
3. Run `npx tsc --noEmit` and `npm run lint` before opening a PR.
4. Verify light mode, dark mode wipe, mobile widths (`360px` / `768px` / `1440px`), and `prefers-reduced-motion`.
5. Keep product claims honest — label unbuilt features *Planned*.
