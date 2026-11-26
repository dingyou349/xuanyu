import { createHash } from "node:crypto";
import { ApiError } from "../errors.js";
import { oauthNames, requiresOAuthRegistrationEmail, type OAuthProviderName } from "../auth/oauth.js";
import { oauthBrowserCookieName, type createProviderOAuth } from "../auth/oauthService.js";
import { rawJsonRoute, readJsonBody } from "../http/jsonBody.js";
import type { RawBodyRouteHandler, RouteHandler } from "./contract.js";

const ROOT = "/api/v1/auth/oauth";
const PROVIDERS = `${ROOT}/providers`;
export const OAUTH_CALLBACK_CSP = "default-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const closeAuthorizationScript = "window.close();";
const closeAuthorizationHash = createHash("sha256").update(closeAuthorizationScript).digest("base64");
const providerNames = Object.keys(oauthNames) as OAuthProviderName[];
type OAuthAction = "start" | "callback" | "finish";
export const oauthPath = (provider: OAuthProviderName, action: OAuthAction) => `${ROOT}/${provider}/${action}`;
export const oauthProviderForPath = (path: string, action: OAuthAction) => providerNames.find(provider => path === oauthPath(provider, action));
export function isBrowserOAuthRequest(path: string, origin: string | undefined, webOrigin: string | undefined): boolean {
  return Boolean(webOrigin && origin === webOrigin && (oauthProviderForPath(path, "start") || oauthProviderForPath(path, "finish")));
}
export const OAUTH_ROUTE_KEYS = new Set([
  `GET ${PROVIDERS}`,
  ...providerNames.flatMap(provider => [
    `POST ${oauthPath(provider, "start")}`, `GET ${oauthPath(provider, "callback")}`, `POST ${oauthPath(provider, "finish")}`,
  ]),
]);
export const isOAuthRoute = (method: string, path: string) => OAUTH_ROUTE_KEYS.has(`${method} ${path}`);

export type OAuthRuntime = ReturnType<typeof createProviderOAuth>;
type Runtimes = Partial<Record<OAuthProviderName, OAuthRuntime | undefined>>;

function browserCookie(provider: OAuthProviderName, attemptId: string, binding: string, maxAge: number): string {
  return `${oauthBrowserCookieName(provider, attemptId)}=${binding}; Max-Age=${maxAge}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}

export function createOAuthHandlers(runtimes: Runtimes, oauthBrowserOrigin?: string): Record<string, RouteHandler | RawBodyRouteHandler> {
  const providers: RouteHandler = async (request, reply) => {
    const authorization = request.headers.authorization;
    const states = await Promise.all(providerNames.map(provider => runtimes[provider]?.providers(authorization)));
    const providers = states.flatMap(state => state?.providers ?? []);
    const linked = Object.fromEntries(providerNames.flatMap((provider, index) => {
      const state = states[index];
      const key = `${provider}Linked` as const;
      return state ? [[key, state[key] === true]] : [];
    }));
    reply.send({
      githubLinked: false,
      ...linked,
      providers,
      ...(providers.length ? { desktopOAuthReturn: true } : {}),
      ...(oauthBrowserOrigin ? { oauthBrowserOrigin } : {}),
      ...(providers.includes("google") && oauthBrowserOrigin ? { googleBrowserOrigin: oauthBrowserOrigin } : {}),
    });
  };
  const handlers: Record<string, RouteHandler | RawBodyRouteHandler> = { [`GET ${PROVIDERS}`]: providers };
  for (const provider of providerNames) {
    const label = oauthNames[provider];
    const oauth = runtimes[provider];
    const requireOAuth = () => {
      if (!oauth) throw new ApiError(503, "OAUTH_NOT_CONFIGURED", `${label} 登录暂未启用`);
      return oauth;
    };
    const start: RouteHandler = async (request, reply) => {
      const runtime = requireOAuth();
      const browser = request.headers.origin === oauthBrowserOrigin && Boolean(oauthBrowserOrigin);
      const { browserBinding, ...result } = await runtime.start(readJsonBody(request), request.headers.authorization, request.ip, browser);
      if (browser && browserBinding) reply.header("Set-Cookie", browserCookie(provider, result.attemptId, browserBinding, result.expiresIn));
      reply.send(result);
    };
    const finish: RouteHandler = async (request, reply) => {
      const runtime = requireOAuth();
      const body = readJsonBody(request);
      const cookie = oauthBrowserOrigin && request.headers.origin === oauthBrowserOrigin
        ? request.headers.cookie : undefined;
      const result = await runtime.finish(body, request.headers.authorization, request.ip, cookie);
      if (cookie && result.status === "signed-in") {
        // The runtime validated this attempt ID before issuing a session.
        reply.header("Set-Cookie", browserCookie(provider, (body as { attemptId: string }).attemptId, "", 0));
      }
      reply.send(result);
    };
    const callback: RouteHandler = async (request, reply) => {
      const runtime = requireOAuth();
      let content = `<p>${label} 授权未完成，请返回玄语查看提示。</p>`;
      try {
        const cookie = oauthBrowserOrigin ? request.headers.cookie : undefined;
        const result = await runtime.callback(request.query, cookie);
        if (result.status === "cancelled") content = `<p>已取消 ${label} 授权，请返回玄语。</p>`;
        else if (result.status === "browser-complete") {
          reply.header("Content-Security-Policy", `${OAUTH_CALLBACK_CSP}; script-src 'sha256-${closeAuthorizationHash}'`);
          const message = requiresOAuthRegistrationEmail(provider)
            ? "授权完成，请返回原玄语窗口。" : "授权完成，原玄语窗口会自动登录。若此页没有关闭，请返回玄语。";
          content = `<p>${message}</p><script>${closeAuthorizationScript}</script>`;
        } else if (result.status === "complete" && /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{12}$/.test(result.completionCode)) {
          if (result.desktopReturn) {
            const { port, token, attemptId } = result.desktopReturn;
            return reply.redirect(`http://127.0.0.1:${port}/oauth/return/${token}/${attemptId}/${result.completionCode}`, 303);
          }
          const code = result.completionCode.match(/.{4}/g)?.join("-");
          content = `<p>返回玄语，在你发起登录或绑定的窗口输入以下确认码。</p><p><strong dir="ltr">${code}</strong></p><p>请将此码留在自己的玄语窗口。</p>`;
        }
      } catch {
        // A static message keeps private provider errors out of the page and logs.
      }
      reply.type("text/html; charset=utf-8").send(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>玄语 · ${label} 授权</title></head><body><main><h1>玄语 · ${label} 授权</h1>${content}</main></body></html>`);
    };
    handlers[`POST ${oauthPath(provider, "start")}`] = rawJsonRoute(start, 4096);
    handlers[`GET ${oauthPath(provider, "callback")}`] = callback;
    handlers[`POST ${oauthPath(provider, "finish")}`] = rawJsonRoute(finish, 4096);
  }
  return handlers;
}
