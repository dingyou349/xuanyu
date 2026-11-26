import { randomUUID } from "node:crypto";

import { ApiError, apiErrors } from "../errors.js";
import type { NewSession, SessionRepository, SessionRow } from "../repos/sessions.js";
import type { NewUser, UserRepository, UserRow } from "../repos/users.js";
import { allowedFields, asObject, emailField, passwordField, textField } from "./input.js";
import {
  BCRYPT_COST,
  DUMMY_PASSWORD_HASH,
  hashPassword,
  verifyAccountPassword,
  verifyPassword,
} from "./password.js";
import { unauthorized, type PrincipalRole } from "./principal.js";
import { oauthLinkPasswordError } from "./oauth.js";
import { registrationMailbox } from "./registrationEmail.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  looksLikeJwt,
  sha256Hex,
  type JwtClaims,
  type JwtService,
} from "./tokens.js";

/**
 * 鉴权域服务（B8-3a）：逐行复刻 backend/src/main/java/com/horosa/mobile/AccountService.java:58-138。
 *
 * 与 Spring 的差异只有一处（设计文档 §5.2/§5.3/§5.7）：
 *   - 新登录/刷新签发 JWT（HS256 或 EdDSA），sessions 仍落表（hash 为 JWT 的 SHA-256），
 *     logout/refresh 的即时吊销语义与 Spring 完全一致；
 *   - 切换期仍接受 Spring 签发的 opaque access token（§5.7 双读），响应头标 X-Horosa-Token-Mode: legacy。
 * 其余校验顺序、错误码、中文文案、节流数值全部与 Java 对齐。
 */

/** AccountService.java:44-56 —— /me 的 5 个字段 */
export interface AuthUser {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: string;
  readonly status: string;
}

/** AccountService.java:58-69 —— 登录/注册/刷新的响应体 */
export interface IssuedTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly expiresIn: number;
  readonly user: AuthUser;
}

export type TokenMode = "jwt" | "legacy";

export interface AuthSessionContext {
  readonly user: UserRow;
  readonly session: SessionRow;
  /** jwt = 本次用 JWT 验签通过；legacy = 切换期回退到 opaque 令牌查表（§5.7） */
  readonly mode: TokenMode;
}

interface PreparedSession {
  readonly row: NewSession;
  readonly tokens: IssuedTokens;
}

export interface AuthServiceOptions {
  readonly users: AwaitableRepository<UserRepository>;
  readonly sessions: AwaitableRepository<SessionRepository>;
  readonly jwt: JwtService;
  /** Persistent runtimes recheck the verified credentials under the account lock when inserting. */
  readonly issueSession?: (user: UserRow, session: NewSession) => Promise<SessionRow>;
  /** A failed replacement write must leave the previous session usable. */
  readonly rotateSession: (user: UserRow, previous: SessionRow, next: NewSession) => SessionRow | null | Promise<SessionRow | null>;
  /** Persistent registration commits the initial session together with the account. */
  readonly registerAccount?: (account: NewUser, prepare: (user: UserRow) => PreparedSession) => Promise<IssuedTokens>;
  readonly now?: () => Date;
  /** AccountService.java:17 的 cost（默认 12；测试可降到 4 提速） */
  readonly bcryptCost?: number;
  readonly hashPassword?: (password: string, cost: number) => Promise<string>;
  readonly verifyPassword?: (password: string, hash: string) => Promise<boolean>;
  /** 用户不存在时用于对齐耗时的哈希（默认 DUMMY_PASSWORD_HASH，cost 12） */
  readonly dummyPasswordHash?: string;
  readonly loginAttemptLimit?: number;
  readonly loginAttemptWindowSeconds?: number;
  readonly accessTtlSeconds?: number;
  readonly refreshTtlSeconds?: number;
}

type AwaitableRepository<T> = {
  readonly [K in keyof T]: T[K] extends (...args: infer Args) => infer Result
    ? (...args: Args) => Result | Promise<Result>
    : T[K];
};

/**
 * 令牌长度门（AccountService.java:112 `Input.text(n, "refreshToken", 1, 200)`）：
 *   - 不透明令牌 200 码点，与 Java 逐字对齐；
 *   - JWT 紧凑序列化（header.payload.signature）约 300 码点，必须放宽到显式上界，
 *     否则 Node 签发的新令牌自己都换不了（已登记为 B8-3a 已知偏差，见 docs/architecture）。
 * 放宽只作用于"三段点号"形态：这类值先验签，验签失败一律 401，不会成为绕过路径。
 */
const MAX_OPAQUE_REFRESH_TOKEN_CODE_POINTS = 200;
const MAX_JWT_TOKEN_CODE_POINTS = 8192;

