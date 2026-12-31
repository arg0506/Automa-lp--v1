/**
 * Multi-provider live USD price oracle (CoinGecko -> Coinbase Spot fallback)
 * with caching and strict staleness enforcement.
 * All USD amounts are represented as integer micro-USD (6 decimals, BigInt).
 */

export const USD_DECIMALS = 6;

const COINGECKO_IDS: Record<string, string> = {
  NEAR: "near",
  ETH: "ethereum",
  SOL: "solana",
  BTC: "bitcoin",
  SUI: "sui",
  POL: "polygon-ecosystem-token",
  USDC: "usd-coin",
};

const COINBASE_PAIRS: Record<string, string> = {
  NEAR: "NEAR-USD",
  ETH: "ETH-USD",
  SOL: "SOL-USD",
  BTC: "BTC-USD",
  SUI: "SUI-USD",
  POL: "POL-USD",
  USDC: "USDC-USD",
};

const CACHE_TTL_MS = 60_000;

export type OracleSource = "coingecko" | "coinbase";

export interface OraclePricePoint {
  symbol: string;
  priceMicroUsd: string;
  priceUsdFormatted: string;
  source: OracleSource;
  fetchedAt: string;
  ageSeconds: number;
  stale: boolean;
}

export interface OracleSnapshot {
  ok: boolean;
  maxAgeSeconds: number;
  source: OracleSource;
  fetchedAt: string | null;
  prices: Record<string, OraclePricePoint>;
  error: string | null;
}

let cached: {
  fetchedAtMs: number;
  source: OracleSource;
  pricesMicroUsd: Record<string, bigint>;
} | null = null;

export function getOracleMaxAgeSeconds(): number {
  const raw = Number(process.env.AUTOMA_ORACLE_MAX_AGE_SECONDS ?? "300");
  if (!Number.isFinite(raw) || raw < 10) return 300;
  return Math.min(3600, Math.floor(raw));
}

export function decimalUsdToMicroUsd(value: string | number): bigint | null {
  const raw = String(value).trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  if (frac.length > USD_DECIMALS) return null;
  const padded = frac.padEnd(USD_DECIMALS, "0");
  return BigInt(`${whole}${padded}`.replace(/^0+(?=\d)/, "") || "0");
}

/**
 * Parses a decimal price string into integer micro-USD (ceiling-rounded for
 * conservative spend limits) without floating-point arithmetic.
 */
export function decimalPriceStringToMicroUsdCeil(rawInput: string): bigint | null {
  const raw = rawInput.trim();
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  const [whole, frac = ""] = raw.split(".");
  const keep = frac.slice(0, USD_DECIMALS).padEnd(USD_DECIMALS, "0");
  const remainder = frac.slice(USD_DECIMALS);
  let val = BigInt(`${whole}${keep}`.replace(/^0+(?=\d)/, "") || "0");
  if (/[1-9]/.test(remainder)) {
    val += BigInt(1);
  }
  return val;
}

export function formatMicroUsd(microUsd: bigint | string): string {
  const val = typeof microUsd === "bigint" ? microUsd : BigInt(microUsd || "0");
  const negative = val < BigInt(0);
  const abs = negative ? -val : val;
  const str = abs.toString().padStart(USD_DECIMALS + 1, "0");
  const whole = str.slice(0, str.length - USD_DECIMALS);
  const fullFrac = str.slice(str.length - USD_DECIMALS);
  const isTinyNonZero = abs > BigInt(0) && abs < BigInt(10_000);
  const frac = isTinyNonZero
    ? fullFrac.replace(/0+$/, "").padEnd(4, "0")
    : fullFrac.slice(0, 2);
  return `${negative ? "-" : ""}$${whole}.${frac}`;
}

export function tokenRawToMicroUsdCeil(
  amountRaw: bigint,
  tokenDecimals: number,
  priceMicroUsd: bigint,
): bigint {
  if (amountRaw <= BigInt(0) || priceMicroUsd <= BigInt(0)) return BigInt(0);
  const denom = BigInt(10) ** BigInt(tokenDecimals);
  const num = amountRaw * priceMicroUsd;
  return (num + denom - BigInt(1)) / denom;
}

