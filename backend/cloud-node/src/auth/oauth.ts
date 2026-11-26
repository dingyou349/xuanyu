import { createHash, createPublicKey, randomBytes, verify } from "node:crypto";
import { ApiError, apiErrors } from "../errors.js";
import { readProviderJson } from "../http/providerJson.js";
import { emailField } from "./input.js";

export const oauthNames = { github: "GitHub", google: "Google", discord: "Discord", qq: "QQ", linuxdo: "LINUX DO" } as const;
export type OAuthProviderName = keyof typeof oauthNames;
export const DISCORD_ISSUER = "https://discord.com";

export const requiresOAuthRegistrationEmail = (provider: OAuthProviderName) => provider === "qq" || provider === "linuxdo";

export function isOAuthProviderName(value: unknown): value is OAuthProviderName {
  return typeof value === "string" && Object.hasOwn(oauthNames, value);
}

export const oauthLinkPasswordError = () => new ApiError(403, "OAUTH_LINK_PASSWORD_INVALID", "账号密码不正确，请重新确认");

const verifiedEmailMessage = {
  github: "请在 GitHub 设置已验证的主邮箱后重试",
  google: "请先用邮箱注册玄语，再在「我的」中绑定 Google",
  discord: "请先在 Discord 验证邮箱，再重新授权",
  qq: "请先登录玄语，再在「我的」中绑定 QQ",
  linuxdo: "请先登录玄语，再在「我的」中绑定 LINUX DO",
} satisfies Record<OAuthProviderName, string>;

export const oauthErrors = (provider: OAuthProviderName) => ({
  expired: () => new ApiError(410, "OAUTH_ATTEMPT_EXPIRED", `${oauthNames[provider]} 验证已结束，请重新发起`),
  confirmation: () => new ApiError(403, "OAUTH_CONFIRMATION_INVALID", `${oauthNames[provider]} 确认码不正确，请核对后重试`),
  cancelled: () => new ApiError(409, "OAUTH_CANCELLED", `已取消 ${oauthNames[provider]} 授权`),
  provider: () => new ApiError(502, "OAUTH_PROVIDER_FAILED", `${oauthNames[provider]} 验证暂不可用，请重试`),
  verifiedEmail: () => new ApiError(422, "OAUTH_VERIFIED_EMAIL_REQUIRED", verifiedEmailMessage[provider]),
  conflict: () => new ApiError(409, "OAUTH_ACCOUNT_CONFLICT", `此 ${oauthNames[provider]} 账号或邮箱已关联，请先登录原账号再绑定`),
  linkPassword: oauthLinkPasswordError,
});

export const newOAuthSecret = () => randomBytes(32).toString("base64url");
export const oauthChallenge = (verifier: string) => createHash("sha256").update(verifier, "ascii").digest("base64url");

export function oauthProof(value: unknown): string {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(value) || Buffer.from(value, "base64url").toString("base64url") !== value) {
    throw apiErrors.invalidInput();
  }
  return value;
}

const COMPLETION_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const COMPLETION_GROUP = `[${COMPLETION_ALPHABET}]{4}`;
const COMPLETION_FORMAT = new RegExp(`^(?:[${COMPLETION_ALPHABET}]{12}|${COMPLETION_GROUP}-${COMPLETION_GROUP}-${COMPLETION_GROUP})$`, "i");

export function newOAuthCompletionCode(): string {
  return Array.from(randomBytes(12), value => COMPLETION_ALPHABET[value & 31]).join("");
}

export function normalizeOAuthCompletionCode(value: unknown, provider: OAuthProviderName): string {
  if (typeof value !== "string" || (value.length !== 12 && value.length !== 14) || !COMPLETION_FORMAT.test(value)) {
    throw oauthErrors(provider).confirmation();
  }
  return value.toUpperCase().replaceAll("-", "");
}

export interface OAuthProviderOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
  readonly fetch?: typeof fetch;
}

interface OAuthIdentity {
  readonly subject: string;
  readonly email: string | null;
  readonly displayName: string;
  readonly avatarUrl?: string;
}

export interface OAuthProvider {
  authorizationUrl(state: string, verifier: string, mobile?: boolean): string;
  exchangeIdentity(code: string, verifier: string, needsEmail: (subject: string) => Promise<boolean>): Promise<OAuthIdentity>;
}

