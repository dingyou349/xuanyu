import { generateKeyPairSync } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  DEFAULT_BCRYPT_COST,
  LOGIN_ATTEMPT_LIMIT,
  LOGIN_ATTEMPT_WINDOW_SECONDS,
  MAX_BCRYPT_COST,
  MIN_BCRYPT_COST,
  resolveAuthConfig,
} from "../src/auth/config.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  JWT_AUDIENCE,
  JWT_ISSUER,
  JwtVerificationError,
  MIN_JWT_SECRET_BYTES,
  REFRESH_TOKEN_TTL_SECONDS,
  createJwtService,
  looksLikeJwt,
  sha256Hex,
  type JwtService,
} from "../src/auth/tokens.js";
import { ConfigError } from "../src/config.js";
import { JWT_NOW_SECONDS, TEST_JWT_SECRET, accessClaims, signHs256 } from "./auth-fixtures.js";

/**
 * B8-3a JWT 单元测试（设计文档 §5.2）。
 *
 * 这里只测"签名 / claims 校验"与"配置解析"两件事：负例全部用 test/auth-fixtures.ts 的
 * signHs256 独立构造（签名合法但 claims 非法），不复用 src 的签发路径，避免自证。
 */

const NOW = new Date(JWT_NOW_SECONDS * 1000);
const SECRET = Buffer.from(TEST_JWT_SECRET, "utf8");

function hs256(secret: Buffer = SECRET): JwtService {
  return createJwtService({ algorithm: "HS256", secret });
}

function signAccess(
  service: JwtService,
  overrides: { sub?: string; sid?: string; role?: "USER" | "ADMIN"; now?: Date; ttlSeconds?: number; jti?: string } = {},
): string {
  return service.sign({
    sub: overrides.sub ?? "user-1",
    sid: overrides.sid ?? "session-1",
    role: overrides.role ?? "USER",
    typ: "access",
    now: overrides.now ?? NOW,
    ttlSeconds: overrides.ttlSeconds ?? ACCESS_TOKEN_TTL_SECONDS,
    jti: overrides.jti,
  });
}

function expectJwtError(run: () => unknown, code: string): void {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(JwtVerificationError);
    expect((error as JwtVerificationError).code).toBe(code);
    return;
  }
  throw new Error("期望抛出 JwtVerificationError(" + code + ")，但未抛出");
}

