import {
  getDefaultCustomConfig,
  loadCustomApiProfiles,
  saveCustomApiProfiles,
  setStoredAiMode,
  type CustomApiProfile,
  type CustomModelSelection,
} from "../aiModelService";
import { compatibleProviderPresets } from "../../../shared/ai/provider-setup";
import { createAiWorkspaceId } from "./aiWorkspaceStore";
import { isTauri } from "../platform/tauriBridge";
import { stripAppBasepath, withAppBasepath } from "../routes/appRoute";

const OPENROUTER_AUTH_ORIGIN = "https://openrouter.ai";
export const OPENROUTER_API_BASE = "https://openrouter.ai/api/v1";
const OPENROUTER_PKCE_STORAGE_KEY = "xuanyu.ai.openrouter.pkce.v1";
const PKCE_TTL_MS = 15 * 60 * 1000;

export interface OpenRouterPkceSession {
  verifier: string;
  createdAt: number;
  returnPath: string;
  profileId?: string;
}

export interface OpenRouterAuthCallbackData {
  code: string;
  verifier: string;
  returnPath: string;
  profileId?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

/**
 * Generates an RFC 7636 PKCE verifier (256-bit random) and S256 challenge.
 */
async function generateOpenRouterPkcePair(): Promise<{
  verifier: string;
  challenge: string;
}> {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  const verifier = bytesToBase64Url(randomBytes);
  const encoded = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const challenge = bytesToBase64Url(new Uint8Array(digest));
  return { verifier, challenge };
}

/**
 * Returns true when browser-redirect OpenRouter OAuth PKCE is available in the current runtime.
 * Requires Web Crypto (`crypto.subtle`) and a standard http(s) origin (not Tauri custom scheme).
 */
export function isOpenRouterOAuthSupported(): boolean {
  if (typeof window === "undefined") return false;
  if (isTauri()) return false;
  const proto = window.location?.protocol;
  if (proto !== "http:" && proto !== "https:") return false;
  return Boolean(globalThis.crypto?.subtle && globalThis.crypto?.getRandomValues);
}

/**
 * Builds the OpenRouter OAuth authorization URL and stores the PKCE verifier in sessionStorage.
 */
export async function prepareOpenRouterOAuthRedirect(options: {
  profileId?: string;
  origin?: string;
  pathname?: string;
  returnPath?: string;
} = {}): Promise<string> {
  const { verifier, challenge } = await generateOpenRouterPkcePair();
  const origin = options.origin ?? window.location.origin;
  const pathname = options.pathname ?? window.location.pathname;
  const localPath = stripAppBasepath(pathname);
  const returnPath =
    options.returnPath ??
    (localPath !== "/" && localPath !== "/index.html" ? localPath : "/ai");

  const session: OpenRouterPkceSession = {
    verifier,
    createdAt: Date.now(),
    returnPath,
    ...(options.profileId ? { profileId: options.profileId } : {}),
  };
  sessionStorage.setItem(OPENROUTER_PKCE_STORAGE_KEY, JSON.stringify(session));

  const callbackUrl = `${origin}${pathname}?openrouter_oauth=1`;
  const authUrl = new URL(`${OPENROUTER_AUTH_ORIGIN}/auth`);
  authUrl.searchParams.set("callback_url", callbackUrl);
  authUrl.searchParams.set("code_challenge", challenge);
  authUrl.searchParams.set("code_challenge_method", "S256");
  return authUrl.toString();
}

export async function startOpenRouterOAuth(options: { profileId?: string } = {}): Promise<void> {
  const url = await prepareOpenRouterOAuthRedirect(options);
  window.location.assign(url);
}

/**
 * Detects an OpenRouter PKCE callback in the current URL, strips the one-time `code`
 * immediately from browser history, and returns the verified PKCE handoff payload.
 */
export function consumeOpenRouterOAuthCallback(): OpenRouterAuthCallbackData | null {
  if (typeof window === "undefined") return null;
  const search = new URLSearchParams(window.location.search);
  const code = search.get("code")?.trim() || "";
  if (!code) return null;

  let stored: OpenRouterPkceSession | null = null;
  try {
    const raw = sessionStorage.getItem(OPENROUTER_PKCE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<OpenRouterPkceSession>;
      if (
        typeof parsed.verifier === "string" &&
        parsed.verifier.length >= 32 &&
        typeof parsed.createdAt === "number"
      ) {
        stored = {
          verifier: parsed.verifier,
          createdAt: parsed.createdAt,
          returnPath:
            typeof parsed.returnPath === "string" && parsed.returnPath.startsWith("/")
              ? parsed.returnPath
              : "/ai",
          profileId: typeof parsed.profileId === "string" ? parsed.profileId : undefined,
        };
      }
    }
  } catch {
    stored = null;
  }

  const isExplicitCallback = search.get("openrouter_oauth") === "1";
  if (!stored && !isExplicitCallback) return null;

  // Strip one-time OAuth params immediately so reload / sharing never leaks the code.
  try {
    sessionStorage.removeItem(OPENROUTER_PKCE_STORAGE_KEY);
    search.delete("code");
    search.delete("openrouter_oauth");
    const nextSearch = search.toString();
    const targetPath = stored?.returnPath || stripAppBasepath(window.location.pathname) || "/ai";
    const fullTarget = withAppBasepath(targetPath === "/" ? "/ai" : targetPath);
    const cleanUrl = `${fullTarget}${nextSearch ? `?${nextSearch}` : ""}`;
    window.history.replaceState(window.history.state, "", cleanUrl);
  } catch {
    /* ignore history error in restricted environments */
  }

  if (!stored) return null;
  if (Date.now() - stored.createdAt > PKCE_TTL_MS) return null;

  return {
    code,
    verifier: stored.verifier,
    returnPath: stored.returnPath,
    profileId: stored.profileId,
  };
}

/**
 * Exchanges the temporary OpenRouter PKCE code for a user-owned API key (`sk-or-v1-...`).
 */
export async function exchangeOpenRouterAuthCode(
  code: string,
  verifier: string,
  fetcher: typeof fetch = fetch,
): Promise<{ key: string }> {
  const response = await fetcher(`${OPENROUTER_API_BASE}/auth/keys`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      code,
      code_verifier: verifier,
      code_challenge_method: "S256",
    }),
  });

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = (await response.json()) as { error?: { message?: string }; message?: string };
      if (errJson?.error?.message) detail = errJson.error.message;
      else if (errJson?.message) detail = errJson.message;
    } catch {
      /* ignore non-JSON body */
    }
    throw new Error(`OpenRouter 授权换取密钥失败：${detail}`);
  }

  const data = (await response.json()) as { key?: unknown };
  if (typeof data?.key !== "string" || !data.key.trim()) {
    throw new Error("OpenRouter 授权未返回有效密钥，请重试或手动粘贴 API Key。");
  }
  return { key: data.key.trim() };
}

