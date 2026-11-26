import { oauthPath } from "../routes/oauth.js";
import { validOAuthClientId, type OAuthProviderName } from "./oauth.js";

interface OAuthConfig {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
}

export function loadGitHubOAuthConfig(env = process.env, nodeEnv = env.NODE_ENV ?? "production"): OAuthConfig | null {
  return loadConfig("github", env, nodeEnv);
}

export function loadDiscordOAuthConfig(env = process.env, nodeEnv = env.NODE_ENV ?? "production"): OAuthConfig | null {
  return loadConfig("discord", env, nodeEnv);
}

export function loadQqOAuthConfig(env = process.env, nodeEnv = env.NODE_ENV ?? "production"): OAuthConfig | null {
  return loadConfig("qq", env, nodeEnv);
}

export function loadLinuxDoOAuthConfig(env = process.env, nodeEnv = env.NODE_ENV ?? "production"): OAuthConfig | null {
  return loadConfig("linuxdo", env, nodeEnv);
}

export function loadGoogleOAuthConfig(env = process.env, nodeEnv = env.NODE_ENV ?? "production"): (OAuthConfig & { webOrigin?: string }) | null {
  const config = loadConfig("google", env, nodeEnv);
  if (!config) return null;
  const webOrigin = configuredBrowserOrigin(env, "HOROSA_GOOGLE_OAUTH_WEB_ORIGIN");
  return webOrigin ? { ...config, webOrigin } : config;
}

export function loadOAuthBrowserOrigin(env = process.env): string | undefined {
  const name = env.HOROSA_OAUTH_WEB_ORIGIN === undefined ? "HOROSA_GOOGLE_OAUTH_WEB_ORIGIN" : "HOROSA_OAUTH_WEB_ORIGIN";
  return configuredBrowserOrigin(env, name);
}

function configuredBrowserOrigin(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const webOrigin = env[name];
  if (!webOrigin) return undefined;
  let url: URL;
  try { url = new URL(webOrigin); }
  catch { throw new Error("Invalid " + name); }
  if (url.protocol !== "https:" || webOrigin !== url.origin) throw new Error("Invalid " + name);
  return webOrigin;
}

function loadConfig(provider: OAuthProviderName, env: NodeJS.ProcessEnv, nodeEnv: string): OAuthConfig | null {
  const prefix = `HOROSA_${provider.toUpperCase()}_OAUTH_`;
  const enabled = env[prefix + "ENABLED"];
  if (!enabled || enabled === "0") return null;
  if (enabled !== "1") throw new Error(`Invalid ${prefix}ENABLED`);
  const clientId = env[prefix + "CLIENT_ID"];
  const clientSecret = env[prefix + "CLIENT_SECRET"];
  const redirectUri = env[prefix + "CALLBACK_URL"];
  if (!clientId || !validOAuthClientId(provider, clientId)) throw new Error(`Invalid ${prefix}CLIENT_ID`);
  if (!clientSecret || !/^[\x21-\x7e]{1,256}$/.test(clientSecret)) throw new Error(`Invalid ${prefix}CLIENT_SECRET`);
  let callback: URL;
  try { callback = new URL(redirectUri ?? ""); }
  catch { throw new Error(`Invalid ${prefix}CALLBACK_URL`); }
  const localHttp = nodeEnv !== "production" && callback.protocol === "http:" &&
    ["127.0.0.1", "[::1]"].includes(callback.hostname);
  if ((callback.protocol !== "https:" && !localHttp) || redirectUri !== callback.origin + oauthPath(provider, "callback")) {
    throw new Error(`Invalid ${prefix}CALLBACK_URL`);
  }
  return { clientId, clientSecret, redirectUri };
}