describe("B8-3a JWT 签发与验签（HS256，默认算法）", () => {
  it("roundtrip：claims 与设计文档 §5.2 一致（iss/aud/sub/sid/role/typ/jti/iat/exp）", () => {
    const service = hs256();
    const token = signAccess(service);
    const claims = service.verify(token, { now: NOW });
    expect(claims.iss).toBe(JWT_ISSUER);
    expect(claims.aud).toBe(JWT_AUDIENCE);
    expect(claims.sub).toBe("user-1");
    expect(claims.sid).toBe("session-1");
    expect(claims.role).toBe("USER");
    expect(claims.typ).toBe("access");
    expect(claims.iat).toBe(JWT_NOW_SECONDS);
    expect(claims.exp).toBe(JWT_NOW_SECONDS + ACCESS_TOKEN_TTL_SECONDS);
    expect(claims.jti).not.toBe("");
  });

  it("header 是 {alg:HS256, typ:JWT}，令牌为三段式 base64url；未指定 jti 时每次不同", () => {
    const service = hs256();
    const token = signAccess(service);
    const parts = token.split(".");
    expect(parts).toHaveLength(3);
    expect(JSON.parse(Buffer.from(parts[0] ?? "", "base64url").toString("utf8"))).toEqual({
      alg: "HS256",
      typ: "JWT",
    });
    expect(looksLikeJwt(token)).toBe(true);
    // Spring 的不透明令牌是 43 字符 base64url、不含点号
    expect(looksLikeJwt("A".repeat(43))).toBe(false);
    const a = service.verify(token, { now: NOW }).jti;
    const b = service.verify(signAccess(service), { now: NOW }).jti;
    expect(a).not.toBe(b);
  });

  it("配置 kid 时写进 header（密钥轮换用），未配置则不出现 kid 键", () => {
    const withKid = createJwtService({ algorithm: "HS256", secret: SECRET, kid: "k-2026-10" });
    const header = JSON.parse(Buffer.from(signAccess(withKid).split(".")[0] ?? "", "base64url").toString("utf8"));
    expect(header.kid).toBe("k-2026-10");
    expect(withKid.kid).toBe("k-2026-10");
    const withoutKid = hs256();
    const header2 = JSON.parse(Buffer.from(signAccess(withoutKid).split(".")[0] ?? "", "base64url").toString("utf8"));
    expect(Object.hasOwn(header2, "kid")).toBe(false);
    expect(withoutKid.kid).toBeNull();
  });

  it("refresh 令牌 typ=refresh 且 exp 差 604800（AccountService.java:68 的 7 天刷新窗）", () => {
    const service = hs256();
    const token = service.sign({ sub: "user-1", sid: "session-1", role: "USER", typ: "refresh", now: NOW, ttlSeconds: REFRESH_TOKEN_TTL_SECONDS });
    const claims = service.verify(token, { now: NOW, expectedType: "refresh" });
    expect(claims.typ).toBe("refresh");
    expect(claims.exp - claims.iat).toBe(REFRESH_TOKEN_TTL_SECONDS);
  });

  it("HS256 密钥下限 32 字节（RFC 7518 §3.2）：短密钥 / 缺密钥都在构造期抛 ConfigError", () => {
    expect(MIN_JWT_SECRET_BYTES).toBe(32);
    expect(() => hs256(Buffer.alloc(31, 0x61))).toThrow(ConfigError);
    expect(() => hs256(Buffer.alloc(31, 0x61))).toThrow(/至少 32 字节/);
    expect(() => createJwtService({ algorithm: "HS256", secret: null })).toThrow(ConfigError);
    expect(() => hs256(Buffer.alloc(32, 0x61))).not.toThrow();
  });

  it("sha256Hex 是 AccountService.java:28-36 的 SHA-256 小写 hex（会话查找键）", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(sha256Hex("abc")).toHaveLength(64);
  });
});

