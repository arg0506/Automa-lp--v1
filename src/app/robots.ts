import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const aiAndSearchBots = [
    "*",
    "OAI-SearchBot",
    "GPTBot",
    "ClaudeBot",
    "PerplexityBot",
    "Google-Extended",
    "Applebot-Extended",
    "Bingbot",
  ];

  return {
    rules: aiAndSearchBots.map((userAgent) => ({
      userAgent,
      allow: "/",
      disallow: ["/app", "/api/"],
    })),
    sitemap: "https://automa.xyz/sitemap.xml",
    host: "https://automa.xyz",
  };
}
