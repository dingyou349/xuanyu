import {
  createHash,
  createHmac,
  createPrivateKey,
  createPublicKey,
  randomBytes,
  sign as signPayload,
  timingSafeEqual,
  verify as verifySignature,
  type KeyObject,
} from "node:crypto";

import { ConfigError } from "../config.js";
import type { PrincipalRole } from "./principal.js";

/**
 * JWT 签发 / 验签（B8-3a，设计文档 §5.2）。
 *
 * 算法：EdDSA（Ed25519）可选，默认 HS256（HOROSA_JWT_SECRET ≥32 字节）；不引第三方库，全部走 node:crypto。
 * 声称（claims）：iss=horosa-cloud / aud=horosa-api / sub=<userId> / sid=<sessionId> / role /
 * typ=access|refresh / jti / iat / exp；header 带 kid（可选）。
 * 采用 JWS 紧凑序列化（RFC 7515）：base64url(header).base64url(payload).base64url(signature)。
 *
 * 为什么仍查表：纯 JWT 无状态无法实现"logout 立刻失效"，设计文档 §5.2/§5.3 保留 sessions 查表；
 * 本文件只负责签名与 claims 校验，会话/账号校验在 service.ts。
 */

export const JWT_ISSUER = "horosa-cloud";
export const JWT_AUDIENCE = "horosa-api";
/** 设计文档 §5.2 —— access TTL 900s（与 Spring 的 expiresIn:900 一致） */
export const ACCESS_TOKEN_TTL_SECONDS = 900;
/** 设计文档 §5.2 —— refresh TTL 604800s（与 Spring 的 refresh_expires 一致） */
export const REFRESH_TOKEN_TTL_SECONDS = 604800;
/** 设计文档 §5.2 —— HS256 密钥下限 32 字节（RFC 7518 §3.2） */
export const MIN_JWT_SECRET_BYTES = 32;

export type JwtAlgorithm = "HS256" | "EdDSA";
export type JwtTokenType = "access" | "refresh";

export interface JwtClaims {
  readonly iss: string;
  readonly aud: string;
  readonly sub: string;
  readonly sid: string;
  readonly role: PrincipalRole;
  readonly typ: JwtTokenType;
  readonly jti: string;
  readonly iat: number;
  readonly exp: number;
}

export type JwtErrorCode =
  | "MALFORMED"
  | "BAD_ALGORITHM"
  | "BAD_SIGNATURE"
  | "MISSING_CLAIM"
  | "WRONG_ISSUER"
  | "WRONG_AUDIENCE"
  | "WRONG_TYPE"
  | "EXPIRED"
  | "NOT_YET_VALID";

export class JwtVerificationError extends Error {
  readonly code: JwtErrorCode;

  constructor(code: JwtErrorCode, message: string) {
    super(message);
    this.name = "JwtVerificationError";
    this.code = code;
  }
}

export interface JwtServiceOptions {
  readonly algorithm: JwtAlgorithm;
  readonly kid?: string | null;
  /** HS256 用：≥32 字节（设计文档 §5.2） */
  readonly secret?: Buffer | null;
  /** EdDSA 用：PEM 编码的 Ed25519 私钥（缺省则无法签发） */
  readonly privateKeyPem?: string | null;
  /** EdDSA 用：PEM 编码的 Ed25519 公钥（缺省则无法验签） */
  readonly publicKeyPem?: string | null;
}

export interface SignTokenInput {
  readonly sub: string;
  readonly sid: string;
  readonly role: PrincipalRole;
  readonly typ: JwtTokenType;
  readonly now: Date;
  readonly ttlSeconds: number;
  /** 缺省随机 16 字节 base64url（每个令牌唯一） */
  readonly jti?: string;
}

export interface VerifyTokenOptions {
  readonly now?: Date;
  /** 指定时要求 typ 完全一致（refresh 不能当 access 用，设计文档 §5.2） */
  readonly expectedType?: JwtTokenType;
}

export interface JwtService {
  readonly algorithm: JwtAlgorithm;
  readonly kid: string | null;
  sign(input: SignTokenInput): string;
  verify(token: string, options?: VerifyTokenOptions): JwtClaims;
}