/**
 * Creates or updates the user's OpenRouter custom profile using the freshly authorized API key,
 * selects a curated default model, and switches active AI mode to `custom`.
 */
export function upsertOpenRouterProfileFromKey(
  apiKey: string,
  targetProfileId?: string,
): { profile: CustomApiProfile; selection: CustomModelSelection } {
  const read = loadCustomApiProfiles();
  if (!read.valid) {
    throw new Error("本机供应商配置损坏，请先修复或重置后再授权 OpenRouter。");
  }
  const preset = compatibleProviderPresets.find(item => item.baseUrl === OPENROUTER_API_BASE);
  const curatedModels = preset?.suggestedModels?.length
    ? [...preset.suggestedModels]
    : [
        "deepseek/deepseek-chat-v3-0324:free",
        "anthropic/claude-sonnet-4",
        "google/gemini-2.5-pro",
        "openai/gpt-4o-mini",
      ];

  const existing =
    (targetProfileId
      ? read.state.profiles.find(profile => profile.id === targetProfileId)
      : undefined) ??
    read.state.profiles.find(
      profile => profile.config.endpoint.replace(/\/+$/, "") === OPENROUTER_API_BASE,
    );

  let savedProfile: CustomApiProfile;
  let nextProfiles: CustomApiProfile[];

  if (existing) {
    const mergedModels = [...new Set([...existing.models, ...curatedModels])];
    const defaultModel = existing.config.model || mergedModels[0]!;
    savedProfile = {
      ...existing,
      name: existing.name || "OpenRouter",
      models: mergedModels,
      config: {
        ...existing.config,
        providerPreset: "custom",
        endpoint: OPENROUTER_API_BASE,
        apiKey,
        model: defaultModel,
      },
    };
    nextProfiles = read.state.profiles.map(item =>
      item.id === existing.id ? savedProfile : item,
    );
  } else {
    const defaultModel = curatedModels[0]!;
    savedProfile = {
      id: createAiWorkspaceId("api-profile"),
      name: "OpenRouter",
      models: curatedModels,
      config: {
        ...getDefaultCustomConfig(),
        providerPreset: "custom",
        endpoint: OPENROUTER_API_BASE,
        apiKey,
        model: defaultModel,
      },
    };
    nextProfiles = [...read.state.profiles, savedProfile];
  }

  const selection: CustomModelSelection = {
    providerId: savedProfile.id,
    modelId: savedProfile.config.model,
  };
  saveCustomApiProfiles({ ...read.state, profiles: nextProfiles, selection }, read.snapshot);
  setStoredAiMode("custom");
  return { profile: savedProfile, selection };
}
