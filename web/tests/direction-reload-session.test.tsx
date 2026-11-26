import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";

vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  isTauri: () => false,
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
  calculateChartNative: vi.fn(() => new Promise(() => {})),
}));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, "", "/#chart/direction");
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
});
afterEach(() => vi.unstubAllGlobals());

it("刷新星运工作台后回到上次选中的推运技法", async () => {
  const first = render(<App />);
  fireEvent.click(await screen.findByTitle("中世纪波斯阿拉伯向运法", {}, { timeout: 30000 }));
  expect(screen.getByTitle("中世纪波斯阿拉伯向运法")).toHaveClass("active");
  first.unmount();

  render(<App />);
  expect(await screen.findByTitle("中世纪波斯阿拉伯向运法", {}, { timeout: 30000 })).toHaveClass("active");
}, 60000);
