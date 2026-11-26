import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import App from "../src/App";
import { setActiveProfileId } from "../src/profile/profileManager";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from "../src/ai/techniqueSnapshots";
import fixtures from "./fixtures/ai-zr-fixtures.json";

const backend = vi.hoisted(() => ({ calculate: vi.fn(), build: vi.fn(), aiChart: null as any }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: backend.calculate,
}));
vi.mock("../src/ai/original/predictive/zrSnapshot", async (original) => ({
  ...(await original<typeof import("../src/ai/original/predictive/zrSnapshot")>()),
  buildZrL1List: backend.build,
  nativeZrLevelCaller: () => vi.fn(),
}));
vi.mock("../src/AIPanel", () => ({
  AIPanel: ({ currentChart }: { currentChart: any }) => {
    backend.aiChart = currentChart;
    return <div data-testid="ai-source" role="region" aria-label="AI 排盘来源">{currentChart?.name}</div>;
  },
}));

type Request = { payload: any; resolve: (chart: any) => void };
let requests: Request[];
function natal(payload: any) {
  return {
    kind: "astrology", name: payload.name, params: payload.params,
    coreVersion: "native-test", calculatedAt: "2026-11-02T00:00:00Z",
    result: { chart: {...fixtures.chartObj.chart,
      houses:Array.from({length:12}, (_, i) => ({id:`House${i+1}`, lon:i*30, signlon:0}))}, lots: fixtures.chartObj.lots },
  };
}
async function complete(index: number) {
  await act(async () => { requests[index].resolve(natal(requests[index].payload)); await Promise.resolve(); });
}
const row = (level: number) => document.querySelector<HTMLElement>(`[role="treeitem"][aria-level="${level}"]`)!;
async function openConfiguredRelease() {
  fireEvent.click(await screen.findByTitle("福点精神点释放大运高峰年", {}, { timeout: 20000 }));
  await screen.findByRole("combobox", { name: "黄道星释推运基点" });
  await waitFor(() => expect(row(1)?.querySelector(".zr-toggle")).toBeTruthy());
  chooseSelectValue("黄道星释推运基点", "Leo");
  await waitFor(() => expect(backend.build).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({sign:"Leo",stopLevelIdx:3})));
  await waitFor(() => expect(row(1)?.querySelector(".zr-toggle")).toBeTruthy());
  chooseSelectValue("黄道星释 AI 输出范围", "l4_in_l3");
  for (let level = 1; level <= 2; level++) {
    fireEvent.click(within(row(level)).getByRole("button", {name:new RegExp(`展开 第${level}层`)}));
  }
  fireEvent.click(row(3).querySelector(".zr-node")!);
}
async function askAi() {
  const button = await waitFor(() => {
    const action = within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "问 AI" });
    expect(action).toBeEnabled();
    return action;
  });
  fireEvent.click(button);
}

function findVisibleAiSource() {
  return screen.findByRole("region", { name: "AI 排盘来源" });
}

beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  vi.stubGlobal("indexedDB", new IDBFactory());
  vi.stubGlobal("fetch", async (url: string) => String(url).endsWith("/health")
    ? Response.json({coreConfigured:true}) : Response.json([]));
  window.history.replaceState(null, "", "/#chart/direction");
  requests = [];
  backend.aiChart = null;
  backend.calculate.mockReset();
  backend.calculate.mockImplementation((payload) => payload.name === "黄道星释整宫盘"
    ? Promise.resolve(natal(payload)) : new Promise((resolve) => requests.push({payload, resolve})));
  backend.build.mockReset();
  backend.build.mockImplementation(async (_call, opts) => opts.stopLevelIdx === 0
    ? fixtures.lists["Leo/0"] : fixtures.lists["Leo/3"]);
});
afterEach(() => { __resetTechniqueSnapshots(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("星释经 AI 往返保留基点、展开与选中状态，隐藏时不占位且不重复取数", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await openConfiguredRelease();
  const panel = screen.getByRole("tabpanel", { name: "黄道星释" });
  expect(row(3)).toHaveAttribute("aria-selected", "true");
  const buildCount = backend.build.mock.calls.length;
  const wholeCount = backend.calculate.mock.calls.filter(([payload]) => payload.name === "黄道星释整宫盘").length;
  await askAi();
  expect(await findVisibleAiSource()).toHaveTextContent("我的命盘");
  const calculationId = backend.aiChart.calculationId;
  expect(panel).toBeInTheDocument();
  expect(panel).not.toBeVisible();
  expect(screen.queryByRole("combobox", {name:"黄道星释推运基点"})).toBeNull();
  const hidden = panel.closest<HTMLElement>("[hidden]");
  expect(hidden).toBeTruthy();
  expect(getComputedStyle(hidden!).display).toBe("none");
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(screen.getByRole("tabpanel", { name: "黄道星释" })).toBe(panel);
  expect(screen.getByRole("combobox", {name:"黄道星释推运基点"})).toHaveTextContent("狮子");
  expect(screen.getByRole("combobox", {name:"黄道星释 AI 输出范围"})).toHaveTextContent("输出某个L3下全部L4");
  expect(row(3)).toHaveAttribute("aria-selected", "true");
  expect(backend.build).toHaveBeenCalledTimes(buildCount);
  expect(backend.calculate.mock.calls.filter(([payload]) => payload.name === "黄道星释整宫盘")).toHaveLength(wholeCount);
  await askAi();
  await findVisibleAiSource();
  expect(backend.aiChart.calculationId).toBe(calculationId);
});

it("AI 期间换档使旧星释来源失效，保留基点与输出范围并清空旧运期路径", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await openConfiguredRelease();
  const panel = screen.getByRole("tabpanel", { name: "黄道星释" });
  await askAi();
  await findVisibleAiSource();
  const oldChart = backend.aiChart;
  expect(resolveTechniqueSnapshotForChart("zodialrelease", oldChart)).not.toBeNull();
  act(() => setActiveProfileId("profile-friend"));
  expect(screen.queryByRole("region", { name: "AI 排盘来源" })).toBeNull();
  expect(resolveTechniqueSnapshotForChart("zodialrelease", oldChart)).toBeNull();
  await waitFor(() => expect(requests).toHaveLength(2));
  await complete(1);
  expect(await findVisibleAiSource()).toHaveTextContent("好友-坤造");
  const newChart = backend.aiChart;
  expect(newChart.calculationId).not.toBe(oldChart.calculationId);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart("zodialrelease", newChart)).not.toBeNull());
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(screen.getByRole("tabpanel", { name: "黄道星释" })).toBe(panel);
  expect(screen.getByRole("combobox", {name:"黄道星释推运基点"})).toHaveTextContent("狮子");
  expect(screen.getByRole("combobox", {name:"黄道星释 AI 输出范围"})).toHaveTextContent("输出某个L3下全部L4");
  expect(row(3)).toBeNull();
  expect(row(1)).toHaveAttribute("aria-selected", "false");
  expect(resolveTechniqueSnapshotForChart("zodialrelease", oldChart)).toBeNull();
  expect(requests).toHaveLength(2);
});

