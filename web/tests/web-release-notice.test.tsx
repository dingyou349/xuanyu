import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AppToastProvider } from "../src/components/shared/ToastHost";
import {
  LEGACY_WEB_RELEASE_META,
  readWebRelease,
  WEB_RELEASE_META,
  webReleaseHtmlStamps,
} from "../src/platform/webRelease";
import { WEB_RELEASE_AUTO_ATTEMPT_KEY, WebReleaseNotice } from "../src/shell/WebReleaseNotice";

const current = "a".repeat(24);
const next = "b".repeat(24);
let stamp: HTMLMetaElement | undefined;
const previousUrl = location.href;

afterEach(() => {
  stamp?.remove();
  stamp = undefined;
  sessionStorage.clear();
  history.replaceState(null, "", previousUrl);
  vi.unstubAllGlobals();
});

function openWebApp(version?: string) {
  history.replaceState(null, "", "/app/?theme=paper#history");
  if (version) {
    stamp = document.createElement("meta");
    stamp.name = "xuanyu-web-release";
    stamp.content = version;
    document.head.appendChild(stamp);
  }
  const refresh = vi.fn();
  render(<AppToastProvider><WebReleaseNotice navigate={refresh} /></AppToastProvider>);
  return refresh;
}

it("ignores native/development builds without a release stamp", () => {
  const transport = vi.fn();
  vi.stubGlobal("fetch", transport);
  openWebApp();
  expect(transport).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("shows a non-blocking banner when a fresh server version appears on return, and updates on user confirmation", async () => {
  let version = current;
  const transport = vi.fn(async (input: URL) => input.pathname.endsWith("version.json")
    ? Response.json({ version })
    : new Response(`<meta name="xuanyu-web-release" content="${version}">`, { headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);
  await waitFor(() => expect(transport).toHaveBeenCalledTimes(1));
  expect(screen.queryByTestId("web-release-banner")).toBeNull();
  expect(refresh).not.toHaveBeenCalled();

  version = next;
  await act(async () => { window.dispatchEvent(new Event("focus")); });

  expect(await screen.findByText("发现新版本")).toBeVisible();
  // Never auto-reloads behind the user's back.
  expect(refresh).not.toHaveBeenCalled();
  expect(transport.mock.calls[0]![0].pathname).toBe("/app/version.json");
  expect(transport.mock.calls[0]![0].search).toBe("");
  expect(transport).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ cache: "no-store" }));

  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledExactlyOnceWith(
    `${location.origin}/app/?theme=paper&_xuanyu_release=${next}#history`,
  ));
  expect(sessionStorage.getItem(WEB_RELEASE_AUTO_ATTEMPT_KEY)).toBe(`${current}->${next}`);
});

it("keeps the banner dismissible and shows retry guidance when HTML is not ready yet, then reloads once ready", async () => {
  let htmlVersion = current;
  const transport = vi.fn(async (input: URL) => input.pathname.endsWith("version.json")
    ? Response.json({ version: next })
    : new Response(`<meta name="xuanyu-web-release" content="${htmlVersion}">`, { headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);

  expect(await screen.findByText("发现新版本")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  expect(await screen.findByText("新版暂时无法加载，请稍后重试。")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "稍后" })).toBeVisible();

  htmlVersion = next;
  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledExactlyOnceWith(
    `${location.origin}/app/?theme=paper&_xuanyu_release=${next}#history`,
  ));
});

it("guards against reload loops after a failed auto-reload and allows manual retry", async () => {
  sessionStorage.setItem(WEB_RELEASE_AUTO_ATTEMPT_KEY, `${current}->${next}`);
  const transport = vi.fn(async (input: URL) => input.pathname.endsWith("version.json")
    ? Response.json({ version: next })
    : new Response(`<meta name="xuanyu-web-release" content="${next}">`, { headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);

  expect(await screen.findByText("新版未能自动生效，可点击「立即更新」重试。")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
  // Only version.json was checked; no automatic HTML fetch or navigation loop occurred.
  expect(transport).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  await waitFor(() => expect(refresh).toHaveBeenCalledExactlyOnceWith(
    `${location.origin}/app/?theme=paper&_xuanyu_release=${next}#history`,
  ));
});

it("clears the previous auto-attempt record once the target version has loaded", async () => {
  sessionStorage.setItem(WEB_RELEASE_AUTO_ATTEMPT_KEY, `${current}->${next}`);
  const transport = vi.fn(async () => Response.json({ version: next }));
  vi.stubGlobal("fetch", transport);
  openWebApp(next);

  await waitFor(() => expect(transport).toHaveBeenCalledTimes(1));
  expect(sessionStorage.getItem(WEB_RELEASE_AUTO_ATTEMPT_KEY)).toBeNull();
  expect(screen.queryByTestId("web-release-banner")).toBeNull();
});

it("allows retrying smoothly after a transient network failure once back online", async () => {
  let htmlReady = false;
  const transport = vi.fn(async (input: URL) => {
    if (input.pathname.endsWith("version.json")) return Response.json({ version: next });
    if (!htmlReady) throw new TypeError("Failed to fetch");
    return new Response(`<meta name="xuanyu-web-release" content="${next}">`, { headers: { "Content-Type": "text/html" } });
  });
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);

  expect(await screen.findByText("发现新版本")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));
  expect(await screen.findByText("新版暂时无法加载，请稍后重试。")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();

  htmlReady = true;
  await act(async () => { window.dispatchEvent(new Event("online")); });
  fireEvent.click(screen.getByRole("button", { name: "立即更新" }));

  await waitFor(() => expect(refresh).toHaveBeenCalledExactlyOnceWith(
    `${location.origin}/app/?theme=paper&_xuanyu_release=${next}#history`,
  ));
});

it("emits both current and legacy release meta tags so pre-cutover cached shells can verify and upgrade", () => {
  const html = new DOMParser().parseFromString(`<!doctype html><head>${webReleaseHtmlStamps(next)}</head>`, "text/html");
  expect(html.querySelector<HTMLMetaElement>(`meta[name="${WEB_RELEASE_META}"]`)?.content).toBe(next);
  expect(html.querySelector<HTMLMetaElement>(`meta[name="${LEGACY_WEB_RELEASE_META}"]`)?.content).toBe(next);
  expect(readWebRelease(html)).toBe(next);

  const legacyOnly = new DOMParser().parseFromString(
    `<!doctype html><head><meta name="${LEGACY_WEB_RELEASE_META}" content="${current}"></head>`,
    "text/html",
  );
  expect(readWebRelease(legacyOnly)).toBe(current);
});
