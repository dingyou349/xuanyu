import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { XQToastProvider } from "../src/components/xq-ui/XQToast";
import { WebReleaseNotice } from "../src/shell/WebReleaseNotice";

const current = "a".repeat(24);
const next = "b".repeat(24);
let stamp: HTMLMetaElement | undefined;
const previousUrl = location.href;

afterEach(() => {
  stamp?.remove();
  stamp = undefined;
  history.replaceState(null, "", previousUrl);
  vi.unstubAllGlobals();
});

function openWebApp(version?: string) {
  history.replaceState(null, "", "/app/?theme=paper#history");
  if (version) {
    stamp = document.createElement("meta");
    stamp.name = "horosa-web-release";
    stamp.content = version;
    document.head.appendChild(stamp);
  }
  const refresh = vi.fn();
  render(<XQToastProvider><WebReleaseNotice navigate={refresh} /></XQToastProvider>);
  return refresh;
}

it("ignores native/development builds without a release stamp", () => {
  const transport = vi.fn();
  vi.stubGlobal("fetch", transport);
  openWebApp();
  expect(transport).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "刷新更新" })).toBeNull();
});

it("checks a fresh server version on return, previews the new shell, and reloads only on request", async () => {
  let version = current;
  const transport = vi.fn(async (input: URL) => input.pathname.endsWith("version.json")
    ? Response.json({ version })
    : new Response(`<meta name="horosa-web-release" content="${version}">`, { headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);
  await waitFor(() => expect(transport).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("button", { name: "刷新更新" })).toBeNull();
  version = next;
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  const action = await screen.findByRole("button", { name: "刷新更新" });
  expect(transport.mock.calls[0]![0].pathname).toBe("/app/version.json");
  expect(transport).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ cache: "no-store" }));
  expect(refresh).not.toHaveBeenCalled();
  fireEvent.click(action);
  await waitFor(() => expect(refresh).toHaveBeenCalledExactlyOnceWith(
    `${location.origin}/app/?theme=paper&_xuanyu_release=${next}#history`,
  ));
});

it("keeps the open page when the server advertises a release before its HTML is ready", async () => {
  const transport = vi.fn(async (input: URL) => input.pathname.endsWith("version.json")
    ? Response.json({ version: next })
    : new Response(`<meta name="horosa-web-release" content="${current}">`, { headers: { "Content-Type": "text/html" } }));
  vi.stubGlobal("fetch", transport);
  const refresh = openWebApp(current);
  fireEvent.click(await screen.findByRole("button", { name: "刷新更新" }));
  expect(await screen.findByText("新版暂时无法加载，请稍后重试。")).toBeVisible();
  expect(refresh).not.toHaveBeenCalled();
});
