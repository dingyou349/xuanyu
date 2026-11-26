import { readFileSync } from "node:fs";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import App from "../src/App";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/moduleForm/completeModuleDirectory";
import { saveWorkbenchView } from "../src/routes/workbenchSession";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot, resolveTechniqueSnapshotForChart } from "../src/ai/techniqueSnapshots";
import { eastAsiaSettingsStore, zhufangSettingsStore } from "../src/platform/eastasia/settings";

// Delay only the real on-demand module, just as a slow chunk request would.
const chunk = vi.hoisted(() => {
  let resolve!: () => void;
  const promise = new Promise<void>(finish => { resolve = finish; });
  return { promise, resolve, requested: false };
});
vi.mock("../src/renderers/zhufang/ZhufangPanel", async importOriginal => {
  chunk.requested = true;
  await chunk.promise;
  return importOriginal();
});
const astroStudio = vi.hoisted(() => ({ requested: false }));
vi.mock("../src/components/result/AstroResultStudio", async importOriginal => {
  astroStudio.requested = true;
  return importOriginal();
});
const native = vi.hoisted(() => ({ natal: vi.fn(), zhufang: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...await importOriginal<typeof import("../src/platform/tauriBridge")>(),
  calculateChartNative: native.natal,
}));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: native.zhufang }));

const reference = JSON.parse(readFileSync("tests/fixtures/eastasia-zhufang-v314.json", "utf8")).eastasia[0];
const remote = JSON.parse(readFileSync("../rust/horosa-western/test-data/zhufang-v314.json", "utf8"))
  .cases.find((sample: any) => sample.name === "north-node1-q1").result;
const source: any = {
  kind: "dongya", name: "切换验收", coreVersion: "client-interactive-1.0", calculatedAt: "2026-11-14T10:00:00Z",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120,
    gender: "male", hsys: 1, zodiacal: 0 }, result: {},
};
let rejectCalculation: ((error: Error) => void) | undefined;
let clipboardDescriptor: PropertyDescriptor | undefined;
const writeText = vi.fn(async (_text: string) => {});

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); __resetTechniqueSnapshots();
  eastAsiaSettingsStore.reset(); zhufangSettingsStore.reset();
  native.natal.mockResolvedValue({ result: { chart: reference.chart } });
  native.zhufang.mockResolvedValue(remote);
  rejectCalculation = undefined;
  writeText.mockClear();
  clipboardDescriptor = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  vi.stubGlobal("fetch", async (input: string, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/modules")) return Response.json(COMPLETE_MODULE_DIRECTORY);
    if (url.endsWith("/charts/calculate")) {
      expect(JSON.parse(String(init?.body)).kind).toBe("astrology");
      return new Promise<Response>((_resolve, reject) => { rejectCalculation = reject; });
    }
    return Response.json([]);
  });
  saveWorkbenchView("switch-source", { chart: source, provenance: { origin: "anonymous" } });
  history.replaceState({ horosa: { page: "chart", step: "result", menu: "mingother", subtab: "dongya", viewId: "switch-source" } },
    "", "/#chart/result/mingother/dongya");
});
afterEach(() => {
  if (clipboardDescriptor) Object.defineProperty(navigator, "clipboard", clipboardDescriptor);
  else Reflect.deleteProperty(navigator, "clipboard");
  __resetTechniqueSnapshots(); vi.unstubAllGlobals(); vi.restoreAllMocks();
});

it("switching to a slow real technique chunk removes the previous panel and blocks actions until the new panel is ready", async () => {
  render(<App />);
  await screen.findByRole("heading", { name: "东亚诸术设置" });
  await waitFor(() => expect(resolveTechniqueSnapshotForChart("dongya", source)).toBeTruthy());
  const top = within(screen.getByTestId("topbar-actions"));
  await waitFor(() => expect(top.getByRole("button", { name: "问 AI" })).toBeEnabled());

  fireEvent.click(within(screen.getByTestId("technique-subtabs")).getByRole("tab", { name: "诸方" }));
  await waitFor(() => expect(chunk.requested).toBe(true));
  expect(screen.getByRole("tab", { name: "诸方", selected: true })).toBeInTheDocument();
  expect.soft(screen.queryByRole("heading", { name: "东亚诸术设置" })).not.toBeInTheDocument();
  expect.soft(top.getByRole("button", { name: "问 AI" })).toBeDisabled();
  expect.soft(top.getByRole("button", { name: "保存" })).toBeDisabled();
  expect.soft(top.getByRole("button", { name: "AI 导出更多格式" })).toBeDisabled();

  await act(async () => { chunk.resolve(); });
  await screen.findByRole("heading", { name: "诸方设置" });
  await waitFor(() => expect(top.getByRole("button", { name: "问 AI" })).toBeEnabled());
  expect(top.getByRole("button", { name: "保存" })).toBeEnabled();
  expect(top.getByRole("button", { name: "AI 导出更多格式" })).toBeEnabled();
  await waitFor(() => expect(resolveTechniqueSnapshot("zhufang")?.content).toContain("[灵名字母]"));
  fireEvent.click(top.getByRole("button", { name: "AI 导出更多格式" }));
  fireEvent.click(screen.getByRole("menuitem", { name: /复制判读文本/ }));
  await waitFor(() => expect(writeText).toHaveBeenCalled());
  const exported = writeText.mock.calls.at(-1)![0];
  expect(exported).toContain("切换验收");
  expect(exported).toContain("1990-01-01");
  expect(exported).toContain("[灵名字母]");
  expect(exported).not.toContain("[蒙古 Zurkhai]");
}, 20000);

it("a pending or failed replacement calculation cannot export the previous technique or incomplete parameters", async () => {
  render(<App />);
  await screen.findByRole("heading", { name: "东亚诸术设置" });
  const top = within(screen.getByTestId("topbar-actions"));
  await waitFor(() => expect(top.getByRole("button", { name: "问 AI" })).toBeEnabled());
  expect(astroStudio.requested).toBe(false);
  fireEvent.click(top.getByRole("button", { name: "导航：切换技法与页面" }));
  fireEvent.click(within(await screen.findByRole("dialog", { name: "切换技法" })).getByRole("button", { name: /^占星/ }));
  await waitFor(() => expect(rejectCalculation).toBeTypeOf("function"));
  await waitFor(() => expect(astroStudio.requested).toBe(true));
  expect(screen.queryByRole("heading", { name: "东亚诸术设置" })).not.toBeInTheDocument();
  expect.soft(top.getByRole("button", { name: "AI 导出更多格式" })).toBeDisabled();
  expect(top.getByRole("button", { name: "问 AI" })).toBeDisabled();
  expect(top.getByRole("button", { name: "保存" })).toBeDisabled();
  await act(async () => { rejectCalculation!(new Error("replacement offline")); });
  expect(await within(screen.getByRole("main")).findByRole("alert"))
    .toHaveTextContent("无法连接服务，请检查网络后重试");
  expect.soft(top.getByRole("button", { name: "AI 导出更多格式" })).toBeDisabled();
}, 20000);