function object(value: unknown): Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function verifiedPrimaryEmail(value: unknown): string | null {
  if (!Array.isArray(value)) throw oauthErrors("github").provider();
  const primary = value.map(object).filter(row => row.primary === true && row.verified === true);
  return primary.length === 1 ? verifiedOAuthEmail(primary[0]?.email) : null;
}

function verifiedOAuthEmail(email: unknown): string | null {
  if (typeof email !== "string" || /[\u0000-\u001f\u007f]/u.test(email)) return null;
  try { return emailField({ email }); } catch { return null; }
}

function displayName(value: unknown): string {
  if (typeof value !== "string") return "";
  const clean = value.replace(/[\uD800-\uDFFF]/gu, "\uFFFD").replace(/[\u0000-\u001f\u007f]/gu, " ").trim();
  return [...clean].slice(0, 40).join("");
}

const avatarHosts = {
  github: /^avatars[0-9]*\.githubusercontent\.com$/,
  google: /^lh[0-9]+\.googleusercontent\.com$/,
  qq: /^(?:q|qzapp|thirdqq)\.qlogo\.cn$/,
  linuxdo: /^(?:cdn[0-9]*\.)?linux\.do$/,
} as const;

function providerAvatar(provider: keyof typeof avatarHosts, value: unknown): Pick<OAuthIdentity, "avatarUrl"> {
  if (typeof value !== "string" || value.length > 2048 || /[^\x21-\x7e]/.test(value)) return {};
  // The QQ API also returns HTTP URLs for the same TLS-enabled portrait hosts.
  const address = provider === "qq" ? value.replace(/^http:\/\//, "https://") : value;
  if (!address.startsWith("https://")) return {};
  let url: URL;
  try { url = new URL(address); }
  catch { return {}; }
  if (!avatarHosts[provider].test(url.hostname) || url.port || url.username || url.password || url.hash) return {};
  return url.href.length <= 2048 ? { avatarUrl: url.href } : {};
}

const PROVIDER_REQUEST_MS = 8_000;
const MAX_DISCORD_SNOWFLAKE = "18446744073709551615";

function isDiscordSnowflake(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{0,19}$/.test(value) &&
    (value.length < MAX_DISCORD_SNOWFLAKE.length || value <= MAX_DISCORD_SNOWFLAKE);
}

function parseProviderCallback(options: OAuthProviderOptions, provider: OAuthProviderName): void {
  const { clientId, clientSecret, redirectUri } = options;
  let redirect: URL;
  try { redirect = new URL(redirectUri); } catch { throw Error(`Invalid ${oauthNames[provider]} OAuth callback configuration`); }
  const localHttp = redirect.protocol === "http:" && ["127.0.0.1", "[::1]"].includes(redirect.hostname);
  if (!validOAuthClientId(provider, clientId) || !/^[\x21-\x7e]{1,256}$/.test(clientSecret) ||
      (redirect.protocol !== "https:" && !localHttp) || redirectUri !== redirect.origin + redirect.pathname) {
    throw Error(`Invalid ${oauthNames[provider]} OAuth configuration`);
  }
}

export function validOAuthClientId(provider: OAuthProviderName, value: string): boolean {
  if (provider === "discord") return isDiscordSnowflake(value);
  if (provider === "qq") return /^[1-9][0-9]{0,19}$/.test(value);
  return (provider === "google" ? /^[A-Za-z0-9_-]{1,128}\.apps\.googleusercontent\.com$/ : /^[A-Za-z0-9_-]{1,128}$/).test(value);
}

function providerJson(provider: OAuthProviderName, request: typeof fetch = globalThis.fetch) {
  return async (endpoint: string, init: RequestInit = {}): Promise<unknown> => {
    try {
      const response = await request(endpoint, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(PROVIDER_REQUEST_MS) });
      return await readProviderJson(response);
    } catch {
      throw oauthErrors(provider).provider();
    }
  };
}

