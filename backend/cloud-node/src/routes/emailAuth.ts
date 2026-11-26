import { ApiError } from "../errors.js";
import { rawJsonRoute, readJsonBody } from "../http/jsonBody.js";
import type { AccountMerge } from "../auth/accountMerge.js";
import type { EmailAuthentication } from "../auth/email.js";
import type { RawBodyRouteHandler, RouteHandler } from "./contract.js";

const STATUS = "GET /api/v1/auth/email/status";
const CODE = "POST /api/v1/auth/email/code";
const COMPLETE = "POST /api/v1/auth/email/complete";
const MERGE_PREVIEW = "POST /api/v1/auth/account/merge/preview";
const MERGE_CONFIRM = "POST /api/v1/auth/account/merge/confirm";
export const EMAIL_AUTH_ROUTE_KEYS = new Set([STATUS, CODE, COMPLETE, MERGE_PREVIEW, MERGE_CONFIRM]);
export const isEmailAuthRoute = (method: string, path: string) => EMAIL_AUTH_ROUTE_KEYS.has(`${method} ${path}`);

export function createEmailAuthHandlers(emailAuth?: EmailAuthentication, accountMerge?: AccountMerge): Record<string, RouteHandler | RawBodyRouteHandler> {
  const disabled = { enabled: false, registrationRequiresCode: false };
  const requireEmailAuth = () => {
    if (!emailAuth) throw new ApiError(503, "EMAIL_AUTH_DISABLED", "邮箱验证码暂未启用。");
    return emailAuth;
  };
  const requireAccountMerge = () => {
    if (!accountMerge) throw new ApiError(503, "ACCOUNT_MERGE_UNAVAILABLE", "账号合并暂不可用，请稍后重试。");
    return accountMerge;
  };
  return {
    [STATUS]: async (request, reply) => {
      const authorization = request.headers.authorization;
      const status = emailAuth ? await emailAuth.status(authorization) : disabled;
      const available = authorization && accountMerge && await accountMerge.available(authorization);
      reply.send(available ? { ...status, accountMergeAvailable: true } : status);
    },
    [CODE]: rawJsonRoute(async (request, reply) => {
      reply.send(await requireEmailAuth().send(readJsonBody(request), request.headers.authorization, request.ip));
    }, 4096),
    [COMPLETE]: rawJsonRoute(async (request, reply) => {
      reply.send(await requireEmailAuth().complete(readJsonBody(request), request.headers.authorization, request.ip));
    }, 4096),
    [MERGE_PREVIEW]: rawJsonRoute(async (request, reply) => {
      reply.send(await requireAccountMerge().preview(readJsonBody(request), request.headers.authorization));
    }, 12288),
    [MERGE_CONFIRM]: rawJsonRoute(async (request, reply) => {
      reply.send(await requireAccountMerge().confirm(readJsonBody(request), request.headers.authorization));
    }, 12288),
  };
}
