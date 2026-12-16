import { isObject } from "../archive/types";
import { isOAuthProviderName, type OAuthProviderName } from "./oauthProviders";

export type AccountAvatarData = {
  source: "default" | "custom" | OAuthProviderName;
  url: string | null;
  provider: OAuthProviderName | null;
};
export type AccountAvatarUpdate = { source: "custom"; image: string } | { source: "provider" } | { source: "default" };

const providerAvatarHosts: Record<OAuthProviderName, RegExp> = {
  github: /^avatars\d*\.githubusercontent\.com$/,
  google: /^lh\d+\.googleusercontent\.com$/,
  discord: /^cdn\.discordapp\.com$/,
  qq: /^(?:q|qzapp|thirdqq)\.qlogo\.cn$/,
  linuxdo: /^(?:cdn[0-9]*\.)?linux\.do$/,
};

function validAvatarUrl(source: AccountAvatarData["source"], url: unknown): url is string | null {
  if (url === null) return true;
  if (typeof url !== "string" || source === "default") return false;
  if (source === "custom") return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(url);
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !parsed.port &&
      providerAvatarHosts[source].test(parsed.hostname)
    );
  } catch {
    return false;
  }
}

export function parseAccountAvatar(result: unknown): AccountAvatarData {
  if (!isObject(result)) throw new Error("账号服务返回了无效的头像。");
  const { source, provider, url } = result;
  if (
    (source !== "default" && source !== "custom" && !isOAuthProviderName(source)) ||
    (provider !== null && !isOAuthProviderName(provider)) ||
    !validAvatarUrl(source, url)
  ) {
    throw new Error("账号服务返回了无效的头像。");
  }
  return { source, url, provider };
}