export interface AuthService {
  register(body: unknown): Promise<IssuedTokens>;
  login(body: unknown, clientIp: string): Promise<IssuedTokens>;
  refresh(body: unknown): Promise<IssuedTokens>;
  logout(context: AuthSessionContext): Promise<{ readonly ok: true }>;
  authenticate(authorization: string | undefined): Promise<AuthSessionContext>;
  verifyForLink(authorization: string | undefined, password: string): Promise<AuthSessionContext>;
}

export function toAuthUser(user: UserRow): AuthUser {
  return Object.freeze({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    role: user.role,
    status: user.status,
  });
}

/** Prepare the normal session pair for insertion by the caller's transaction. */
export function prepareAuthSession(user: UserRow, jwt: JwtService, issuedAt: Date, accessTtl: number, refreshTtl: number): PreparedSession {
  if (user.status !== "ACTIVE") throw unauthorized();
  const sessionId = randomUUID();
  const role: PrincipalRole = user.role === "ADMIN" ? "ADMIN" : "USER";
  const claims = { sub: user.id, sid: sessionId, role, now: issuedAt };
  const accessToken = jwt.sign({ ...claims, typ: "access", ttlSeconds: accessTtl });
  const refreshToken = jwt.sign({ ...claims, typ: "refresh", ttlSeconds: refreshTtl });
  const row: NewSession = {
    id: sessionId,
    userId: user.id,
    accessHash: sha256Hex(accessToken),
    refreshHash: sha256Hex(refreshToken),
    accessExpires: new Date(issuedAt.getTime() + accessTtl * 1000),
    refreshExpires: new Date(issuedAt.getTime() + refreshTtl * 1000),
    revoked: false,
  };
  const tokens = Object.freeze({ accessToken, refreshToken, expiresIn: accessTtl, user: toAuthUser(user) });
  return { row, tokens };
}

