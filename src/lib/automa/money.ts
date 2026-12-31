/**
 * Exact decimal <-> integer yoctoNEAR (24-decimal) helpers backed by BigInt.
 * Zero floating-point math anywhere in policy, balance, or transaction logic.
 */

const DECIMAL_RE = /^\d+(?:\.\d+)?$/;
const ZERO = BigInt(0);

export function parseUnits(value: string | number, decimals = 24): bigint | null {
  const raw = String(value).trim();
  if (!raw || !DECIMAL_RE.test(raw)) return null;

  const [whole, frac = ""] = raw.split(".");
  if (frac.length > decimals) return null;

  const padded = frac.padEnd(decimals, "0");
  const combined = `${whole}${padded}`.replace(/^0+(?=\d)/, "");
  return BigInt(combined || "0");
}

export function formatUnits(
  minor: bigint | string,
  decimals = 24,
  minFractionDigits = 2,
  maxFractionDigits = 6,
): string {
  const value = typeof minor === "bigint" ? minor : BigInt(minor || "0");
  const negative = value < ZERO;
  const abs = negative ? -value : value;

  const str = abs.toString().padStart(decimals + 1, "0");
  const split = str.length - decimals;
  const whole = str.slice(0, split);
  let frac = str.slice(split).slice(0, maxFractionDigits);

  while (frac.length > minFractionDigits && frac.endsWith("0")) {
    frac = frac.slice(0, -1);
  }
  if (frac.length < minFractionDigits) {
    frac = frac.padEnd(minFractionDigits, "0");
  }

  return `${negative ? "-" : ""}${whole}${frac.length > 0 ? `.${frac}` : ""}`;
}

export function formatNear(yocto: bigint | string, maxDigits = 6): string {
  return formatUnits(yocto, 24, 2, maxDigits);
}

export function parseNear(decimal: string | number): bigint | null {
  return parseUnits(decimal, 24);
}

export function addMinor(...values: (string | bigint)[]): string {
  let sum = ZERO;
  for (const v of values) {
    sum += typeof v === "bigint" ? v : BigInt(v || "0");
  }
  return sum.toString();
}

export function subMinor(a: string | bigint, b: string | bigint): string {
  const left = typeof a === "bigint" ? a : BigInt(a || "0");
  const right = typeof b === "bigint" ? b : BigInt(b || "0");
  return (left - right).toString();
}

export function pctUsed(usedMinor: string, limitMinor: string): number {
  const limit = BigInt(limitMinor || "0");
  if (limit <= ZERO) return 0;
  const used = BigInt(usedMinor || "0");
  const scaled = (used * BigInt(1000)) / limit;
  return Math.min(100, Math.max(0, Number(scaled) / 10));
}