function bearerToken(token: Record<string, unknown>, provider: "github" | "discord" | "linuxdo"): string {
  if (typeof token.access_token !== "string" || !/^[A-Za-z0-9_~.\/+\-]{1,2048}={0,2}$/.test(token.access_token) ||
      typeof token.token_type !== "string" || token.token_type.toLowerCase() !== "bearer") throw oauthErrors(provider).provider();
  return token.access_token;
}

/** Provider access tokens live only during the server-side exchange. */
export function createGitHubProvider(options: OAuthProviderOptions): OAuthProvider {
  parseProviderCallback(options, "github");
  const { clientId, clientSecret, redirectUri } = options;
  const fetchJson = providerJson("github", options.fetch);

  return Object.freeze({
    authorizationUrl(state: string, verifier: string): string {
      const url = new URL("https://github.com/login/oauth/authorize");
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, scope: "read:user user:email", state,
        code_challenge: oauthChallenge(verifier), code_challenge_method: "S256" }).toString();
      return url.href;
    },
    async exchangeIdentity(code: string, verifier: string, needsEmail: (subject: string) => Promise<boolean>): Promise<OAuthIdentity> {
      const token = object(await fetchJson("https://github.com/login/oauth/access_token", {
        method: "POST", headers: { accept: "application/json" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, code_verifier: verifier }),
      }));
      const headers = { accept: "application/vnd.github+json", authorization: `Bearer ${bearerToken(token, "github")}` };
      const profile = object(await fetchJson("https://api.github.com/user", { headers }));
      if (typeof profile.id !== "number" || !Number.isSafeInteger(profile.id) || profile.id < 1) throw oauthErrors("github").provider();
      const subject = String(profile.id);
      const email = await needsEmail(subject)
        ? verifiedPrimaryEmail(await fetchJson("https://api.github.com/user/emails", { headers })) : null;
      return { subject, email, displayName: displayName(profile.name) || displayName(profile.login) || "GitHub 用户",
        ...providerAvatar("github", profile.avatar_url) };
    },
  });
}

const GOOGLE_TOKEN = "https://oauth2.googleapis.com/token";
const GOOGLE_CERTS = "https://www.googleapis.com/oauth2/v3/certs";
const googleNonce = (verifier: string) => oauthChallenge(`google-nonce:${verifier}`);

function decodeJwtObject(segment: string): Record<string, unknown> {
  const bytes = Buffer.from(segment, "base64url");
  if (bytes.toString("base64url") !== segment) throw oauthErrors("google").provider();
  return object(JSON.parse(bytes.toString("utf8")));
}

export function createGoogleProvider(options: OAuthProviderOptions): OAuthProvider {
  parseProviderCallback(options, "google");
  const { clientId, clientSecret, redirectUri } = options;
  const fetchJson = providerJson("google", options.fetch);
  const invalid = oauthErrors("google").provider;
  return Object.freeze({
    authorizationUrl(state: string, verifier: string): string {
      const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code",
        scope: "openid email profile", state, nonce: googleNonce(verifier), prompt: "select_account",
        code_challenge: oauthChallenge(verifier), code_challenge_method: "S256" }).toString();
      return url.href;
    },
    async exchangeIdentity(code: string, verifier: string, needsEmail: (subject: string) => Promise<boolean>): Promise<OAuthIdentity> {
      const tokens = object(await fetchJson(GOOGLE_TOKEN, {
        method: "POST", headers: { accept: "application/json" },
        body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri,
          grant_type: "authorization_code", code_verifier: verifier }),
      }));
      const jwt = tokens.id_token;
      if (typeof jwt !== "string" || jwt.length > 16_384 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt)) throw invalid();
      const [header, payload, signature] = jwt.split(".") as [string, string, string];
      let claims: Record<string, unknown>;
      try {
        const alg = decodeJwtObject(header);
        if (alg.alg !== "RS256" || typeof alg.kid !== "string" || !/^[A-Za-z0-9_-]{1,128}$/.test(alg.kid)) throw invalid();
        const { keys } = object(await fetchJson(GOOGLE_CERTS, { headers: { accept: "application/json" } }));
        const jwk = Array.isArray(keys) ? keys.map(object).find(key =>
          key.kid === alg.kid && key.kty === "RSA" && key.alg === "RS256" && key.use === "sig") : undefined;
        if (typeof jwk?.n !== "string" || typeof jwk.e !== "string") throw invalid();
        const key = createPublicKey({ key: { kty: "RSA", n: jwk.n, e: jwk.e }, format: "jwk" });
        if ((key.asymmetricKeyDetails?.modulusLength ?? 0) < 2048 ||
            !verify("RSA-SHA256", Buffer.from(`${header}.${payload}`, "ascii"), key, Buffer.from(signature, "base64url"))) throw invalid();
        claims = decodeJwtObject(payload);
      } catch {
        throw invalid();
      }
      const { iss, aud, azp, nonce, iat, exp, sub } = claims;
      const now = Math.floor(Date.now() / 1_000);
      if ((iss !== "https://accounts.google.com" && iss !== "accounts.google.com") || aud !== clientId ||
          (azp !== undefined && azp !== clientId) || nonce !== googleNonce(verifier) ||
          typeof iat !== "number" || !Number.isSafeInteger(iat) || iat < 1 || iat > now + 60 ||
          typeof exp !== "number" || !Number.isSafeInteger(exp) || exp <= Math.max(iat, now) ||
          typeof sub !== "string" || !/^[\x21-\x7e]{1,255}$/.test(sub)) throw invalid();
      const email = claims.email_verified === true && await needsEmail(sub) ? verifiedOAuthEmail(claims.email) : null;
      // Google is authoritative for Gmail and Workspace, as opposed to an email
      // address that was verified on a separate provider when the account was created.
      const authoritative = email?.endsWith("@gmail.com") || (typeof claims.hd === "string" && claims.hd.length > 0);
      return { subject: sub, email: authoritative ? email : null, displayName: displayName(claims.name) || "Google 用户",
        ...providerAvatar("google", claims.picture) };
    },
  });
}