async function fetchCoinGeckoPrices(): Promise<Record<string, bigint>> {
  const ids = Array.from(new Set(Object.values(COINGECKO_IDS))).join(",");
  const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=usd`;
  const headers: Record<string, string> = { Accept: "application/json" };
  const apiKey = process.env.COINGECKO_API_KEY?.trim();
  if (apiKey) headers["x-cg-demo-api-key"] = apiKey;

  const res = await fetch(url, { headers, signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status}`);
  const data = (await res.json()) as Record<string, { usd?: number }>;
  const out: Record<string, bigint> = {};
  for (const [symbol, cgId] of Object.entries(COINGECKO_IDS)) {
    const usd = data[cgId]?.usd;
    const micro =
      typeof usd === "number" && Number.isFinite(usd) && usd > 0
        ? decimalPriceStringToMicroUsdCeil(usd.toFixed(USD_DECIMALS))
        : null;
    if (micro !== null && micro > BigInt(0)) out[symbol] = micro;
  }
  if (Object.keys(out).length === 0) throw new Error("CoinGecko returned empty payload.");
  return out;
}

async function fetchCoinbaseSpotPrices(): Promise<Record<string, bigint>> {
  const entries = await Promise.all(
    Object.entries(COINBASE_PAIRS).map(async ([symbol, pair]) => {
      try {
        const res = await fetch(
          `https://api.coinbase.com/v2/prices/${pair}/spot`,
          { signal: AbortSignal.timeout(5_000) },
        );
        if (!res.ok) return null;
        const json = (await res.json()) as { data?: { amount?: string } };
        const amountStr = typeof json.data?.amount === "string" ? json.data.amount : "";
        const micro = decimalPriceStringToMicroUsdCeil(amountStr);
        return micro && micro > BigInt(0) ? ([symbol, micro] as const) : null;
      } catch {
        return null;
      }
    }),
  );
  const out: Record<string, bigint> = {};
  for (const item of entries) {
    if (item) out[item[0]] = item[1];
  }
  if (Object.keys(out).length === 0) {
    throw new Error("Coinbase Spot returned no prices.");
  }
  return out;
}

function buildSnapshot(
  maxAgeSeconds: number,
  nowMs: number,
  errorOverride: string | null = null,
): OracleSnapshot {
  const ageSeconds = Math.max(0, Math.floor((nowMs - cached!.fetchedAtMs) / 1000));
  const stale = ageSeconds > maxAgeSeconds;
  const fetchedAt = new Date(cached!.fetchedAtMs).toISOString();
  const prices: Record<string, OraclePricePoint> = {};
  for (const [symbol, micro] of Object.entries(cached!.pricesMicroUsd)) {
    prices[symbol] = {
      symbol,
      priceMicroUsd: micro.toString(),
      priceUsdFormatted: formatMicroUsd(micro),
      source: cached!.source,
      fetchedAt,
      ageSeconds,
      stale,
    };
  }
  return {
    ok: !stale,
    maxAgeSeconds,
    source: cached!.source,
    fetchedAt,
    prices,
    error:
      errorOverride ??
      (stale ? `Prices exceeded max staleness (${ageSeconds}s > ${maxAgeSeconds}s).` : null),
  };
}

export async function getUsdOracleSnapshot(
  options: { forceRefresh?: boolean } = {},
): Promise<OracleSnapshot> {
  const maxAgeSeconds = getOracleMaxAgeSeconds();
  const nowMs = Date.now();

  const cacheIsFresh =
    !options.forceRefresh &&
    cached !== null &&
    nowMs - cached.fetchedAtMs < CACHE_TTL_MS;

  if (!cacheIsFresh) {
    const errors: string[] = [];
    try {
      const pricesMicroUsd = await fetchCoinGeckoPrices();
      cached = { fetchedAtMs: Date.now(), source: "coingecko", pricesMicroUsd };
    } catch (err) {
      errors.push(err instanceof Error ? err.message : String(err));
      try {
        const fetched = await fetchCoinbaseSpotPrices();
        // Preserve previously cached symbols if Coinbase returned a partial subset
        const merged = { ...(cached?.pricesMicroUsd ?? {}), ...fetched };
        cached = { fetchedAtMs: Date.now(), source: "coinbase", pricesMicroUsd: merged };
      } catch (err2) {
        errors.push(err2 instanceof Error ? err2.message : String(err2));
        if (!cached) {
          return {
            ok: false,
            maxAgeSeconds,
            source: "coingecko",
            fetchedAt: null,
            prices: {},
            error: `All price oracles unavailable (${errors.join("; ")}). Fail-closed policies will reject USD-capped requests.`,
          };
        }
        const ageSeconds = Math.max(0, Math.floor((nowMs - cached.fetchedAtMs) / 1000));
        const stale = ageSeconds > maxAgeSeconds;
        return buildSnapshot(
          maxAgeSeconds,
          nowMs,
          stale
            ? `Cached prices are stale (${ageSeconds}s > ${maxAgeSeconds}s): ${errors.join("; ")}`
            : `Using recent cached prices (${ageSeconds}s old); refresh failed.`,
        );
      }
    }
  }

  return buildSnapshot(maxAgeSeconds, Date.now());
}
