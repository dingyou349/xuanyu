import { isIP } from "node:net";

/** Convert IPv4-mapped addresses to IPv4 and group IPv6 addresses by /64. */
export function normalizeClientNetwork(input: string): string {
  if (typeof input !== "string" || input.includes("%")) throw new Error("Invalid visitor address");
  const kind = isIP(input);
  if (kind === 4) return input;
  if (kind !== 6) throw new Error("Invalid visitor address");
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(input);
  if (mapped && isIP(mapped[1]!) === 4) return mapped[1]!;
  // URL canonicalization supports embedded IPv4 and reduces redundant zeroes.
  const normalized = new URL(`http://[${input}]/`).hostname.slice(1, -1);
  const sides = normalized.split("::");
  const left = sides[0] ? sides[0].split(":") : [];
  const right = sides.length === 2 && sides[1] ? sides[1].split(":") : [];
  const parts = sides.length === 2 ? [...left, ...Array(8 - left.length - right.length).fill("0"), ...right] : left;
  if (parts.length !== 8) throw new Error("Invalid visitor address");
  const words = parts.map((part) => Number.parseInt(part, 16));
  if (words.slice(0, 5).every((word) => word === 0) && words[5] === 0xffff) {
    return `${words[6]! >> 8}.${words[6]! & 255}.${words[7]! >> 8}.${words[7]! & 255}`;
  }
  return `ipv6:${words.slice(0, 4).map((word) => word.toString(16)).join(":")}::/64`;
}