export function createDiscordProvider(options: OAuthProviderOptions): OAuthProvider {
  parseProviderCallback(options, "discord");
  const { clientId, clientSecret, redirectUri } = options;
  const fetchJson = providerJson("discord", options.fetch);
  const apiHeaders = { accept: "application/json", "user-agent": "DiscordBot (https://xuanyu.app, 0.1.0)" };
  return Object.freeze({
    authorizationUrl(state: string, verifier: string): string {
      const url = new URL(`${DISCORD_ISSUER}/oauth2/authorize`);
      url.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirectUri, response_type: "code",
        scope: "identify email", state, code_challenge: oauthChallenge(verifier), code_challenge_method: "S256" }).toString();
      return url.href;
    },
    async exchangeIdentity(code: string, verifier: string, needsEmail: (subject: string) => Promise<boolean>): Promise<OAuthIdentity> {
      const token = object(await fetchJson(`${DISCORD_ISSUER}/api/oauth2/token`, {
        method: "POST", headers: { ...apiHeaders, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, grant_type: "authorization_code",
          code, redirect_uri: redirectUri, code_verifier: verifier }),
      }));
      const headers = { ...apiHeaders, authorization: `Bearer ${bearerToken(token, "discord")}` };
      const profile = object(await fetchJson(`${DISCORD_ISSUER}/api/v10/users/@me`, { headers }));
      const { id: subject, avatar } = profile;
      if (!isDiscordSnowflake(subject)) throw oauthErrors("discord").provider();
      const email = profile.verified === true && await needsEmail(subject) ? verifiedOAuthEmail(profile.email) : null;
      const avatarUrl = typeof avatar === "string" && /^(?:a_)?[a-f0-9]{32}$/.test(avatar)
        ? `https://cdn.discordapp.com/avatars/${subject}/${avatar}.png` : undefined;
      return { subject, email, displayName: displayName(profile.global_name) || displayName(profile.username) || "Discord 用户",
        ...(avatarUrl ? { avatarUrl } : {}) };
    },
  });
}

const QQ_ORIGIN = "https://graph.qq.com";