describe("B8-3a JWT 验签失败分支（错误码精确、不泄漏内部细节）", () => {
  const service = hs256();

  it("形态错误：两段 / 四段 / 空段 → MALFORMED", () => {
    expectJwtError(() => service.verify("only-two.parts", { now: NOW }), "MALFORMED");
    expectJwtError(() => service.verify("a.b.c.d", { now: NOW }), "MALFORMED");
    expectJwtError(() => service.verify(".payload.signature", { now: NOW }), "MALFORMED");
    expectJwtError(() => service.verify("header..signature", { now: NOW }), "MALFORMED");
    expectJwtError(() => service.verify("", { now: NOW }), "MALFORMED");
  });

  it("header.alg 必须是本服务算法（alg:none 降级被拒）→ BAD_ALGORITHM", () => {
    const none = signHs256(accessClaims(), { header: { alg: "none", typ: "JWT" } });
    expectJwtError(() => service.verify(none, { now: NOW }), "BAD_ALGORITHM");
    const rs = signHs256(accessClaims(), { header: { alg: "RS256", typ: "JWT" } });
    expectJwtError(() => service.verify(rs, { now: NOW }), "BAD_ALGORITHM");
  });

  it("header.typ 必须是 JWT → MALFORMED", () => {
    const token = signHs256(accessClaims(), { header: { alg: "HS256", typ: "JWS" } });
    expectJwtError(() => service.verify(token, { now: NOW }), "MALFORMED");
  });

  it("签名错误：换密钥 / 篡改 payload / 非 base64url 签名 → BAD_SIGNATURE", () => {
    const token = signAccess(service);
    const parts = token.split(".");
    const tamperedPayload = Buffer.from(JSON.stringify(accessClaims({ sub: "attacker" })), "utf8").toString("base64url");
    expectJwtError(() => service.verify((parts[0] ?? "") + "." + tamperedPayload + "." + (parts[2] ?? ""), { now: NOW }), "BAD_SIGNATURE");
    expectJwtError(() => service.verify(token.slice(0, -2) + "AA", { now: NOW }), "BAD_SIGNATURE");
    expectJwtError(() => service.verify((parts[0] ?? "") + "." + (parts[1] ?? "") + ".!!!", { now: NOW }), "BAD_SIGNATURE");
    expectJwtError(() => hs256(Buffer.from("another-secret-another-secret-1234", "utf8")).verify(token, { now: NOW }), "BAD_SIGNATURE");
  });

  it("iss / aud 校验：iss 必须 horosa-cloud，aud 必须含 horosa-api（数组形态放行）", () => {
    expectJwtError(() => service.verify(signHs256(accessClaims({ iss: "someone-else" })), { now: NOW }), "WRONG_ISSUER");
    expectJwtError(() => service.verify(signHs256(accessClaims({ aud: "other-api" })), { now: NOW }), "WRONG_AUDIENCE");
    expectJwtError(() => service.verify(signHs256(accessClaims({ aud: ["other-api"] })), { now: NOW }), "WRONG_AUDIENCE");
    const audienceArray = signHs256(accessClaims({ aud: ["other-api", JWT_AUDIENCE] }));
    expect(service.verify(audienceArray, { now: NOW }).aud).toBe(JWT_AUDIENCE);
  });

  it("typ / expectedType：refresh 不能当 access 用，反之亦然 → WRONG_TYPE", () => {
    const refresh = service.sign({ sub: "user-1", sid: "session-1", role: "USER", typ: "refresh", now: NOW, ttlSeconds: REFRESH_TOKEN_TTL_SECONDS });
    expectJwtError(() => service.verify(refresh, { now: NOW, expectedType: "access" }), "WRONG_TYPE");
    expectJwtError(() => service.verify(signAccess(service), { now: NOW, expectedType: "refresh" }), "WRONG_TYPE");
    expectJwtError(() => service.verify(signHs256(accessClaims({ typ: "session" })), { now: NOW }), "WRONG_TYPE");
  });

  it("claim 类型/存在性：role / sub / sid / jti / iat / exp 缺失或类型错 → MISSING_CLAIM", () => {
    for (const overrides of [
      { role: "GUEST" },
      { role: undefined },
      { sub: "" },
      { sid: undefined },
      { jti: "" },
      { iat: "1700000000" },
      { exp: 1.5 },
      { exp: undefined },
    ]) {
      const token = signHs256(accessClaims(overrides as Record<string, unknown>));
      expectJwtError(() => service.verify(token, { now: NOW }), "MISSING_CLAIM");
    }
  });

  it("时间窗：exp<=now 过期 / nbf>now 未生效", () => {
    expectJwtError(() => service.verify(signAccess(service, { now: new Date((JWT_NOW_SECONDS - 901) * 1000) }), { now: NOW }), "EXPIRED");
    expectJwtError(() => service.verify(signHs256(accessClaims({ exp: JWT_NOW_SECONDS })), { now: NOW }), "EXPIRED");
    expectJwtError(() => service.verify(signHs256(accessClaims({ nbf: JWT_NOW_SECONDS + 60 })), { now: NOW }), "NOT_YET_VALID");
    const valid = signHs256(accessClaims({ nbf: JWT_NOW_SECONDS }));
    expect(service.verify(valid, { now: NOW }).sub).toBe("user-1");
  });
});

