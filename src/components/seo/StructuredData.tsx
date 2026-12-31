import { docs } from "@/content/docs";
import { site } from "@/content/site";

const SITE_URL = "https://automa.xyz";

/** Extracts real Q&A pairs directly from docs.ts so structured data never drifts from visible content. */
function extractFaqEntities() {
  const faqSection = docs.sections.find((s) => s.id === "faq");
  if (!faqSection) return [];

  const pairs: { question: string; answer: string }[] = [];
  for (let i = 0; i < faqSection.blocks.length - 1; i++) {
    const cur = faqSection.blocks[i];
    const next = faqSection.blocks[i + 1];
    if (cur.type === "h3" && next.type === "p") {
      pairs.push({ question: cur.text, answer: next.text });
    }
  }

  return pairs.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  }));
}

function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, "\\u003c"),
      }}
    />
  );
}

export function HomeStructuredData() {
  const faqEntities = extractFaqEntities();

  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": `${SITE_URL}/#organization`,
        name: site.name,
        url: SITE_URL,
        description: site.description,
        logo: {
          "@type": "ImageObject",
          url: `${SITE_URL}/automa-twitter-logo.png`,
          width: 800,
          height: 800,
        },
        sameAs: [site.links.github, site.links.x, site.links.discord].filter(Boolean),
      },
      {
        "@type": "WebSite",
        "@id": `${SITE_URL}/#website`,
        url: SITE_URL,
        name: site.name,
        description: site.description,
        inLanguage: "en",
        publisher: { "@id": `${SITE_URL}/#organization` },
      },
      {
        "@type": "SoftwareApplication",
        "@id": `${SITE_URL}/#application`,
        name: site.name,
        applicationCategory: "FinanceApplication",
        operatingSystem: "Web",
        url: SITE_URL,
        description:
          "Policy-controlled financial infrastructure helping autonomous AI agents request, authorize, and settle on-chain payments on NEAR Protocol.",
        publisher: { "@id": `${SITE_URL}/#organization` },
        featureList: [
          "Bounded autonomy with scoped agent budgets and permissions",
          "Recipient allowlists and approval logic before funds move",
          "Sub-second on-chain settlement on NEAR Protocol",
          "Observable audit trail and instant revocation",
        ],
      },
      {
        "@type": "HowTo",
        name: "How Automa Enables Policy-Controlled AI Agent Payments",
        description: site.howItWorks.body,
        step: site.howItWorks.steps.map((step, index) => ({
          "@type": "HowToStep",
          position: index + 1,
          name: `${step.name}: ${step.title}`,
          text: step.description,
          url: `${SITE_URL}/#how-it-works`,
        })),
      },
      ...(faqEntities.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${SITE_URL}/#faq`,
              mainEntity: faqEntities,
            },
          ]
        : []),
    ],
  };

  return <JsonLd data={data} />;
}

export function DocsStructuredData() {
  const faqEntities = extractFaqEntities();

  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "TechArticle",
        "@id": `${SITE_URL}/docs#article`,
        headline: `${site.name} Documentation`,
        description:
          "Product and technical architecture documentation for programmable, policy-controlled financial infrastructure for AI agents on NEAR Protocol.",
        url: `${SITE_URL}/docs`,
        inLanguage: "en",
        author: { "@id": `${SITE_URL}/#organization` },
        publisher: { "@id": `${SITE_URL}/#organization` },
        mainEntityOfPage: `${SITE_URL}/docs`,
        isPartOf: { "@id": `${SITE_URL}/#website` },
        about: [
          { "@type": "Thing", name: "AI agent payments" },
          { "@type": "Thing", name: "NEAR Protocol" },
          { "@type": "Thing", name: "Programmable spending policies" },
          { "@type": "Thing", name: "Agentic economy" },
        ],
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: site.name,
            item: SITE_URL,
          },
          {
            "@type": "ListItem",
            position: 2,
            name: "Documentation",
            item: `${SITE_URL}/docs`,
          },
        ],
      },
      ...(faqEntities.length > 0
        ? [
            {
              "@type": "FAQPage",
              "@id": `${SITE_URL}/docs#faq`,
              mainEntity: faqEntities,
            },
          ]
        : []),
    ],
  };

  return <JsonLd data={data} />;
}
