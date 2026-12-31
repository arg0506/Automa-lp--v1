import Image from "next/image";

const SUPPORTED_CHAINS = [
  { name: "NEAR Protocol", logo: "/chains/near.png" },
  { name: "Ethereum", logo: "/chains/ethereum.png" },
  { name: "Base", logo: "/chains/base.png" },
  { name: "Arbitrum", logo: "/chains/arbitrum.png" },
  { name: "Optimism", logo: "/chains/optimism.png" },
  { name: "Polygon", logo: "/chains/polygon.png" },
  { name: "Solana", logo: "/chains/solana.png" },
  { name: "Bitcoin", logo: "/chains/bitcoin.png" },
  { name: "Sui", logo: "/chains/sui.png" },
  { name: "USDC", logo: "/chains/usdc.png" },
] as const;

export default function ChainMarquee() {
  // Duplicate once so translate3d(-50%) loops seamlessly with zero jump
  const track = [...SUPPORTED_CHAINS, ...SUPPORTED_CHAINS];

  return (
    <section
      aria-label="Supported blockchains"
      className="relative overflow-hidden border-y border-black/[0.06] bg-[#F5F5F3] py-6 dark:border-white/[0.07] dark:bg-[#151A1B] md:py-7"
    >
      <div
        data-gsap="marquee-track"
        className="marquee-wrap relative w-full overflow-hidden [mask-image:linear-gradient(to_right,transparent_0%,black_10%,black_90%,transparent_100%)] will-change-transform"
      >
        <div className="animate-chain-marquee items-center gap-14 pr-14 md:gap-20 md:pr-20">
          {track.map((chain, idx) => (
            <Image
              key={`${chain.name}-${idx}`}
              src={chain.logo}
              alt={idx < SUPPORTED_CHAINS.length ? `${chain.name} logo` : ""}
              title={chain.name}
              aria-hidden={idx >= SUPPORTED_CHAINS.length}
              width={56}
              height={56}
              unoptimized
              className="h-12 w-12 shrink-0 rounded-full object-contain grayscale contrast-[1.15] opacity-75 transition-all duration-300 hover:scale-110 hover:opacity-100 md:h-14 md:w-14"
            />
          ))}
        </div>
      </div>
    </section>
  );
}