describe("B8-3a 鉴权配置解析（HOROSA_JWT_* / HOROSA_BCRYPT_COST）", () => {
  it("默认值：HS256 + cost 12 + 900s/604800s + 5 次/900s 节流窗（AccountService.java:95-103）", () => {
    const config = resolveAuthConfig({ env: { NODE_ENV: "test" } });
    expect(config.jwt.algorithm).toBe("HS256");
    expect(config.bcryptCost).toBe(DEFAULT_BCRYPT_COST);
    expect(DEFAULT_BCRYPT_COST).toBe(12);
    expect(config.accessTtlSeconds).toBe(900);
    expect(config.refreshTtlSeconds).toBe(604800);
    expect(config.loginAttemptLimit).toBe(LOGIN_ATTEMPT_LIMIT);
    expect(config.loginAttemptWindowSeconds).toBe(LOGIN_ATTEMPT_WINDOW_SECONDS);
    expect(LOGIN_ATTEMPT_LIMIT).toBe(5);
    expect(LOGIN_ATTEMPT_WINDOW_SECONDS).toBe(900);
  });

  it("非 production 缺 HOROSA_JWT_SECRET：生成一次性密钥 + 警告（设计文档偏差，已登记）", () => {
    const config = resolveAuthConfig({ env: { NODE_ENV: "test" } });
    expect(config.jwt.ephemeralSecret).toBe(true);
    expect(config.jwt.secret).not.toBeNull();
    expect((config.jwt.secret as Buffer).byteLength).toBeGreaterThanOrEqual(MIN_JWT_SECRET_BYTES);
    expect(config.warnings.join("")).toContain("HOROSA_JWT_SECRET");
    const service = createJwtService({ algorithm: config.jwt.algorithm, secret: config.jwt.secret });
    expect(service.verify(signAccess(service), { now: NOW }).sub).toBe("user-1");
  });

  it("production 缺 HOROSA_JWT_SECRET：启动失败（ConfigError）", () => {
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "production" } })).toThrow(ConfigError);
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "production" } })).toThrow(/HOROSA_JWT_SECRET/);
  });

  it("HOROSA_JWT_SECRET 过短 / 恰好 32 字节 / 带 kid", () => {
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_SECRET: "short-secret" } })).toThrow(ConfigError);
    const ok = resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_SECRET: "x".repeat(32), HOROSA_JWT_KID: "k1" } });
    expect(ok.jwt.ephemeralSecret).toBe(false);
    expect((ok.jwt.secret as Buffer).byteLength).toBe(32);
    expect(ok.jwt.kid).toBe("k1");
    expect(ok.warnings).toHaveLength(0);
  });

  it("HOROSA_BCRYPT_COST 只在 4–15 之间（生产 12）", () => {
    expect(MIN_BCRYPT_COST).toBe(4);
    expect(MAX_BCRYPT_COST).toBe(15);
    for (const value of ["4", "15"]) {
      expect(resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_BCRYPT_COST: value } }).bcryptCost).toBe(Number(value));
    }
    for (const value of ["3", "16", "abc", "-1", "12.5"]) {
      expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_BCRYPT_COST: value } })).toThrow(ConfigError);
    }
  });

  it("HOROSA_JWT_ALGORITHM 只支持 HS256 / EdDSA（大小写不敏感，ED25519 归一化为 EdDSA）", () => {
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_ALGORITHM: "bogus" } })).toThrow(ConfigError);
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_ALGORITHM: "EdDSA" } })).toThrow(/Ed25519/);
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_ALGORITHM: "ed25519" } })).toThrow(ConfigError);
  });
});

