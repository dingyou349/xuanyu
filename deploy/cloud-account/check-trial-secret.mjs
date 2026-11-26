// Run inside the API container. This intentionally tests an invalid token and
// reports only a coarse result; it never prints the secret or request body.
import { readFileSync } from "node:fs";

const secret = readFileSync("/run/horosa-secrets/turnstile", "utf8").trim();
try {
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    redirect: "manual",
    signal: AbortSignal.timeout(8000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ secret, response: "invalid-synthetic-token" }),
  });
  const result = await response.json();
  const codes = Array.isArray(result?.["error-codes"]) ? result["error-codes"] : [];
  if (response.ok && result?.success === false && codes.includes("invalid-input-response") && !codes.includes("invalid-input-secret")) {
    console.log("secret accepted; invalid test token rejected");
  } else {
    console.error("verification configuration could not be confirmed");
    process.exitCode = 1;
  }
} catch {
  console.error("verification service could not be reached");
  process.exitCode = 1;
}
