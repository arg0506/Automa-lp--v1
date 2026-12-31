import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Inter, Newsreader } from "next/font/google";
import "./globals.css";
import { site } from "@/content/site";
import GsapSiteChoreography from "@/components/ui/GsapSiteChoreography";

const SITE_URL = "https://automa.xyz";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

const newsreader = Newsreader({
  subsets: ["latin"],
  weight: ["300", "400", "500"],
  style: ["normal", "italic"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: site.title,
    template: `%s — ${site.name}`,
  },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "Automa",
    "AI agent payments",
    "agentic economy",
    "NEAR Protocol",
    "autonomous AI agents",
    "programmable spending policies",
    "on-chain payments",
    "machine-to-machine payments",
    "account abstraction",
    "AI wallets",
  ],
  authors: [{ name: site.name, url: SITE_URL }],
  creator: site.name,
  publisher: site.name,
  category: "technology",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: site.title,
    description: site.description,
    url: SITE_URL,
    siteName: site.name,
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: site.title,
    description: site.description,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export const viewport: Viewport = {
  themeColor: "#F0F0EF",
  colorScheme: "light dark",
};

const themeInitScript = `
(function(){try{var t=localStorage.getItem("automa-theme");if(t==="dark"){document.documentElement.classList.add("dark");document.documentElement.style.colorScheme="dark";var m=document.querySelector('meta[name="theme-color"]');if(m)m.content="#171C1D";}}catch(e){}})();
`;

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${inter.variable} ${newsreader.variable}`}
    >
      <head>
        <link
          rel="alternate"
          type="text/plain"
          href="/llms.txt"
          title="Automa LLM summary"
        />
      </head>
      <body className="bg-[#F0F0EF] text-[#1F2627] antialiased font-sans selection:bg-[#22292A] selection:text-[#F0F0EF] dark:bg-[#171C1D] dark:text-[#F0F0EF] dark:selection:bg-[#F0F0EF] dark:selection:text-[#171C1D]">
        <Script id="automa-theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-[#22292A] focus:text-[#F0F0EF] focus:rounded-md focus:text-xs dark:focus:bg-[#F0F0EF] dark:focus:text-[#171C1D]"
        >
          Skip to content
        </a>
        <noscript>
          <style>{"[data-reveal]{opacity:1!important;transform:none!important}.automa-loader{display:none!important}"}</style>
        </noscript>
        <GsapSiteChoreography />
        {children}
      </body>
    </html>
  );
}
