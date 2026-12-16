import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  closeOAuthAuthorizationTab, isOAuthAuthorizationUrl, openOAuthAuthorization, reserveOAuthAuthorizationTab,
} from "../src/auth/openOAuthAuthorization";
import { isOAuthProviderName } from "../src/auth/oauthProviders";
import { bridgeCall, trustedPaymentUrl } from "../src/bridge";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const endpoint = "https://github.com/login/oauth/authorize";
const authorization = endpoint + "?client_id=fixture&state=synthetic-a_b&redirect_uri=https%3A%2F%2Fxuanyu.example";

it("Google authorization uses its own external-browser command and allowlist", async () => {
  const url = "https://accounts.google.com/o/oauth2/v2/auth?client_id=fixture&state=synthetic";
  expect(isOAuthAuthorizationUrl("google", url)).toBe(true);
  expect(isOAuthAuthorizationUrl("github", url)).toBe(false);
  expect(isOAuthAuthorizationUrl("google", authorization)).toBe(false);
  expect(isOAuthAuthorizationUrl("google", url.replace("accounts.google.com", "accounts.google.com.example.test"))).toBe(false);
  const postMessage = vi.fn((raw: string) => {
    const request = JSON.parse(raw);
    expect(request).toMatchObject({ type: "openGoogleAuthorization", payload: { url } });
    window.dispatchEvent(new CustomEvent("xuanyu:native-response", { detail: { id: request.id, ok: true } }));
  });
  try {
    vi.stubGlobal("XuanyuNative", { postMessage });
    await expect(bridgeCall("openGoogleAuthorization", { url: authorization })).rejects.toThrow();
    await expect(openOAuthAuthorization("google", url)).resolves.toBe(true);
    expect(postMessage).toHaveBeenCalledOnce();
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    invoke.mockResolvedValueOnce(undefined);
    await expect(openOAuthAuthorization("google", url)).resolves.toBe(true);
    expect(invoke).toHaveBeenLastCalledWith("open_google_authorization", { url });
  } finally {
    vi.unstubAllGlobals();
    invoke.mockReset();
  }
});

it("opens the pinned Discord authorization endpoint in the Web, WebView and Tauri", async () => {
  const url = "https://discord.com/oauth2/authorize?client_id=123&state=fixture";
  const replace = vi.fn();
  const tab = { closed: false, location: { href: "about:blank", replace } } as unknown as Window;
  expect(isOAuthAuthorizationUrl("discord", url)).toBe(true);
  expect(isOAuthAuthorizationUrl("discord", url.replace("discord.com", "discord.com:443"))).toBe(true);
  expect(isOAuthAuthorizationUrl("discord", url.replace("discord.com", "discord.com.example.test"))).toBe(false);
  expect(isOAuthAuthorizationUrl("discord", url.replace("/authorize", "/token"))).toBe(false);
  expect(isOAuthAuthorizationUrl("discord", url + "#fragment")).toBe(false);
  expect(isOAuthAuthorizationUrl("discord", url + "&encoded=%zz")).toBe(false);
  expect(isOAuthAuthorizationUrl("discord", authorization)).toBe(false);
  expect(trustedPaymentUrl(url)).toBe(false);
  await expect(openOAuthAuthorization("discord", url, tab)).resolves.toBe(true);
  expect(replace).toHaveBeenCalledExactlyOnceWith(url);

  try {
    const postMessage = vi.fn((raw: string) => {
      const request = JSON.parse(raw);
      expect(request).toMatchObject({ type: "openDiscordAuthorization", payload: { url } });
      window.dispatchEvent(new CustomEvent("xuanyu:native-response", { detail: { id: request.id, ok: true } }));
    });
    vi.stubGlobal("XuanyuNative", { postMessage });
    expect(reserveOAuthAuthorizationTab("discord")).toBeNull();
    await expect(bridgeCall("openDiscordAuthorization", { url: authorization })).rejects.toThrow("授权链接不受信任");
    expect(postMessage).not.toHaveBeenCalled();
    await expect(openOAuthAuthorization("discord", url, tab)).resolves.toBe(true);
    expect(postMessage).toHaveBeenCalledOnce();

    vi.stubGlobal("__TAURI_INTERNALS__", {});
    await expect(openOAuthAuthorization("discord", authorization, tab)).resolves.toBe(false);
    expect(invoke).not.toHaveBeenCalled();
    invoke.mockResolvedValueOnce(undefined);
    await expect(openOAuthAuthorization("discord", url, tab)).resolves.toBe(true);
    expect(invoke).toHaveBeenCalledExactlyOnceWith("open_discord_authorization", { url });
    expect(replace).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    invoke.mockReset();
  }
});