/** AccountService.java:28-36 —— SHA-256 → 小写 hex（会话查找与登录节流键都用它）。 */
export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * 区分"JWT 意图"与"切换期 opaque 令牌"（设计文档 §5.7）：
 * Spring 的 opaque 令牌是 43 字符 base64url，不含 "."，所以出现两段点号即视为 JWT（验签失败就 401，不回退）。
 */
export function looksLikeJwt(value: string): boolean {
  return value.split(".").length === 3;
}

interface Signer {
  sign(data: string): Buffer;
  verify(data: string, signature: Buffer): boolean;
}

export function createJwtService(options: JwtServiceOptions): JwtService {
  const algorithm = options.algorithm;
  const kid = options.kid ?? null;
  const signer = algorithm === "HS256" ? createHs256Signer(options.secret ?? null) : createEdDsaSigner(options);

  return Object.freeze({
    algorithm,
    kid,
    sign(input: SignTokenInput): string {
      const header: Record<string, unknown> = { alg: algorithm, typ: "JWT" };
      if (kid !== null) header.kid = kid;
      const nowSeconds = Math.floor(input.now.getTime() / 1000);
      const payload: JwtClaims = {
        iss: JWT_ISSUER,
        aud: JWT_AUDIENCE,
        sub: input.sub,
        sid: input.sid,
        role: input.role,
        typ: input.typ,
        jti: input.jti ?? randomBytes(16).toString("base64url"),
        iat: nowSeconds,
        exp: nowSeconds + input.ttlSeconds,
      };
      const signingInput = encodeSegment(header) + "." + encodeSegment(payload);
      return signingInput + "." + signer.sign(signingInput).toString("base64url");
    },
    verify(token: string, verifyOptions: VerifyTokenOptions = {}): JwtClaims {
      const parts = token.split(".");
      if (parts.length !== 3) throw new JwtVerificationError("MALFORMED", "JWT 必须是三段式");
      const headerPart = parts[0] ?? "";
      const payloadPart = parts[1] ?? "";
      const signaturePart = parts[2] ?? "";
      if (headerPart === "" || payloadPart === "" || signaturePart === "") {
        throw new JwtVerificationError("MALFORMED", "JWT 有空段");
      }
      const header = decodeObject(headerPart, "header");
      if (header.alg !== algorithm) {
        throw new JwtVerificationError("BAD_ALGORITHM", "alg 必须是 " + algorithm + "，实际 " + String(header.alg));
      }
      if (header.typ !== "JWT") throw new JwtVerificationError("MALFORMED", "header.typ 必须是 JWT");
      const signature = decodeSignature(signaturePart);
      const signingInput = headerPart + "." + payloadPart;
      if (!signer.verify(signingInput, signature)) {
        throw new JwtVerificationError("BAD_SIGNATURE", "签名校验失败");
      }
      return validateClaims(decodeObject(payloadPart, "payload"), verifyOptions);
    },
  });
}

function createHs256Signer(secret: Buffer | null): Signer {
  if (secret === null) throw new ConfigError("JWT 算法 HS256 需要 HOROSA_JWT_SECRET");
  if (secret.byteLength < MIN_JWT_SECRET_BYTES) {
    throw new ConfigError(
      "HOROSA_JWT_SECRET 至少 " + String(MIN_JWT_SECRET_BYTES) + " 字节，实际 " + String(secret.byteLength),
    );
  }
  return {
    sign(data: string): Buffer {
      return createHmac("sha256", secret).update(data, "utf8").digest();
    },
    verify(data: string, signature: Buffer): boolean {
      const expected = createHmac("sha256", secret).update(data, "utf8").digest();
      if (expected.length !== signature.length) return false;
      return timingSafeEqual(expected, signature);
    },
  };
}

function createEdDsaSigner(options: JwtServiceOptions): Signer {
  const privateKey = parseEd25519Key(options.privateKeyPem ?? null, "私钥", true);
  const publicKey = parseEd25519Key(options.publicKeyPem ?? null, "公钥", false);
  return {
    sign(data: string): Buffer {
      return signPayload(null, Buffer.from(data, "utf8"), privateKey);
    },
    verify(data: string, signature: Buffer): boolean {
      return verifySignature(null, Buffer.from(data, "utf8"), publicKey, signature);
    },
  };
}

