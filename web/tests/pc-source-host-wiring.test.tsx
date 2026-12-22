import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import complete from "../../pc-contract/fixtures/complete-natal.json";

const getLocal = vi.hoisted(() => vi.fn());
vi.mock("../src/archive/repository", () => ({
  archiveRepository: {
    getLocal,
    listLocal: vi.fn(async () => []),
    saveLocal: vi.fn(),
    updateLocal: vi.fn(),
    deleteLocal: vi.fn(),
  },
  saveLocal: vi.fn(),
}));
vi.mock("../src/pc/PcDirectHost", () => ({
  PcDirectHost: (props: any) => (
    <div
      data-testid="pc-host"
      data-mode={props.init.mode}
      data-name={props.init.chart?.name ?? ""}
    />
  ),
}));

import App from "../src/App";

const pcRecord = {
  id: "pc-1",
  name: "PC 本命盘",
  notes: "",
  chart: { ...(complete as any), name: "PC 本命盘" },
  metadata: {},
  createdAt: "2026-10-17T00:00:00Z",
  updatedAt: "2026-10-17T00:00:00Z",
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/chart/local/pc-1");
  getLocal.mockResolvedValue(pcRecord);
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).endsWith("/modules")) return Response.json([]);
    return Response.json({ coreConfigured: true });
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

describe("旧格式本命档案入口（pc-v1）", () => {
  it("打开 pc-v1 档案时以 restore 模式交由宿主处理", async () => {
    // Keep the pc-v1 local deep link from beforeEach so the archive record loads.
    render(<App />);
    await waitFor(() => expect(screen.getByTestId("pc-host")).toBeTruthy(), { timeout: 15000 });
    const host = screen.getByTestId("pc-host");
    expect(host.getAttribute("data-mode")).toBe("restore");
    expect(host.getAttribute("data-name")).toBe("PC 本命盘");
  });
});
