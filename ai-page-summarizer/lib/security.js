import dns from "node:dns/promises";
import net from "node:net";
import { AppError } from "./errors.js";

/** True if an IPv4 address is private, loopback, link-local, or otherwise non-public. */
function isPrivateIPv4(ip) {
  const [a, b] = ip.split(".").map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
    (a === 169 && b === 254) || // link-local + cloud metadata (169.254.169.254)
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    a >= 224 // multicast + reserved
  );
}

function isPrivateIPv6(ip) {
  const addr = ip.toLowerCase();
  if (addr === "::1" || addr === "::") return true;
  if (addr.startsWith("fc") || addr.startsWith("fd")) return true; // unique local
  if (addr.startsWith("fe8") || addr.startsWith("fe9") || addr.startsWith("fea") || addr.startsWith("feb")) return true; // link-local
  // IPv4-mapped addresses, e.g. ::ffff:127.0.0.1
  const mapped = addr.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return isPrivateIPv4(mapped[1]);
  const hex = addr.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex) {
    const n = (parseInt(hex[1], 16) << 16) | parseInt(hex[2], 16);
    return isPrivateIPv4([n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join("."));
  }
  return false;
}

export function isPrivateIp(ip) {
  return net.isIPv4(ip) ? isPrivateIPv4(ip) : isPrivateIPv6(ip);
}

/**
 * Parse the user's input into a URL and make sure it is safe to fetch.
 * Without this check, anyone could use the scraper to probe our own network
 * (SSRF), e.g. http://localhost or the cloud metadata endpoint.
 */
export async function assertSafeUrl(input) {
  let url;
  try {
    url = new URL(input);
  } catch {
    throw new AppError("That doesn't look like a valid URL. Include https://", 400);
  }

  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppError("Only http and https URLs are supported.", 400);
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  const addresses = net.isIP(host)
    ? [{ address: host }]
    : await dns.lookup(host, { all: true }).catch(() => {
        throw new AppError("Couldn't find that website. Check the address and try again.", 400);
      });

  if (addresses.some(({ address }) => isPrivateIp(address))) {
    throw new AppError("That address points to a private network and can't be scraped.", 400);
  }

  return url;
}
