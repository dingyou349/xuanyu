import type { FastifyRequest } from "fastify";
import { accountAvatarStorageUnavailable, type AccountAvatar, type AccountAvatarRuntime } from "../auth/accountAvatar.js";
import type { PrincipalResolver } from "../auth/principal.js";
import { apiErrors } from "../errors.js";
import { rawBodyText, rawJsonRoute } from "../http/jsonBody.js";
import type { RawBodyRouteHandler, RouteHandler } from "./contract.js";

const GET_AVATAR = "GET /api/v1/me/avatar";
const PATCH_AVATAR = "PATCH /api/v1/me/avatar";
const RAW_BODY_LIMIT = 68 * 1024;
export const ACCOUNT_AVATAR_ROUTE_KEYS = new Set([GET_AVATAR, PATCH_AVATAR]);
export const isAccountAvatarRoute = (method: string, path: string) => ACCOUNT_AVATAR_ROUTE_KEYS.has(`${method} ${path}`);

function avatarForClient(request: FastifyRequest, avatar: AccountAvatar): AccountAvatar {
  const { provider } = avatar;
  const query = request.query as Record<string, unknown>;
  if ((provider !== "discord" && provider !== "qq" && provider !== "linuxdo") || query[provider + "Avatar"] === "1") return avatar;
  if (avatar.source === "custom") return { ...avatar, provider: null };
  return { source: "default", url: null, provider: null };
}

export function createAccountAvatarHandlers(resolvePrincipal: PrincipalResolver, runtime?: AccountAvatarRuntime): Record<string, RouteHandler | RawBodyRouteHandler> {
  async function requireAvatarRuntime(request: FastifyRequest): Promise<AccountAvatarRuntime> {
    if (runtime) return runtime;
    await resolvePrincipal(request);
    throw accountAvatarStorageUnavailable();
  }

  return {
    [GET_AVATAR]: async (request, reply) => {
      const avatars = await requireAvatarRuntime(request);
      reply.send(avatarForClient(request, await avatars.get(request)));
    },
    [PATCH_AVATAR]: rawJsonRoute(async (request, reply) => {
      const avatars = await requireAvatarRuntime(request);
      const contentType = request.headers["content-type"];
      if (contentType && contentType.split(";")[0]?.trim().toLowerCase() !== "application/json") throw apiErrors.unsupportedMediaType();
      let body: unknown;
      try { body = JSON.parse(rawBodyText(request)); }
      catch { throw apiErrors.invalidInput(); }
      reply.send(avatarForClient(request, await avatars.update(request, body)));
    }, RAW_BODY_LIMIT),
  };
}