export function createAuthService(options: AuthServiceOptions): AuthService {
  const now = options.now ?? ((): Date => new Date());
  const bcryptCost = options.bcryptCost ?? BCRYPT_COST;
  const hashPasswordFn = options.hashPassword ?? hashPassword;
  const verifyPasswordFn = options.verifyPassword ?? verifyPassword;
  const dummyHash = options.dummyPasswordHash ?? DUMMY_PASSWORD_HASH;
  const loginAttemptLimit = options.loginAttemptLimit ?? 5;
  const loginAttemptWindowSeconds = options.loginAttemptWindowSeconds ?? 900;
  const accessTtl = options.accessTtlSeconds ?? ACCESS_TOKEN_TTL_SECONDS;
  const refreshTtl = options.refreshTtlSeconds ?? REFRESH_TOKEN_TTL_SECONDS;
  /** AccountService.java:19 —— 进程内节流表，key = sha256(ip + email) */
  const attempts = new Map<string, { failures: number; pending: number; untilMs: number }>();

  /** AccountService.java:58-69 —— 新会话 + 一对令牌（access 900s / refresh 604800s） */
  function prepareSession(user: UserRow): PreparedSession {
    return prepareAuthSession(user, options.jwt, now(), accessTtl, refreshTtl);
  }

  async function issue(user: UserRow): Promise<IssuedTokens> {
    const { row, tokens } = prepareSession(user);
    if (options.issueSession) await options.issueSession(user, row);
    else await options.sessions.insert(row);
    return tokens;
  }

  /** AccountService.java:127-128 —— 账号必须存在且 ACTIVE，否则 401 */
  async function requireActiveUser(userId: string): Promise<UserRow> {
    const user = await options.users.findById(userId);
    if (user === null || user.status !== "ACTIVE") throw unauthorized();
    return user;
  }

  /** §5.2 校验顺序：验签 → iss/aud/exp → typ=access → 查 sessions 未吊销且未过期 → 账号 ACTIVE */
  async function authenticateJwt(token: string): Promise<AuthSessionContext> {
    let claims: JwtClaims;
    try {
      claims = options.jwt.verify(token, { now: now(), expectedType: "access" });
    } catch {
      throw unauthorized();
    }
    const session = await options.sessions.findById(claims.sid);
    if (session === null || session.userId !== claims.sub) throw unauthorized();
    const currentMs = now().getTime();
    if (session.revoked || session.accessExpires.getTime() <= currentMs || session.refreshExpires.getTime() <= currentMs) throw unauthorized();
    return { user: await requireActiveUser(session.userId), session, mode: "jwt" };
  }

  /** §5.7 切换期：先验 JWT，不像 JWT 才回退 opaque 令牌查表（AccountService.java:123-130 的原语义） */
  async function authenticateLegacy(token: string, authorization: string): Promise<AuthSessionContext> {
    if (authorization.length > 250) throw unauthorized();
    const session = await options.sessions.findByAccessHash(sha256Hex(token));
    if (session === null || session.revoked) throw unauthorized();
    if (session.accessExpires.getTime() <= now().getTime()) throw unauthorized();
    return { user: await requireActiveUser(session.userId), session, mode: "legacy" };
  }

  async function authenticate(authorization: string | undefined): Promise<AuthSessionContext> {
    if (authorization === undefined || !authorization.startsWith("Bearer ")) throw unauthorized();
    const token = authorization.slice("Bearer ".length);
    if (token === "") throw unauthorized();
    return looksLikeJwt(token) ? authenticateJwt(token) : authenticateLegacy(token, authorization);
  }

  async function verifyForLink(authorization: string | undefined, password: string): Promise<AuthSessionContext> {
    const context = await authenticate(authorization);
    if (!await verifyAccountPassword(password, context.user.passwordHash, verifyPasswordFn, dummyHash)) throw oauthLinkPasswordError();
    return context;
  }

  /** AccountService.java:71-85 */
  async function register(body: unknown): Promise<IssuedTokens> {
    const object = asObject(body);
    allowedFields(object, ["email", "password", "displayName"]);
    const email = emailField(object);
    registrationMailbox(email);
    const password = passwordField(object);
    const displayName = textField(object, "displayName", 1, 40).trim();
    if (displayName === "") throw apiErrors.invalidInput();
    if (await options.users.findByEmail(email) !== null) throw apiErrors.emailExists();
    const passwordHash = await hashPasswordFn(password, bcryptCost);
    const account = { email, passwordHash, displayName };
    let user: UserRow;
    try {
      if (options.registerAccount) return await options.registerAccount(account, prepareSession);
      user = await options.users.insert(account);
    } catch (error) {
      // A concurrent registration may win while the password is being hashed.
      if (error instanceof ApiError && error.code === "CONFLICT" && await options.users.findByEmail(email) !== null) {
        throw apiErrors.emailExists();
      }
      throw error;
    }
    return issue(user);
  }

  /** AccountService.java:87-108（含 5 次/900s 节流与 dummy compare） */
  async function login(body: unknown, clientIp: string): Promise<IssuedTokens> {
    const object = asObject(body);
    allowedFields(object, ["email", "password"]);
    const email = emailField(object);
    const password = textField(object, "password", 1, 256);
    const key = sha256Hex(clientIp + email);
    const currentMs = now().getTime();
    for (const [attemptKey, attempt] of attempts) {
      if (attempt.pending === 0 && attempt.untilMs < currentMs) attempts.delete(attemptKey);
    }
    if (attempts.size > 10000) throw apiErrors.loginThrottled();
    const attempt = attempts.get(key) ?? { failures: 0, pending: 0, untilMs: currentMs };
    if (attempt.untilMs < currentMs) attempt.failures = 0;
    if (attempt.failures + attempt.pending >= loginAttemptLimit) throw apiErrors.loginThrottled();
    attempt.pending += 1;
    attempts.set(key, attempt);
    try {
      const user = await options.users.findByEmail(email);
      const matches = await verifyAccountPassword(password, user?.passwordHash, verifyPasswordFn, dummyHash);
      if (!matches || user === null || user.status !== "ACTIVE") {
        const deadline = currentMs + loginAttemptWindowSeconds * 1000;
        if (deadline >= now().getTime()) {
          attempt.failures += 1;
          attempt.untilMs = Math.max(attempt.untilMs, deadline);
        }
        throw unauthorized();
      }
      attempt.failures = 0;
      return await issue(user);
    } finally {
      attempt.pending -= 1;
      if (attempt.pending === 0 && attempt.failures === 0) attempts.delete(key);
    }
  }

  /** AccountService.java:110-121 —— 轮换：旧 session 立刻吊销，换一对新令牌 */
  async function refresh(body: unknown): Promise<IssuedTokens> {
    const object = asObject(body);
    allowedFields(object, ["refreshToken"]);
    const value = textField(object, "refreshToken", 1, MAX_JWT_TOKEN_CODE_POINTS);
    const jwtShaped = looksLikeJwt(value);
    if (!jwtShaped && [...value].length > MAX_OPAQUE_REFRESH_TOKEN_CODE_POINTS) {
      throw apiErrors.invalidInput();
    }
    if (jwtShaped) {
      try {
        options.jwt.verify(value, { now: now(), expectedType: "refresh" });
      } catch {
        throw unauthorized();
      }
    }
    const session = await options.sessions.findByRefreshHash(sha256Hex(value));
    if (session === null) throw unauthorized();
    const user = await options.users.findById(session.userId);
    if (user === null) throw unauthorized();
    if (session.revoked || session.refreshExpires.getTime() <= now().getTime()) throw unauthorized();
    if (user.status !== "ACTIVE") throw unauthorized();
    const { row, tokens } = prepareSession(user);
    if (await options.rotateSession(user, session, row) === null) throw unauthorized();
    return tokens;
  }

  /** AccountService.java:136-138 —— s.revoked = true */
  async function logout(context: AuthSessionContext): Promise<{ readonly ok: true }> {
    await options.sessions.revoke(context.session.id);
    return Object.freeze({ ok: true as const });
  }

  return Object.freeze({ register, login, refresh, logout, authenticate, verifyForLink });
}