it("桌面从 AI 返回后星运工具重新接入顶栏并可打开", async () => {
  const previous = Object.getOwnPropertyDescriptor(window, "matchMedia");
  Object.defineProperty(window, "matchMedia", {configurable:true, value:(query:string) => ({
    matches:query.includes("min-width: 1024px"), media:query, onchange:null,
    addListener:() => {}, removeListener:() => {}, addEventListener:() => {},
    removeEventListener:() => {}, dispatchEvent:() => false,
  })});
  const view = render(<App />);
  try {
    await waitFor(() => expect(requests).toHaveLength(1));
    await complete(0);
    const tools = await screen.findByRole("button", {name:"星运工具（桌面）"});
    expect(tools.closest(".xy-direction-tools-slot")).toBeTruthy();
    await askAi();
    await findVisibleAiSource();
    expect(screen.queryByRole("button", {name:"星运工具（桌面）"})).toBeNull();
    act(() => window.history.back());
    await waitFor(() => expect(location.hash).toContain("#chart/direction"));
    const restored = await screen.findByRole("button", {name:"星运工具（桌面）"});
    expect(restored.closest(".xy-direction-tools-slot")).toBeTruthy();
    fireEvent.click(restored);
    expect(await screen.findByRole("button", {name:"设定本命基准"})).toBeEnabled();
    act(() => window.history.forward());
    expect(await findVisibleAiSource()).toBeVisible();
    await waitFor(() => expect(screen.queryByRole("button", {name:"设定本命基准"})).toBeNull());
  } finally {
    view.unmount();
    if (previous) Object.defineProperty(window, "matchMedia", previous);
    else Reflect.deleteProperty(window, "matchMedia");
  }
});

it("切回普通命盘时卸载星运会话", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await openConfiguredRelease();
  const panel = screen.getByRole("tabpanel", { name: "黄道星释" });
  await askAi();
  await findVisibleAiSource();
  expect(panel).toBeInTheDocument();
  act(() => {
    window.history.pushState(null, "", "/#chart/input/astrochart");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(panel).not.toBeInTheDocument();
});

it("AI 中换档后提前返回，旧运期在新盘完成前不可见", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await openConfiguredRelease();
  await askAi();
  await findVisibleAiSource();
  const oldChart = backend.aiChart;
  act(() => setActiveProfileId("profile-friend"));
  await waitFor(() => expect(requests).toHaveLength(2));
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(screen.queryByRole("tree", {name:"黄道星释运期"})).toBeNull();
  expect(resolveTechniqueSnapshotForChart("zodialrelease", oldChart)).toBeNull();
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:"问 AI"})).toBeDisabled();
  await complete(1);
  await waitFor(() => expect(screen.getByRole("combobox", {name:"黄道星释推运基点"})).toHaveTextContent("狮子"));
  await screen.findByRole("tree", {name:"黄道星释运期"});
  expect(row(3)).toBeNull();
  expect(row(1)).toHaveAttribute("aria-selected", "false");
  await askAi();
  expect(await findVisibleAiSource()).toHaveTextContent("好友-坤造");
  expect(backend.aiChart.calculationId).not.toBe(oldChart.calculationId);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart("zodialrelease", backend.aiChart)).not.toBeNull());
});

it("浏览器前进到 AI 时关闭主限表的浮动筛选", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await askAi();
  await findVisibleAiSource();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  fireEvent.click(screen.getByRole("button", {name:"迫星筛选"}));
  await waitFor(() => expect(screen.getByRole("dialog", {name:"迫星筛选"})).toBeVisible());
  act(() => window.history.forward());
  await findVisibleAiSource();
  expect(screen.queryByRole("dialog", {name:"迫星筛选"})).toBeNull();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(screen.queryByRole("dialog", {name:"迫星筛选"})).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"迫星筛选"}));
  await waitFor(() => expect(screen.getByRole("dialog", {name:"迫星筛选"})).toBeVisible());
});

it("浏览器前进到 AI 时关闭行星年龄面板的浮动释义", async () => {
  localStorage.setItem("globalSetup", JSON.stringify({showAstroMeaning:1}));
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  fireEvent.click(screen.getByTitle("人生七阶段主宰行星时钟"));
  await askAi();
  await findVisibleAiSource();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  const bands = screen.getByRole("list", {name:"人生七阶段"});
  fireEvent.focus(within(bands).getByRole("button", {name:"太阳释义"}));
  expect(screen.getByRole("tooltip")).toBeVisible();
  act(() => window.history.forward());
  await findVisibleAiSource();
  expect(screen.queryByRole("tooltip")).toBeNull();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.focus(within(screen.getByRole("list", {name:"人生七阶段"})).getByRole("button", {name:"太阳释义"}));
  expect(screen.getByRole("tooltip")).toBeVisible();
});