export function createQqProvider(options: OAuthProviderOptions): OAuthProvider {
  parseProviderCallback(options, "qq");
  const { clientId, clientSecret, redirectUri } = options;
  const fetchJson = providerJson("qq", options.fetch);
  const invalid = oauthErrors("qq").provider;
  const endpoint = (path: string, params: Record<string, string>) => QQ_ORIGIN + path + "?" + new URLSearchParams(params);

  return Object.freeze({
    authorizationUrl(state: string, _verifier: string, mobile = false): string {
      return endpoint("/oauth2.0/authorize", {
        response_type: "code", client_id: clientId, redirect_uri: redirectUri, state, scope: "get_user_info",
        ...(mobile ? { display: "mobile" } : {}),
      });
    },
    async exchangeIdentity(code: string): Promise<OAuthIdentity> {
      const token = object(await fetchJson(endpoint("/oauth2.0/token", {
        grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret, code, redirect_uri: redirectUri, fmt: "json",
      })));
      const accessToken = token.access_token;
      if (token.error !== undefined || typeof accessToken !== "string" || !/^[A-Za-z0-9_-]{1,2048}$/.test(accessToken)) throw invalid();

      const identity = object(await fetchJson(endpoint("/oauth2.0/me", { access_token: accessToken, fmt: "json" })));
      const { client_id: assignedClient, openid } = identity;
      const assignedId = typeof assignedClient === "number" && Number.isSafeInteger(assignedClient) ? String(assignedClient) : assignedClient;
      if (identity.error !== undefined || assignedId !== clientId || typeof openid !== "string" || !/^[A-Fa-f0-9]{32}$/.test(openid)) throw invalid();

      const profile = object(await fetchJson(endpoint("/user/get_user_info", {
        access_token: accessToken, oauth_consumer_key: clientId, openid,
      })));
      if (profile.ret !== 0) throw invalid();
      const portrait = providerAvatar("qq", profile.figureurl_qq_2).avatarUrl ?? providerAvatar("qq", profile.figureurl_qq_1).avatarUrl;
      return { subject: openid.toUpperCase(), email: null, displayName: displayName(profile.nickname) || "QQ 用户",
        ...(portrait ? { avatarUrl: portrait } : {}) };
    },
  });
}

const LINUXDO_CONNECT = "https://connect.linux.do";

function linuxDoAvatar(template: unknown): string | undefined {
  if (typeof template !== "string" || template.length > 2048) return;
  const address = template.replace(/\{size\}|%7bsize%7d/gi, "128");
  const absolute = address.startsWith("//") ? "https:" + address
    : address.startsWith("/") ? "https://linux.do" + address : address;
  return providerAvatar("linuxdo", absolute).avatarUrl;
}

export function createLinuxDoProvider(options: OAuthProviderOptions): OAuthProvider {
  const provider = "linuxdo";
  parseProviderCallback(options, provider);
  const { clientId, clientSecret, redirectUri } = options;
  const fetchJson = providerJson(provider, options.fetch);
  const headers = { accept: "application/json" };
  return Object.freeze({
    authorizationUrl(state: string, verifier: string): string {
      const params = new URLSearchParams({ response_type: "code", client_id: clientId, redirect_uri: redirectUri,
        state, scope: "user", code_challenge: oauthChallenge(verifier), code_challenge_method: "S256" });
      return `${LINUXDO_CONNECT}/oauth2/authorize?${params}`;
    },
    async exchangeIdentity(code: string, verifier: string): Promise<OAuthIdentity> {
      const token = object(await fetchJson(`${LINUXDO_CONNECT}/oauth2/token`, {
        method: "POST", headers: { ...headers, "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ grant_type: "authorization_code", client_id: clientId, client_secret: clientSecret,
          code, redirect_uri: redirectUri, code_verifier: verifier }),
      }));
      const profile = object(await fetchJson(`${LINUXDO_CONNECT}/api/user`, {
        headers: { ...headers, authorization: `Bearer ${bearerToken(token, provider)}` },
      }));
      const id = profile.id;
      const subject = typeof id === "number" && Number.isSafeInteger(id) ? String(id) : id;
      if (profile.active !== true || typeof subject !== "string" || !/^[1-9][0-9]{0,15}$/.test(subject)) throw oauthErrors(provider).provider();
      const avatarUrl = linuxDoAvatar(profile.avatar_template) ?? linuxDoAvatar(profile.avatar_url);
      return { subject, email: null, displayName: displayName(profile.name) || displayName(profile.username) || "LINUX DO 用户",
        ...(avatarUrl ? { avatarUrl } : {}) };
    },
  });
}
