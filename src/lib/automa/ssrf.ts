import dns from "node:dns/promises";
import net from "node:net";

/**
 * Normalizes an IP string (stripping IPv6 URL brackets and IPv4-mapped IPv6 prefix).
 */
export function normalizeIp(raw: string): string {
  let ip = raw.trim().toLowerCase();
  if (ip.startsWith("[") && ip.endsWith("]")) {
    ip = ip.slice(1, -1);
  }
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  return ip;
}

function ipv4Octets(ip: string): number[] | null {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function isNonGlobalIpv4(parts: number[]): boolean {
  const [a, b, c] = parts;
  // 0.0.0.0/8 (unspecified / "this network")
  if (a === 0) return true;
  // 10.0.0.0/8 (RFC 1918)
  if (a === 10) return true;
  // 100.64.0.0/10 (CGNAT RFC 6598)
  if (a === 100 && b >= 64 && b <= 127) return true;
  // 127.0.0.0/8 (loopback)
  if (a === 127) return true;
  // 169.254.0.0/16 (link-local & cloud metadata)
  if (a === 169 && b === 254) return true;
  // 172.16.0.0/12 (RFC 1918)
  if (a === 172 && b >= 16 && b <= 31) return true;
  // 192.0.0.0/24 (IETF protocol assignments)
  if (a === 192 && b === 0 && c === 0) return true;
  // 192.0.2.0/24 (TEST-NET-1)
  if (a === 192 && b === 0 && c === 2) return true;
  // 192.168.0.0/16 (RFC 1918)
  if (a === 192 && b === 168) return true;
  // 198.18.0.0/15 (benchmarking RFC 2544)
  if (a === 198 && (b === 18 || b === 19)) return true;
  // 198.51.100.0/24 (TEST-NET-2)
  if (a === 198 && b === 51 && c === 100) return true;
  // 203.0.113.0/24 (TEST-NET-3)
  if (a === 203 && b === 0 && c === 113) return true;
  // 224.0.0.0/4 (multicast) & 240.0.0.0/4 (reserved/broadcast)
  if (a >= 224) return true;
  return false;
}

/**
 * Returns true if the IP address is loopback, private, link-local, CGNAT,
 * multicast, reserved, unspecified, or IPv4-mapped non-global IPv6.
 */
export function isPrivateOrReservedIp(rawIp: string): boolean {
  const ip = normalizeIp(rawIp);

  if (net.isIPv4(ip)) {
    const parts = ipv4Octets(ip);
    return parts ? isNonGlobalIpv4(parts) : true;
  }

  if (net.isIPv6(ip)) {
    // Unspecified & loopback
    if (ip === "::" || ip === "::1") return true;
    // IPv4-mapped IPv6 (dotted-quad ::ffff:a.b.c.d or hex ::ffff:xxxx:xxxx)
    if (ip.startsWith("::ffff:")) {
      const tail = ip.slice(7);
      if (net.isIPv4(tail)) {
        const parts = ipv4Octets(tail);
        return parts ? isNonGlobalIpv4(parts) : true;
      }
      const hexParts = tail.split(":");
      if (hexParts.length === 2) {
        const hi = Number.parseInt(hexParts[0], 16);
        const lo = Number.parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          return isNonGlobalIpv4([
            (hi >> 8) & 0xff,
            hi & 0xff,
            (lo >> 8) & 0xff,
            lo & 0xff,
          ]);
        }
      }
      return true;
    }
    // Deprecated IPv4-compatible IPv6 (::a.b.c.d)
    if (ip.startsWith("::") && net.isIPv4(ip.slice(2))) {
      return true;
    }
    // Unique local (fc00::/7), link-local (fe80::/10), multicast (ff00::/8)
    const first = Number.parseInt(ip.split(":")[0] || "0", 16);
    if (!Number.isFinite(first)) return true;
    if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7
    if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10
    if ((first & 0xff00) === 0xff00) return true; // ff00::/8
    // Documentation prefix 2001:db8::/32
    if (ip.startsWith("2001:db8:") || ip.startsWith("2001:0db8:")) return true;
    return false;
  }

  return true;
}

export interface ValidatedOutboundUrl {
  url: string;
  hostname: string;
  resolvedIps: string[];
}

/**
 * Validates an outbound URL against SSRF rules:
 * - Enforces HTTPS (unless allowHttp is explicitly enabled)
 * - Blocks localhost / .local / .internal / metadata hostnames
 * - Strips IPv6 brackets before net.isIP checks
 * - Resolves DNS (all records) and rejects if ANY record is non-global
 */
export async function validateOutboundUrl(
  rawUrl: string,
  options: { allowHttp?: boolean; allowLocal?: boolean; label?: string } = {},
): Promise<ValidatedOutboundUrl> {
  const label = options.label ?? "URL";
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error(`Enter a valid ${label}.`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not contain embedded credentials.`);
  }

  const allowHttp = Boolean(options.allowHttp);
  if (parsed.protocol !== "https:" && !(allowHttp && parsed.protocol === "http:")) {
    throw new Error(`${label} must use HTTPS.`);
  }

  const host = normalizeIp(parsed.hostname);
  if (!host) {
    throw new Error(`Invalid hostname in ${label}.`);
  }

  if (options.allowLocal) {
    return { url: parsed.toString(), hostname: host, resolvedIps: [] };
  }

  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host === "metadata.google.internal"
  ) {
    throw new Error(`Private or loopback ${label} targets are blocked.`);
  }

  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error(`Private or reserved IP ${label} targets are blocked.`);
    }
    return { url: parsed.toString(), hostname: host, resolvedIps: [host] };
  }

  let records: Array<{ address: string }>;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error(`Could not resolve hostname "${host}".`);
  }

  if (records.length === 0) {
    throw new Error(`Hostname "${host}" did not resolve to any IP address.`);
  }

  for (const record of records) {
    if (isPrivateOrReservedIp(record.address)) {
      throw new Error(`${label} hostname resolves to a private or reserved IP address.`);
    }
  }

  return {
    url: parsed.toString(),
    hostname: host,
    resolvedIps: records.map((r) => r.address),
  };
}