function parseEd25519Key(pem: string | null, label: string, isPrivate: boolean): KeyObject {
  if (pem === null || pem.trim() === "") {
    throw new ConfigError("JWT 算法 EdDSA 需要 Ed25519 " + label + " PEM（HOROSA_JWT_ED25519_*）");
  }
  let key: KeyObject;
  try {
    key = isPrivate
      ? createPrivateKey({ key: pem, format: "pem" })
      : createPublicKey({ key: pem, format: "pem" });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ConfigError("Ed25519 " + label + " PEM 解析失败：" + reason);
  }
  if (key.asymmetricKeyType !== "ed25519") {
    throw new ConfigError("Ed25519 " + label + " 必须是 ed25519 类型，实际 " + String(key.asymmetricKeyType));
  }
  return key;
}

function encodeSegment(value: unknown): string {
  return Buffer.from(JSON.stringify(value), "utf8").toString("base64url");
}

function decodeObject(part: string, label: string): Record<string, unknown> {
  if (!/^[A-Za-z0-9_-]+$/.test(part) || part.length % 4 === 1) {
    throw new JwtVerificationError("MALFORMED", "JWT " + label + " 不是合法 base64url");
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    throw new JwtVerificationError("MALFORMED", "JWT " + label + " 不是合法 JSON");
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new JwtVerificationError("MALFORMED", "JWT " + label + " 必须是 JSON 对象");
  }
  return parsed as Record<string, unknown>;
}

function decodeSignature(part: string): Buffer {
  if (!/^[A-Za-z0-9_-]+$/.test(part) || part.length % 4 === 1) {
    throw new JwtVerificationError("BAD_SIGNATURE", "JWT 签名不是合法 base64url");
  }
  return Buffer.from(part, "base64url");
}

function validateClaims(payload: Record<string, unknown>, options: VerifyTokenOptions): JwtClaims {
  if (payload.iss !== JWT_ISSUER) {
    throw new JwtVerificationError("WRONG_ISSUER", "iss 必须是 " + JWT_ISSUER);
  }
  const audience = payload.aud;
  const audienceOk =
    typeof audience === "string"
      ? audience === JWT_AUDIENCE
      : Array.isArray(audience) && audience.includes(JWT_AUDIENCE);
  if (!audienceOk) throw new JwtVerificationError("WRONG_AUDIENCE", "aud 必须包含 " + JWT_AUDIENCE);
  const typ = readClaimString(payload, "typ");
  if (typ !== "access" && typ !== "refresh") {
    throw new JwtVerificationError("WRONG_TYPE", "typ 必须是 access 或 refresh，实际 " + typ);
  }
  if (options.expectedType !== undefined && typ !== options.expectedType) {
    throw new JwtVerificationError("WRONG_TYPE", "需要 " + options.expectedType + " 令牌，实际 " + typ);
  }
  const role = readClaimString(payload, "role");
  if (role !== "USER" && role !== "ADMIN") {
    throw new JwtVerificationError("MISSING_CLAIM", "role 必须是 USER 或 ADMIN，实际 " + role);
  }
  const sub = readClaimString(payload, "sub");
  const sid = readClaimString(payload, "sid");
  const jti = readClaimString(payload, "jti");
  const iat = readClaimNumber(payload, "iat");
  const exp = readClaimNumber(payload, "exp");
  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  if (payload.nbf !== undefined) {
    const nbf = readClaimNumber(payload, "nbf");
    if (nbf > nowSeconds) throw new JwtVerificationError("NOT_YET_VALID", "nbf 尚未生效");
  }
  if (exp <= nowSeconds) throw new JwtVerificationError("EXPIRED", "JWT 已过期");
  return Object.freeze({ iss: JWT_ISSUER, aud: JWT_AUDIENCE, sub, sid, role, typ, jti, iat, exp });
}

function readClaimString(payload: Record<string, unknown>, key: string): string {
  const value = payload[key];
  if (typeof value !== "string" || value === "") {
    throw new JwtVerificationError("MISSING_CLAIM", "缺少字符串 claim：" + key);
  }
  return value;
}

function readClaimNumber(payload: Record<string, unknown>, key: string): number {
  const value = payload[key];
  if (typeof value !== "number" || !Number.isSafeInteger(value)) {
    throw new JwtVerificationError("MISSING_CLAIM", "缺少整数 claim：" + key);
  }
  return value;
}