describe("B8-3a EdDSA（Ed25519 PEM）可选算法", () => {
  function withKeyFiles(run: (paths: { privatePath: string; publicPath: string }) => void): void {
    const dir = mkdtempSync(join(tmpdir(), "horosa-jwt-"));
    try {
      const pair = generateKeyPairSync("ed25519");
      const privatePath = join(dir, "jwt-ed25519.key");
      const publicPath = join(dir, "jwt-ed25519.pub");
      writeFileSync(privatePath, pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), "utf8");
      writeFileSync(publicPath, pair.publicKey.export({ type: "spki", format: "pem" }).toString(), "utf8");
      run({ privatePath, publicPath });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }

  it("resolveAuthConfig + createJwtService：EdDSA 签发/验签 roundtrip，header.alg=EdDSA", () => {
    withKeyFiles(({ privatePath, publicPath }) => {
      const config = resolveAuthConfig({
        env: {
          NODE_ENV: "test",
          HOROSA_JWT_ALGORITHM: "EdDSA",
          HOROSA_JWT_ED25519_PRIVATE_KEY_PATH: privatePath,
          HOROSA_JWT_ED25519_PUBLIC_KEY_PATH: publicPath,
          HOROSA_JWT_KID: "ed-1",
        },
      });
      expect(config.jwt.algorithm).toBe("EdDSA");
      expect(config.jwt.ephemeralSecret).toBe(false);
      const service = createJwtService({
        algorithm: config.jwt.algorithm,
        kid: config.jwt.kid,
        privateKeyPem: config.jwt.privateKeyPem,
        publicKeyPem: config.jwt.publicKeyPem,
      });
      const token = signAccess(service);
      const header = JSON.parse(Buffer.from(token.split(".")[0] ?? "", "base64url").toString("utf8"));
      expect(header.alg).toBe("EdDSA");
      expect(header.kid).toBe("ed-1");
      expect(service.verify(token, { now: NOW }).sub).toBe("user-1");
      expectJwtError(() => hs256().verify(token, { now: NOW }), "BAD_ALGORITHM");
    });
  });

  it("EdDSA 缺 PEM 路径 / 文件不存在 / 非 PEM 内容都在启动期抛 ConfigError", () => {
    expect(() => resolveAuthConfig({ env: { NODE_ENV: "test", HOROSA_JWT_ALGORITHM: "EdDSA", HOROSA_JWT_ED25519_PUBLIC_KEY_PATH: "x.pem" } })).toThrow(ConfigError);
    expect(() => resolveAuthConfig({
      env: {
        NODE_ENV: "test",
        HOROSA_JWT_ALGORITHM: "EdDSA",
        HOROSA_JWT_ED25519_PRIVATE_KEY_PATH: "does-not-exist.pem",
        HOROSA_JWT_ED25519_PUBLIC_KEY_PATH: "does-not-exist.pub",
      },
    })).toThrow(/读取失败/);
    const dir = mkdtempSync(join(tmpdir(), "horosa-jwt-bad-"));
    try {
      const notPem = join(dir, "not-pem.txt");
      writeFileSync(notPem, "just text", "utf8");
      expect(() => resolveAuthConfig({
        env: {
          NODE_ENV: "test",
          HOROSA_JWT_ALGORITHM: "EdDSA",
          HOROSA_JWT_ED25519_PRIVATE_KEY_PATH: notPem,
          HOROSA_JWT_ED25519_PUBLIC_KEY_PATH: notPem,
        },
      })).toThrow(/不是 PEM 格式/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("EdDSA 私钥必须是 ed25519 类型（RSA PEM → ConfigError，不静默降级）", () => {
    const dir = mkdtempSync(join(tmpdir(), "horosa-jwt-rsa-"));
    try {
      const rsa = generateKeyPairSync("rsa", { modulusLength: 2048 });
      const rsaPrivatePath = join(dir, "rsa.key");
      const rsaPublicPath = join(dir, "rsa.pub");
      writeFileSync(rsaPrivatePath, rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), "utf8");
      writeFileSync(rsaPublicPath, rsa.publicKey.export({ type: "spki", format: "pem" }).toString(), "utf8");
      expect(() => createJwtService({
        algorithm: "EdDSA",
        privateKeyPem: rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
        publicKeyPem: rsa.publicKey.export({ type: "spki", format: "pem" }).toString(),
      })).toThrow(/必须是 ed25519 类型/);
      expect(() => createJwtService({ algorithm: "EdDSA", privateKeyPem: null, publicKeyPem: null })).toThrow(ConfigError);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
