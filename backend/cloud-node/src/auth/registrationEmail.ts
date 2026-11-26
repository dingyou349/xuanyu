import { domainToASCII } from "node:url";
import { ApiError } from "../errors.js";
import disposableData from "./disposable-email-domains.json" with { type: "json" };

const disposableDomains = new Set(disposableData.domains);
const reservedDomains = new Set(["example.com", "example.net", "example.org", "home.arpa"]);
const reservedTlds = new Set(["example", "invalid", "local", "localhost", "test"]);
const localPartPattern = /^[\p{L}\p{M}\p{N}!#$%&'*+/=?^_\x60{|}~.-]+$/u;
const domainPartPattern = /^[\p{L}\p{M}\p{N}.\u3002\uff0e\uff61-]+$/u;
const labelPattern = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const invalidAddress = () => new ApiError(400, "EMAIL_ADDRESS_INVALID", "请输入有效的常用邮箱。");

/** Validate a new account address and return its rate-limit key. The delivery address stays intact. */
export function registrationMailbox(email: string, rejectReserved = false): string {
  const [local, domainInput, extra] = email.split("@");
  if (!local || !domainInput || extra !== undefined || !localPartPattern.test(local) ||
      local.startsWith(".") || local.endsWith(".") || local.includes("..") || !domainPartPattern.test(domainInput)) {
    throw invalidAddress();
  }

  const domain = domainToASCII(domainInput).toLowerCase();
  const labels = domain.split(".");
  const topLevel = labels.at(-1)!;
  const localBytes = Buffer.byteLength(local, "utf8");
  if (localBytes > 64 || localBytes + 1 + domain.length > 254 ||
      labels.length < 2 || labels.some((label) => !labelPattern.test(label)) || !/[a-z]/.test(topLevel)) {
    throw invalidAddress();
  }
  if (rejectReserved && reservedTlds.has(topLevel)) throw invalidAddress();
  for (let part = 0; part < labels.length - 1; part++) {
    const suffix = labels.slice(part).join(".");
    if (rejectReserved && reservedDomains.has(suffix)) throw invalidAddress();
    if (disposableDomains.has(suffix)) throw new ApiError(400, "EMAIL_DISPOSABLE", "暂不支持临时邮箱，请换用常用邮箱。");
  }

  if (domain === "gmail.com" || domain === "googlemail.com") {
    const inbox = local.split("+", 1)[0]!.replaceAll(".", "");
    if (inbox) return inbox + "@gmail.com";
  }
  return local + "@" + domain;
}