it("recognizes only own OAuth provider names when Object.hasOwn is unavailable", () => {
  const descriptor = Object.getOwnPropertyDescriptor(Object, "hasOwn");
  let results: boolean[];
  try {
    Reflect.deleteProperty(Object, "hasOwn");
    results = ["github", "google", "discord", "constructor", "__proto__", null].map(isOAuthProviderName);
  } finally {
    if (descriptor) Object.defineProperty(Object, "hasOwn", descriptor);
  }
  expect(results).toEqual([true, true, true, false, false, false]);
});

describe("GitHub authorization launch", () => {
  const activation = { isActive: true, hasBeenActive: true };
  const previousActivation = Object.getOwnPropertyDescriptor(window.navigator, "userActivation");

  beforeEach(() => {
    activation.isActive = true;
    Object.defineProperty(window.navigator, "userActivation", { configurable: true, value: activation });
    invoke.mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    if (previousActivation) Object.defineProperty(window.navigator, "userActivation", previousActivation);
    else Reflect.deleteProperty(window.navigator, "userActivation");
  });

  it("only recognizes the canonical HTTPS authorization endpoint and valid query text", () => {
    expect(isOAuthAuthorizationUrl("github", authorization)).toBe(true);
    expect(isOAuthAuthorizationUrl("github", authorization.replace("github.com", "github.com:443"))).toBe(true);
    const longest = endpoint + "?" + "q".repeat(4095 - endpoint.length);
    expect(isOAuthAuthorizationUrl("github", longest)).toBe(true);
    for (const rejected of [null, 27, new URL(authorization), "", longest + "q", " " + authorization,
      authorization + "\n", authorization + "#", authorization + "&key=%x1",
      "http://github.com/login/oauth/authorize", "https://github.com/login/oauth/authorize/",
      "https://github.com/login/oauth/token", "https://github.com:00443/login/oauth/authorize",
      "https://github.com:444/login/oauth/authorize", "https://github.com./login/oauth/authorize",
      "https://github.com.example.test/login/oauth/authorize", "https://someone@github.com/login/oauth/authorize",
      "https://github.com/a/../login/oauth/authorize", "https://github.com/login/oauth/%61uthorize"]) {
      expect(isOAuthAuthorizationUrl("github", rejected), String(rejected)).toBe(false);
    }
    expect(trustedPaymentUrl(authorization)).toBe(false);
  });

  it("opens a new tab synchronously from the browser click without an opener or referrer", async () => {
    const original = window.location.href;
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.href).toBe(authorization);
      expect(this.target).toBe("_blank");
      expect(this.relList.contains("noopener")).toBe(true);
      expect(this.relList.contains("noreferrer")).toBe(true);
      expect(this.isConnected).toBe(true);
    });
    const opened = openOAuthAuthorization("github", authorization);
    expect(click).toHaveBeenCalledOnce();
    await expect(opened).resolves.toBe(true);
    expect(window.location.href).toBe(original);
    expect(document.querySelector("a[href*='github.com']")).toBeNull();
  });

  it("keeps the browser page open when user activation or the URL is invalid", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    await expect(openOAuthAuthorization("github", authorization + "#sender")).resolves.toBe(false);
    activation.isActive = false;
    await expect(openOAuthAuthorization("github", authorization)).resolves.toBe(false);
    expect(click).not.toHaveBeenCalled();
  });

  it("uses the tab reserved on click after activation expires, without an opener or referrer", async () => {
    const page = document.implementation.createHTMLDocument();
    const location = { href: "about:blank", replace: vi.fn((url: string) => { location.href = url; }) };
    const tab = { opener: window, closed: false, document: page, location, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(tab as unknown as Window);
    const reserved = reserveOAuthAuthorizationTab("github");
    expect(open).toHaveBeenCalledExactlyOnceWith("about:blank", "_blank");
    expect(tab.opener).toBeNull();
    expect(page.head.querySelector("meta[name='referrer']")?.getAttribute("content")).toBe("no-referrer");
    expect(page.body.textContent).toContain("正在准备 GitHub 授权");
    activation.isActive = false;
    await expect(openOAuthAuthorization("github", authorization + "#invalid", reserved!)).resolves.toBe(false);
    expect(location.replace).not.toHaveBeenCalled();
    await expect(openOAuthAuthorization("github", authorization, reserved!)).resolves.toBe(true);
    expect(location.replace).toHaveBeenCalledExactlyOnceWith(authorization);
    closeOAuthAuthorizationTab(reserved);
    expect(tab.close).not.toHaveBeenCalled();
  });

  it("handles a blocked or closed tab and releases a cancelled preparation tab", async () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    expect(reserveOAuthAuthorizationTab("github")).toBeNull();
    const tab = {
      opener: window, closed: false, document: document.implementation.createHTMLDocument(),
      location: { href: "about:blank", replace: vi.fn() }, close: vi.fn(),
    };
    open.mockReturnValue(tab as unknown as Window);
    const reserved = reserveOAuthAuthorizationTab("github");
    closeOAuthAuthorizationTab(reserved);
    expect(tab.close).toHaveBeenCalledOnce();
    tab.closed = true;
    await expect(openOAuthAuthorization("github", authorization, reserved!)).resolves.toBe(false);
    expect(tab.location.replace).not.toHaveBeenCalled();
  });

  it("uses only the dedicated Native or Tauri command", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    const open = vi.spyOn(window, "open");
    const post = vi.fn((raw: string) => {
      const request = JSON.parse(raw);
      expect(request).toMatchObject({ type: "openGitHubAuthorization", payload: { url: authorization } });
      window.dispatchEvent(new CustomEvent("xuanyu:native-response", { detail: { id: request.id, ok: true } }));
    });
    vi.stubGlobal("XuanyuNative", { postMessage: post });
    expect(reserveOAuthAuthorizationTab("github")).toBeNull();
    await expect(bridgeCall("openGitHubAuthorization", { url: "https://github.com/" })).rejects.toThrow();
    expect(post).not.toHaveBeenCalled();
    await expect(openOAuthAuthorization("github", authorization)).resolves.toBe(true);
    expect(post).toHaveBeenCalledOnce();

    vi.stubGlobal("__TAURI_INTERNALS__", {});
    expect(reserveOAuthAuthorizationTab("github")).toBeNull();
    await expect(openOAuthAuthorization("github", authorization)).resolves.toBe(true);
    expect(invoke).toHaveBeenCalledWith("open_github_authorization", { url: authorization });
    expect(post).toHaveBeenCalledOnce();
    expect(click).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
  });

  it("reports an opener failure without falling back to browser navigation in a shell", async () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click");
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    invoke.mockRejectedValue(new Error("browser unavailable"));
    await expect(openOAuthAuthorization("github", authorization)).resolves.toBe(false);

    vi.stubGlobal("__TAURI_INTERNALS__", undefined);
    vi.stubGlobal("XuanyuBridge", { postMessage: () => { throw new Error("browser unavailable"); } });
    await expect(openOAuthAuthorization("github", authorization)).resolves.toBe(false);
    expect(click).not.toHaveBeenCalled();
  });
});
