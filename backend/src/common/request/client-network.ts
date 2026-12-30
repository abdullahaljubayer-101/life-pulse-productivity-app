import { isIPv6 } from "node:net";
import type { Request } from "express";

/**
 * Who sends the request, for limits. Vercel writes the header itself and overwrites what a client sends.
 * Anywhere else the header could be invented, so there the connection counts.
 */
export function clientNetwork(request: Request, isOnVercel: boolean): string {
  const header = isOnVercel ? request.headers["x-real-ip"] : undefined;
  const address = (typeof header === "string" ? header : request.socket.remoteAddress) ?? "unknown";
  return isIPv6(address) ? firstHalf(address) : address;
}

/** One home or phone gets a whole /64 network of IPv6 addresses, so its first half stands for one visitor. */
function firstHalf(address: string): string {
  if (address.startsWith("::ffff:") && address.includes(".")) return address.slice("::ffff:".length);
  const [start = "", end] = address.split("::");
  const first = start.split(":").filter(Boolean);
  const last = end?.split(":").filter(Boolean) ?? [];
  const zeros = Array<string>(Math.max(0, 8 - first.length - last.length)).fill("0");
  const groups = end === undefined ? first : [...first, ...zeros, ...last];
  return `${groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}
