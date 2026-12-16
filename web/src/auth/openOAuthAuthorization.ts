import { isTauri } from "../platform/tauriBridge";
import type { DesktopOAuthReturn } from "../api";
import { oauthProviders, type OAuthProviderName } from "./oauthProviders";

const invalidQuery = /[^-A-Za-z0-9._~!$&'()*+,;=:@\/?%]|%(?![A-Fa-f0-9]{2})/;
const maxUrlLength = 4096;

function authorizationShell() {
  if (isTauri()) return "tauri";
  const shell = window as Window & { XuanyuNative?: unknown; XuanyuBridge?: unknown };
  return shell.XuanyuNative || shell.XuanyuBridge ? "native" : null;
}

export async function reserveDesktopOAuthReturn(token: string): Promise<DesktopOAuthReturn | undefined> {
  if (!isTauri()) return;
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const port = await invoke<number>("reserve_oauth_return", { token });
    if (Number.isInteger(port) && port >= 1024 && port <= 65535) return { port, token };
  } catch { /* Older desktop builds can still complete with the confirmation code. */ }
}

export async function takeDesktopOAuthReturn(token: string): Promise<[attemptId: string, returnTicket: string] | null> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<[string, string] | null>("take_oauth_return", { token });
}

export async function cancelDesktopOAuthReturn(token: string): Promise<void> {
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("cancel_oauth_return", { token });
  } catch { /* The short-lived loopback listener also expires independently. */ }
}

/** Pin the raw host and path before any URL parser can normalize them. */
export function isOAuthAuthorizationUrl(provider: OAuthProviderName, value: unknown): value is string {
  if (typeof value !== "string" || value.length > maxUrlLength) return false;
  const separator = value.indexOf("?");
  const base = separator < 0 ? value : value.slice(0, separator);
  const { host, path } = oauthProviders[provider];
  if (base !== `https://${host}${path}` && base !== `https://${host}:443${path}`) return false;
  return separator < 0 || !invalidQuery.test(value.slice(separator + 1));
}

/** Reserve the tab during the click, before the account service creates the attempt. */
export function reserveOAuthAuthorizationTab(provider: OAuthProviderName): Window | null {
  if (typeof window === "undefined" || authorizationShell()) return null;
  let tab: Window | null = null;
  try {
    // Passing noopener to window.open hides the tab handle needed after the request.
    tab = window.open("about:blank", "_blank");
    if (!tab) return null;
    tab.opener = null;
    const page = tab.document;
    const referrer = page.createElement("meta");
    referrer.name = "referrer";
    referrer.content = "no-referrer";
    page.head.append(referrer);
    page.documentElement.lang = "zh-CN";
    page.title = `玄语 · ${oauthProviders[provider].name} 授权`;
    page.body.textContent = `正在准备 ${oauthProviders[provider].name} 授权…`;
    return tab;
  } catch {
    closeOAuthAuthorizationTab(tab);
    return null;
  }
}

/** Close only the unused preparation tab. The authorization page belongs to the user. */
export function closeOAuthAuthorizationTab(tab: Window | null | undefined) {
  try {
    if (tab && !tab.closed && tab.location.href === "about:blank") tab.close();
  } catch { /* The user may have navigated away. */ }
}

export async function openOAuthAuthorization(provider: OAuthProviderName, url: string, tab?: Window): Promise<boolean> {
  if (typeof window === "undefined" || !isOAuthAuthorizationUrl(provider, url)) return false;
  const entry = oauthProviders[provider];
  try {
    const shell = authorizationShell();
    if (shell) {
      if (shell === "tauri") {
        const { invoke } = await import("@tauri-apps/api/core");
        await invoke<void>(entry.tauri, { url });
      } else {
        const { bridgeCall } = await import("../bridge");
        await bridgeCall(entry.native, { url }, { timeoutMs: 10000 });
      }
      return true;
    }
    if (tab) {
      if (tab.closed || tab.location.href !== "about:blank") return false;
      tab.location.replace(url);
      return true;
    }
    if (!document.body || window.navigator.userActivation?.isActive === false) return false;
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    link.hidden = true;
    document.body.append(link);
    try {
      link.click();
    } finally {
      link.remove();
    }
    return true;
  } catch {
    return false;
  }
}

/** Seamless same-tab fallback when the browser blocks opening an OAuth popup. */
export function navigateSameTabOAuthAuthorization(provider: OAuthProviderName, url: string): boolean {
  if (typeof window === "undefined" || !isOAuthAuthorizationUrl(provider, url)) return false;
  try {
    window.location.assign(url);
    return true;
  } catch {
    return false;
  }
}
