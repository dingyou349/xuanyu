/**
 * 鉴权域路由入口（B8-3a）：统一从 ../auth/runtime.ts 暴露，便于 app.ts 装配时按域取 handlers。
 *
 * 这里刻意只是再导出，不写业务逻辑：路由注册仍由 src/routes/contract.ts 按契约表统一完成，
 * 避免出现"手抄一份路由表"的第二真值。
 */
export {
  AUTH_HANDLER_KEYS,
  createAuthRuntime,
  type AuthRuntime,
  type AuthRuntimeOptions,
} from "../auth/runtime.js";
export { resolveAuthConfig, type AuthConfig, type JwtConfig } from "../auth/config.js";
export type { AuthService, AuthSessionContext, AuthUser, IssuedTokens, TokenMode } from "../auth/service.js";
export type { Principal, PrincipalResolver, PrincipalRole } from "../auth/principal.js";