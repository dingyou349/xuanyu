import type { FastifyReply } from "fastify";

import { respondJson } from "../lib/rawJson.js";
import type { RouteHandler } from "../routes/contract.js";
import { resolveAuthConfig, type AuthConfig } from "./config.js";
import type { Principal, PrincipalResolver } from "./principal.js";
import { createMemorySessionRepository, type MemorySessionRepository, type SessionRepository } from "../repos/sessions.js";
import type { UserRepository } from "../repos/users.js";
import { createMemoryUserRepository } from "../repos/users.js";
import { createAuthService, toAuthUser, type AuthService, type TokenMode } from "./service.js";
import { createJwtService } from "./tokens.js";
import { seedShadowAdmin } from "../testing/shadowSeed.js";

/**
 * 鉴权域装配（B8-3a）：配置 → JWT → 仓储 → 服务 → 5 个契约 handler + Principal 解析器。
 *
 * 契约 key 直接取自 docs/contract/openapi.v1.json（AccountController.java:17-41 的 5 条 mapping），
 * 交给 `buildServer({ implemented })` 即可接管这 5 条路由；本文件不碰 app.ts 的默认装配表（他人 scope）。
 */

/** 契约 operation 的 key（`<METHOD> <path>`，与 src/routes/contract.ts:routeKey 同构） */
export const AUTH_HANDLER_KEYS = Object.freeze({
  register: "POST /api/v1/auth/register",
  login: "POST /api/v1/auth/login",
  refresh: "POST /api/v1/auth/refresh",
  logout: "POST /api/v1/auth/logout",
  me: "GET /api/v1/me",
} as const);

export interface AuthRuntimeOptions {
  readonly env?: NodeJS.ProcessEnv;
  /** 已解析的配置（测试/JWT 算法切换）；缺省用 resolveAuthConfig(env) */
  readonly config?: AuthConfig;
  readonly now?: () => Date;
  readonly users?: UserRepository;
  readonly sessions?: MemorySessionRepository;
  readonly bcryptCost?: number;
}

export interface AuthRuntime {
  readonly config: AuthConfig;
  readonly service: AuthService;
  readonly users: UserRepository;
  readonly sessions: SessionRepository;
  /** 5 条已实现路由，key 必须是契约里的 operation（否则 registerContractRoutes 启动即抛） */
  readonly handlers: Readonly<Record<string, RouteHandler>>;
  /** 供订单/图表等域注入的服务端 Principal 解析器（取代 B8-1 的 header 测试解析器） */
  readonly resolvePrincipal: PrincipalResolver;
}

export function createAuthRuntime(options: AuthRuntimeOptions = {}): AuthRuntime {
  const config = options.config ?? resolveAuthConfig({ env: options.env ?? process.env });
  const now = options.now ?? ((): Date => new Date());
  const users = options.users ?? createMemoryUserRepository({ now });
  const sessions = options.sessions ?? createMemorySessionRepository({ now });
  // 影子对拍专用 ADMIN 种子（默认不生效：未设 HOROSA_SHADOW_ADMIN_EMAIL/PASSWORD 时直接返回）
  seedShadowAdmin({
    env: options.env ?? process.env,
    users,
    bcryptCost: options.bcryptCost ?? config.bcryptCost,
  });
  const jwt = createJwtService({
    algorithm: config.jwt.algorithm,
    kid: config.jwt.kid,
    secret: config.jwt.secret,
    privateKeyPem: config.jwt.privateKeyPem,
    publicKeyPem: config.jwt.publicKeyPem,
  });
  const service = createAuthService({
    users,
    sessions,
    jwt,
    now,
    rotateSession: (_user, previous, next) => sessions.rotateRefresh(previous, next, now()),
    bcryptCost: options.bcryptCost ?? config.bcryptCost,
    loginAttemptLimit: config.loginAttemptLimit,
    loginAttemptWindowSeconds: config.loginAttemptWindowSeconds,
    accessTtlSeconds: config.accessTtlSeconds,
    refreshTtlSeconds: config.refreshTtlSeconds,
  });

  const handlers = createAuthHandlers(service);
  const resolvePrincipal = createPrincipalResolver(service);
  return Object.freeze({ config, service, users, sessions, handlers, resolvePrincipal });
}

/** Share the wire contract between the in-memory and persistent auth runtimes. */
export function createAuthHandlers(service: AuthService): Readonly<Record<string, RouteHandler>> {
  /** AccountController.java:18-20 —— return accounts.register(n); 200 + IssuedTokens */
  const register: RouteHandler = async (request, reply): Promise<void> => {
    reply.header("Cache-Control", "no-store");
    respondJson(reply, await service.register(request.body));
  };

  /** AccountController.java:23-25 —— 节流键用 r.getRemoteAddr()，Fastify 对应 request.ip */
  const login: RouteHandler = async (request, reply): Promise<void> => {
    reply.header("Cache-Control", "no-store");
    respondJson(reply, await service.login(request.body, request.ip));
  };

  /** AccountController.java:28-30 */
  const refresh: RouteHandler = async (request, reply): Promise<void> => {
    reply.header("Cache-Control", "no-store");
    respondJson(reply, await service.refresh(request.body));
  };

  /** AccountController.java:33-36 —— accounts.logout(h) 内部 authenticate(h)，响应 {ok:true} */
  const logout: RouteHandler = async (request, reply): Promise<void> => {
    reply.header("Cache-Control", "no-store");
    const context = await service.authenticate(request.headers.authorization);
    applyTokenModeHeader(reply, context.mode);
    respondJson(reply, await service.logout(context));
  };

  /** AccountController.java:39-41 —— accounts.user(accounts.authenticate(h)) */
  const me: RouteHandler = async (request, reply): Promise<void> => {
    reply.header("Cache-Control", "no-store");
    const context = await service.authenticate(request.headers.authorization);
    applyTokenModeHeader(reply, context.mode);
    respondJson(reply, toAuthUser(context.user));
  };

  return Object.freeze({
    [AUTH_HANDLER_KEYS.register]: register,
    [AUTH_HANDLER_KEYS.login]: login,
    [AUTH_HANDLER_KEYS.refresh]: refresh,
    [AUTH_HANDLER_KEYS.logout]: logout,
    [AUTH_HANDLER_KEYS.me]: me,
  });

}

export function createPrincipalResolver(service: AuthService): PrincipalResolver {
  return async (request): Promise<Principal> => {
    const context = await service.authenticate(request.headers.authorization);
    return { userId: context.user.id, role: context.user.role === "ADMIN" ? "ADMIN" : "USER" };
  };

}

/** 设计文档 §5.7 —— 切换期用 opaque 令牌通过时回写 X-Horosa-Token-Mode: legacy（JWT 时不加头，与 Spring 响应一致） */
function applyTokenModeHeader(reply: FastifyReply, mode: TokenMode): void {
  if (mode === "legacy") reply.header("X-Horosa-Token-Mode", "legacy");
}
