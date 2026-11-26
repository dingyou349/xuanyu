import { generateKeyPairSync, sign } from "node:crypto";

export function googleOidcFixture() {
  const keys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...keys.publicKey.export({ format: "jwk" }), kid: "fixture-key", alg: "RS256", use: "sig" };
  const json = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

  function idToken(claims: Record<string, unknown>): string {
    const now = Math.floor(Date.now() / 1_000);
    const message = `${json({ alg: jwk.alg, kid: jwk.kid })}.${json({ iat: now, exp: now + 300, ...claims })}`;
    const signature = sign("RSA-SHA256", Buffer.from(message, "ascii"), keys.privateKey).toString("base64url");
    return `${message}.${signature}`;
  }

  return { jwk, idToken };
}
