import React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import App from "../src/App";
import { archiveRepository } from "../src/archive/repository";
import { DEFAULT_PROFILES, setActiveProfileId } from "../src/profile/profileManager";
import { __resetTechniqueSnapshots, saveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { sourceSignature } from "../src/ai/sourceIdentity";
import fixtures from "./fixtures/ai-zr-fixtures.json";

const native = vi.hoisted(() => ({ calculate: vi.fn() }));
const aiMount = vi.hoisted(() => ({ chart: null as any }));
vi.mock("../src/platform/tauriBridge", async (original) => ({
  ...(await original<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative: native.calculate,
}));
vi.mock("../src/AIPanel", () => ({
  AIPanel: ({ currentChart }: { currentChart: { name?: string } | null }) => {
    aiMount.chart = currentChart;
    return <div data-testid="ai-chart" role="region" aria-label="AI 排盘来源">{currentChart?.name ?? "无命盘"}</div>;
  },
}));
vi.mock("../src/renderers/help/HelpSheet", () => {
  const HelpSheet = ({ kind }: { kind: string }) => <div data-testid="help-key">{kind}</div>;
  return { default: HelpSheet, HelpSheet };
});

type Request = { payload: any; resolve: (chart: any) => void; reject: (error: Error) => void };
let requests: Request[];
function result(payload: any) {
  const src = fixtures.chartObj;
  return {
    kind: "astrology", name: payload.name, params: payload.params,
    coreVersion: "native-test", calculatedAt: "2026-11-02T00:00:00Z",
    result: { chart: src.chart, lots: src.lots },
  };
}
async function complete(index: number) {
  await act(async () => { requests[index].resolve(result(requests[index].payload)); await Promise.resolve(); });
}
async function switchProfile(name: string) {
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: /切换档案/ }));
  const drawer = await screen.findByRole("dialog", { name: "切换档案" });
  fireEvent.click(within(drawer).getByRole("button", { name: new RegExp(`^${name}`) }));
}

beforeEach(() => {
  localStorage.clear();
  __resetTechniqueSnapshots();
  vi.stubGlobal("indexedDB", new IDBFactory());
  window.history.replaceState(null, "", "/#chart/direction");
  requests = [];
  aiMount.chart = null;
  native.calculate.mockReset();
  native.calculate.mockImplementation((payload) => payload.name === "黄道星释整宫盘"
    ? Promise.resolve(result(payload))
    : new Promise((resolve, reject) => requests.push({ payload, resolve, reject })));
  vi.stubGlobal("fetch", async (url: string) => String(url).endsWith("/health")
    ? Response.json({ coreConfigured: true }) : Response.json([]));
});
afterEach(() => { __resetTechniqueSnapshots(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it("工作台动作位于全局顶栏，移除旧导航行并打开星运手册", async () => {
  render(<App />);
  const top = screen.getByTestId("topbar-actions");
  for (const name of [/切换档案/, /问 AI/, /^保存$/, /^设置$/]) {
    expect(within(top).getByRole("button", { name })).toBeInTheDocument();
  }
  expect(screen.queryByLabelText("技法工作台导航")).toBeNull();
  fireEvent.click(within(top).getByRole("button", { name: /^设置$/ }));
  fireEvent.click(await screen.findByRole("menuitem", { name: /操作手册/ }));
  expect(await screen.findByTestId("help-key")).toHaveTextContent("direction");
});

it("星运切换档案后保留子技法，等待真实新盘，旧盘不能被保存或送往 AI", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  const top = screen.getByTestId("topbar-actions");
  await waitFor(() => expect(within(top).getByRole("button", { name: /^保存$/ })).toBeEnabled());
  fireEvent.click(await screen.findByTitle("福点精神点释放大运高峰年", {}, { timeout: 20000 }));
  expect(await screen.findByRole("tab", {name:"黄道星释", selected:true})).toBeInTheDocument();
  await switchProfile("好友-坤造");
  expect(location.hash).toContain("#chart/direction");
  expect(screen.getByRole("tab", {name:"黄道星释", selected:true})).toBeInTheDocument();
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.name).toBe("好友-坤造");
  expect(within(top).getByRole("button", { name: /^保存$/ })).toBeDisabled();
  expect(within(top).getByRole("button", { name: /问 AI/ })).toBeDisabled();
  await complete(1);
  await waitFor(() => expect(within(top).getByRole("button", { name: /问 AI/ })).toBeEnabled());
  fireEvent.click(within(top).getByRole("button", { name: /^保存$/ }));
  fireEvent.click(await screen.findByRole("button", { name: "保存到本地" }));
  await screen.findByText(/本地已保存/);
  const saved = await archiveRepository.listLocal();
  expect(saved).toHaveLength(1);
  expect(saved[0].chart).toMatchObject({ name: "好友-坤造", params: { date: "1998-08-18", latitude: 31.23, longitude: 121.47 } });
  fireEvent.click(screen.getByRole("button", { name: "关闭保存" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "保存档案" })).toBeNull());
  fireEvent.click(within(top).getByRole("button", { name: /问 AI/ }));
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("好友-坤造");
  act(() => setActiveProfileId("profile-elder"));
  expect(screen.queryByRole("region", { name: "AI 排盘来源" })).toBeNull();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: /^保存$/ })).toBeDisabled();
  await complete(2);
  await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: /^保存$/ })).toBeEnabled());
});

it("失败或迟到的星运排盘不会启用旧命盘动作", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await switchProfile("好友-坤造");
  await waitFor(() => expect(requests).toHaveLength(2));
  await complete(0);
  const top = screen.getByTestId("topbar-actions");
  expect(within(top).getByRole("button", { name: /^保存$/ })).toBeDisabled();
  await act(async () => { requests[1].reject(new Error("offline")); await Promise.resolve(); });
  expect(within(top).getByRole("button", { name: /问 AI/ })).toBeDisabled();
  expect(within(top).getByRole("button", { name: /^保存$/ })).toBeDisabled();
});

it("重新选择当前档案会恢复手动修改过的出生输入", async () => {
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  render(<App />);
  const birth = screen.getByLabelText("出生日期");
  fireEvent.change(birth, { target: { value: "2001-02-03" } });
  expect(birth).toHaveValue("2001-02-03");
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "切换档案" }));
  const drawer = await screen.findByRole("dialog", { name: "切换档案" });
  fireEvent.click(within(drawer).getByRole("button", { name: "管理档案" }));
  const modal = await screen.findByRole("dialog", { name: /档案管理/ });
  fireEvent.click(within(modal).getByText("我的命盘").closest('[role="listitem"]')!);
  expect(birth).toHaveValue("1990-01-01");
});

it("手机快速切换更新当前技法的出生资料，并将焦点还给顶栏", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query,
    matches: /max-width/.test(query), addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  render(<App />);
  const opener = within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "切换档案" });
  fireEvent.click(opener);
  const sheet = await screen.findByRole("dialog", { name: "切换档案" });
  fireEvent.change(within(sheet).getByRole("searchbox", { name: "搜索档案" }), { target: { value: "好友" } });
  fireEvent.click(within(sheet).getByRole("button", { name: /^好友-坤造/ }));
  await waitFor(() => expect(opener).toHaveTextContent("好友-坤造"));
  await waitFor(() => expect(opener).toHaveFocus());
  expect(screen.getByLabelText("出生日期")).toHaveValue("1998-08-18");
  expect(location.hash).toBe("#chart/input/astrochart");
});

it("手机本命通过快速切换打开档案管理，关闭后回到同一盘和顶栏", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query,
    matches: /max-width/.test(query), addEventListener: vi.fn(), removeEventListener: vi.fn(),
  }));
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => String(url).endsWith("/charts/calculate")
    ? Response.json(result(JSON.parse(String(init?.body)))) : Response.json([]));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByRole("region", { name: "星盘主舞台" }, { timeout: 10000 });
  const opener = within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "切换档案" });
  const chartRoute = location.hash;
  fireEvent.click(opener);
  const drawer = await screen.findByRole("dialog", { name: "切换档案" });
  fireEvent.click(within(drawer).getByRole("button", { name: "管理档案" }));
  const modal = await screen.findByRole("dialog", { name: "档案管理" });
  fireEvent.click(within(modal).getByRole("button", { name: "关闭档案管理" }));
  await waitFor(() => expect(opener).toHaveFocus());
  expect(location.hash).toBe(chartRoute);
});

it("星运及其 AI 页导出选中技法的当前来源，不借用旧父盘或旧判读", async () => {
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  const old = result({ name: "旧父盘", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00",
    latitude: 30, longitude: 120, gender: "male", cityName: "杭州" } });
  vi.stubGlobal("fetch", async (url: string) => String(url).endsWith("/charts/calculate")
    ? Response.json(old) : Response.json([]));
  const writeText = vi.fn(async (_text: string) => {});
  const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
    await screen.findAllByText("旧父盘");
    act(() => { window.history.pushState(null, "", "/#chart/direction"); window.dispatchEvent(new PopStateEvent("popstate")); });
    await waitFor(() => expect(requests).toHaveLength(1));
    fireEvent.click(await screen.findByTitle("福点精神点释放大运高峰年", {}, { timeout: 20000 }));
    act(() => {
      saveTechniqueSnapshot("astrology", "旧本命判读");
      saveTechniqueSnapshot("zodialrelease", "旧星释判读", { sourceSignature: sourceSignature(old) });
    });
    await switchProfile("好友-坤造");
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "AI 导出更多格式" })).toBeDisabled();
    await complete(0);
    expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "AI 导出更多格式" })).toBeDisabled();

    const copy = async () => {
      const top = screen.getByTestId("topbar-actions");
      fireEvent.click(within(top).getByRole("button", { name: "AI 导出更多格式" }));
      fireEvent.click(screen.getByRole("menuitem", { name: /复制判读文本/ }));
      await waitFor(() => expect(writeText).toHaveBeenCalled());
      return writeText.mock.calls.at(-1)![0] as string;
    };
    await complete(1);
    await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "问 AI" })).toBeEnabled());
    fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "问 AI" }));
    expect(await screen.findByTestId("ai-chart")).toHaveTextContent("好友-坤造");
    act(() => saveTechniqueSnapshot("zodialrelease", "新星释判读", { sourceSignature: sourceSignature(aiMount.chart) }));
    let text = await copy();
    expect(text).toContain("好友-坤造");
    expect(text).toContain("新星释判读");
    expect(text).not.toContain("旧本命判读");
    const top = screen.getByTestId("topbar-actions");
    fireEvent.click(within(top).getByRole("button", {name:"AI 导出更多格式"}));
    fireEvent.click(screen.getByRole("menuitem", {name:/复制全部判读/}));
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(2));
    text = writeText.mock.calls.at(-1)![0] as string;
    expect(text).toContain("新星释判读");
    expect(text).not.toContain("旧本命判读");
    expect(text).not.toContain("旧星释判读");
  } finally {
    if (previous) Object.defineProperty(navigator, "clipboard", previous);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
}, 20000);

it("同生辰的另一档案切换后，离开并返回星运也不会重新采用旧父盘", async () => {
  const first = DEFAULT_PROFILES[0];
  const second = { ...first, id: "same-birth-friend", name: "同生辰好友" };
  localStorage.setItem("xuanyu.user_profiles", JSON.stringify([first, second]));
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  const old = result({ name: "自定义父盘", params: { date: first.date, time: first.time, zone: first.zone,
    latitude: first.latitude, longitude: first.longitude, gender: first.gender, cityName: first.cityName } });
  vi.stubGlobal("fetch", async (url: string) => String(url).endsWith("/charts/calculate")
    ? Response.json(old) : Response.json([]));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findAllByText("自定义父盘");
  act(() => { window.history.pushState(null, "", "/#chart/direction"); window.dispatchEvent(new PopStateEvent("popstate")); });
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "保存" })).toBeEnabled());
  await switchProfile("同生辰好友");
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "保存" })).toBeDisabled();
  await complete(1);
  await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "问 AI" })).toBeEnabled());
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "问 AI" }));
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("同生辰好友");
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(requests).toHaveLength(2);
  await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", { name: "保存" })).toBeEnabled());
  expect(within(screen.getByTestId("topbar-actions")).getByText("同生辰好友")).toBeVisible();
}, 20000);

it("根盘计算中禁止全部导出，AI 页面换档等待最新结果并返回原技法而不重复排盘", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  const top = screen.getByTestId("topbar-actions");
  expect(within(top).getByRole("button", {name: "AI 导出"})).toBeDisabled();
  expect(within(top).getByRole("button", {name: "AI 导出更多格式"})).toBeDisabled();
  await complete(0);
  await waitFor(() => expect(within(top).getByRole("button", {name: "AI 导出"})).toBeEnabled());
  fireEvent.click(await screen.findByTitle("福点精神点释放大运高峰年", {}, { timeout: 20000 }));
  fireEvent.click(within(top).getByRole("button", {name: "问 AI"}));
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("我的命盘");
  act(() => setActiveProfileId("profile-friend"));
  expect(screen.queryByRole("region", { name: "AI 排盘来源" })).toBeNull();
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name: "AI 导出"})).toBeDisabled();
  await waitFor(() => expect(requests).toHaveLength(2));
  await complete(1);
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("好友-坤造");
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  expect(await screen.findByRole("tab", {name:"黄道星释", selected:true})).toBeInTheDocument();
  expect(requests).toHaveLength(2);
});

it("打开保存弹窗后切换档案会立即撤销旧命盘的保存草稿", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  const top = screen.getByTestId("topbar-actions");
  await waitFor(() => expect(within(top).getByRole("button", {name: "保存"})).toBeEnabled());
  fireEvent.click(within(top).getByRole("button", {name: "保存"}));
  expect(await screen.findByRole("dialog", {name: "保存档案"})).toBeInTheDocument();
  act(() => setActiveProfileId("profile-friend"));
  expect(screen.queryByRole("dialog", {name: "保存档案"})).toBeNull();
});

it("同档案本命的自定义参数作为星运参数种子并重新原生排盘", async () => {
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  const custom = result({name:"自定义父盘", params:{date:"1990-01-01", time:"12:00:00", zone:"+08:00",
    latitude:30, longitude:120, gender:"male", cityName:"杭州", hsys:3, zodiacal:1, siderealAyanamsa:"raman"}});
  vi.stubGlobal("fetch", async (url:string) => String(url).endsWith("/charts/calculate")
    ? Response.json(custom) : Response.json([]));
  render(<App />);
  fireEvent.click(screen.getByRole("button", {name:"开始排盘"}));
  await screen.findAllByText("自定义父盘");
  act(() => {window.history.pushState(null, "", "/#chart/direction"); window.dispatchEvent(new PopStateEvent("popstate"));});
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload).toMatchObject({name:"自定义父盘", fullAstrology:true,
    params:{hsys:3, zodiacal:1, siderealAyanamsa:"raman"}});
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:"保存"})).toBeDisabled();
});

it("从临时本命盘进入星运时沿用该盘生辰，切换档案后不再复用临时盘", async () => {
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (!String(url).endsWith("/charts/calculate")) return Response.json([]);
    const payload = JSON.parse(String(init?.body));
    return Response.json(result(payload));
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", {name:"新命盘"}));
  fireEvent.change(screen.getByLabelText("出生日期"), {target:{value:"2001-02-03"}});
  fireEvent.change(screen.getByLabelText("出生时间"), {target:{value:"04:05"}});
  fireEvent.click(screen.getByText("手动时空参数"));
  fireEvent.change(screen.getByLabelText("纬度"), {target:{value:"-33.8688"}});
  fireEvent.change(screen.getByLabelText("经度"), {target:{value:"151.2093"}});
  fireEvent.click(screen.getByRole("button", {name:"开始排盘"}));
  await waitFor(() => expect(window.history.state?.xuanyu?.viewId).toBeTruthy());
  fireEvent.click(screen.getByRole("button", {name:"导航：切换技法与页面"}));
  fireEvent.click(await screen.findByRole("button", {name:/^星运/}));
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params).toMatchObject({date:"2001-02-03", time:"04:05:00",
    latitude:-33.8688, longitude:151.2093});

  await switchProfile("好友-坤造");
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload).toMatchObject({name:"好友-坤造", params:{date:"1998-08-18", latitude:31.23, longitude:121.47}});
  await complete(0);
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:"保存"})).toBeDisabled();
  await complete(1);
  await waitFor(() => expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:"保存"})).toBeEnabled());
}, 20000);

it("从最近研习恢复临时盘，返回时归焦，继续进入星运仍使用该盘", async () => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => String(url).endsWith("/charts/calculate")
    ? Response.json(result(JSON.parse(String(init?.body)))) : Response.json([]));
  render(<App />);
  fireEvent.click(screen.getByRole("button", { name: "新命盘" }));
  fireEvent.change(screen.getByLabelText("出生日期"), { target: { value: "2001-02-03" } });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await waitFor(() => expect(window.history.state?.xuanyu?.viewId).toBeTruthy());
  act(() => { window.history.pushState(null, "", "/#home"); window.dispatchEvent(new PopStateEvent("popstate")); });
  fireEvent.click(await screen.findByRole("tab", { name: /实盘/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "浑天观象" }));
  const recent = await screen.findByRole("button", { name: /^继续/ });
  fireEvent.click(recent);
  await waitFor(() => expect(location.hash).toMatch(/^#chart/));
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toBe("#home"));
  fireEvent.click(await screen.findByRole("tab", { name: /实盘/ }));
  fireEvent.click(await screen.findByRole("tab", { name: "浑天观象" }));
  const restoredRecent = await screen.findByRole("button", { name: /^继续/ });
  fireEvent.click(restoredRecent);
  fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
  fireEvent.click(await screen.findByRole("button", { name: /^星运/ }));
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params.date).toBe("2001-02-03");
}, 20000);

it("临时星运来源在刷新后恢复，重新选择当前档案后不会复活", async () => {
  sessionStorage.clear();
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => String(url).endsWith("/charts/calculate")
    ? Response.json(result(JSON.parse(String(init?.body)))) : Response.json([]));
  const first = render(<App />);
  fireEvent.click(screen.getByRole("button", {name:"新命盘"}));
  fireEvent.change(screen.getByLabelText("出生日期"), {target:{value:"2001-02-03"}});
  fireEvent.click(screen.getByText("手动时空参数"));
  fireEvent.change(screen.getByLabelText("纬度"), {target:{value:"0"}});
  fireEvent.change(screen.getByLabelText("经度"), {target:{value:"0"}});
  fireEvent.click(screen.getByRole("button", {name:"开始排盘"}));
  await waitFor(() => expect(window.history.state?.xuanyu?.viewId).toBeTruthy());
  fireEvent.click(screen.getByRole("button", {name:"导航：切换技法与页面"}));
  fireEvent.click(await screen.findByRole("button", {name:/^星运/}));
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params).toMatchObject({date:"2001-02-03", latitude:0, longitude:0});
  first.unmount();
  const refreshed = render(<App />);
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.params).toMatchObject({date:"2001-02-03", latitude:0, longitude:0});
  fireEvent.click(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:/切换档案/}));
  const drawer = await screen.findByRole("dialog", { name: "切换档案" });
  fireEvent.click(within(drawer).getByRole("button", { name: "管理档案" }));
  const modal = await screen.findByRole("dialog", {name:/档案管理/});
  fireEvent.click(within(modal).getByText("我的命盘").closest('[role="listitem"]')!);
  await waitFor(() => expect(requests).toHaveLength(3));
  expect(requests[2].payload.params).toMatchObject({date:"1990-01-01", latitude:30, longitude:120});
  expect(window.history.state?.xuanyu?.viewId).toBeUndefined();
  refreshed.unmount();
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(4));
  expect(requests[3].payload.params).toMatchObject({date:"1990-01-01", latitude:30, longitude:120});
}, 20000);

it("临时星运来源丢失时不回退到当前档案，用户可重新选择档案", async () => {
  sessionStorage.clear();
  window.history.replaceState({xuanyu:{page:"chart", step:"result", mode:"direction", menu:"direction", viewId:"missing-temporary"}}, "", "/#chart/direction");
  render(<App />);
  expect(await screen.findByRole("alert", {name:"临时星运来源不可用"})).toHaveTextContent(/请选择档案/);
  expect(requests).toHaveLength(0);
  fireEvent.click(screen.getByRole("button", {name:"重新选择档案"}));
  const modal = screen.getByRole("dialog", {name:/档案管理/});
  fireEvent.click(within(modal).getByText("我的命盘").closest('[role="listitem"]')!);
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params).toMatchObject({date:"1990-01-01", latitude:30, longitude:120});
  expect(window.history.state?.xuanyu?.viewId).toBeUndefined();
}, 20000);

it("从星运进入的 AI 页刷新后来源丢失时，不使用其他档案", async () => {
  sessionStorage.clear();
  window.history.replaceState({xuanyu:{page:"ai", step:"result", mode:"direction", menu:"direction", viewId:"missing-temporary"},
    aiUsesDirectionSource:true}, "", "/#ai");
  render(<App />);
  expect(await screen.findByRole("alert", {name:"临时星运来源不可用"})).toHaveTextContent(/请选择档案/);
  expect(requests).toHaveLength(0);
  expect(screen.queryByTestId("ai-chart")).toBeNull();
  fireEvent.click(screen.getByRole("button", {name:"重新选择档案"}));
  const modal = screen.getByRole("dialog", {name:/档案管理/});
  fireEvent.click(within(modal).getByText("我的命盘").closest('[role="listitem"]')!);
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params).toMatchObject({date:"1990-01-01", latitude:30, longitude:120});
}, 20000);

it("历史记录指向丢失的临时来源时，丢弃进行中的旧星运结果", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  act(() => {
    const next = {page:"chart", step:"result", mode:"direction", menu:"direction", viewId:"missing-temporary"};
    window.history.pushState({xuanyu:next}, "", "/#chart/direction");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(await screen.findByRole("alert", {name:"临时星运来源不可用"})).toBeVisible();
  await complete(0);
  expect(requests).toHaveLength(1);
  expect(within(screen.getByTestId("topbar-actions")).getByRole("button", {name:"保存"})).toBeDisabled();
}, 20000);

it("结果页修改地点后进入星运时采用重排后的地点", async () => {
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => String(url).endsWith("/charts/calculate")
    ? Response.json(result(JSON.parse(String(init?.body)))) : Response.json([]));
  render(<App />);
  fireEvent.click(screen.getByRole("button", {name:"开始排盘"}));
  await waitFor(() => expect(window.history.state?.xuanyu?.viewId).toBeTruthy());
  fireEvent.click(await screen.findByRole("button", { name: "命盘参数" }, { timeout: 10000 }));
  fireEvent.click(await screen.findByRole("button", {name:"选择地点"}, { timeout: 10000 }));
  const picker = within(screen.getByRole("dialog", {name:"经纬度查找"}));
  fireEvent.change(picker.getByLabelText("手输经度"), {target:{value:"151.2093"}});
  fireEvent.change(picker.getByLabelText("手输纬度"), {target:{value:"-33.8688"}});
  fireEvent.click(picker.getByRole("button", {name:"应用"}));
  fireEvent.click(picker.getByRole("button", {name:"确定"}));
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.params).toMatchObject({latitude:-33.8688, longitude:151.2093});
  await complete(0);
  fireEvent.click(screen.getByRole("button", { name: "完成" }));
  fireEvent.click(screen.getByRole("button", {name:"导航：切换技法与页面"}));
  fireEvent.click(await screen.findByRole("button", {name:/^星运/}));
  await waitFor(() => expect(requests).toHaveLength(2));
  expect(requests[1].payload.params).toMatchObject({latitude:-33.8688, longitude:151.2093});
}, 20000);

it("首次进入星运不会继承另一同生辰档案的旧父盘", async () => {
  const first = DEFAULT_PROFILES[0];
  const second = {...first, id:"same-birth-other", name:"同生辰新档案"};
  localStorage.setItem("xuanyu.user_profiles", JSON.stringify([first, second]));
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  const old = result({name:"旧档案自定义父盘", params:{date:first.date, time:first.time, zone:first.zone,
    latitude:first.latitude, longitude:first.longitude, gender:first.gender, cityName:first.cityName, hsys:3, zodiacal:0}});
  let count = 0;
  let finishParent!: (response: Response) => void;
  vi.stubGlobal("fetch", async (url:string) => {
    if (!String(url).endsWith("/charts/calculate")) return Response.json([]);
    if (++count === 1) return Response.json(old);
    return new Promise<Response>((resolve) => {finishParent = resolve;});
  });
  render(<App />);
  fireEvent.click(screen.getByRole("button", {name:"开始排盘"}));
  await screen.findAllByText("旧档案自定义父盘");
  act(() => setActiveProfileId(second.id));
  await waitFor(() => expect(count).toBe(2));
  act(() => {window.history.pushState(null, "", "/#chart/direction"); window.dispatchEvent(new PopStateEvent("popstate"));});
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload.name).toBe(second.name);
  expect(requests[0].payload.params.hsys).not.toBe(3);
  await complete(0);
  await act(async () => {finishParent(Response.json(old)); await Promise.resolve();});
  expect(location.hash).toContain("#chart/direction");
  expect(within(screen.getByTestId("topbar-actions")).getByText(second.name)).toBeVisible();
});

it.each([
  { label: "十进制度", lon: "116.4", lat: "-39.9", longitude: 116.4, latitude: -39.9 },
  { label: "方向度分秒", lon: "116e24:15", lat: "39s54:30", longitude: 116 + 24 / 60 + 15 / 3600, latitude: -(39 + 54 / 60 + 30 / 3600) },
])("手动重新排盘保存当前来源：$label", async ({lon, lat, longitude, latitude}) => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  const top = screen.getByTestId("topbar-actions");
  await waitFor(() => expect(within(top).getByRole("button", {name:"保存"})).toBeEnabled());
  const actions = ["保存", "问 AI", "AI 导出", "AI 导出更多格式"]
    .map(name => within(top).getByRole("button", {name}));
  fireEvent.click(screen.getByRole("button", {name:"星运工具（移动）"}));
  fireEvent.click(screen.getByRole("button", {name:"设定本命基准"}));
  fireEvent.change(screen.getByPlaceholderText("经度：116.4 或 116e24"), {target:{value:lon}});
  fireEvent.change(screen.getByPlaceholderText("纬度：39.9 或 39n54"), {target:{value:lat}});
  fireEvent.click(screen.getByRole("button", {name:"重排并保存基准盘"}));
  await waitFor(() => expect(requests).toHaveLength(2));
  for (const action of actions) {
    expect(action).toBeInTheDocument();
    expect(action).toBeDisabled();
  }
  await complete(1);
  await waitFor(() => expect(within(top).getByRole("button", {name:"保存"})).toBeEnabled());
  expect(within(top).getByRole("button", {name:"问 AI"})).toBeEnabled();
  fireEvent.click(within(top).getByRole("button", {name:"保存"}));
  fireEvent.click(await screen.findByRole("button", {name:"保存到本地"}));
  await screen.findByText(/本地已保存/);
  const records = await archiveRepository.listLocal();
  const saved = await archiveRepository.getLocal(records[0].id);
  expect(saved?.chart?.params).toMatchObject({lon, lat});
  expect(saved?.chart?.params.longitude).toBeCloseTo(longitude, 8);
  expect(saved?.chart?.params.latitude).toBeCloseTo(latitude, 8);
  expect(saved?.chart?.calculationId).toBeTruthy();
  fireEvent.click(screen.getByRole("button", {name:"关闭保存"}));
  await waitFor(() => expect(screen.queryByRole("dialog", {name:"保存档案"})).toBeNull());
  fireEvent.click(within(top).getByRole("button", {name:"问 AI"}));
  await screen.findByTestId("ai-chart");
  expect(aiMount.chart?.calculationId).toBe(saved?.chart?.calculationId);
});

it("星运推运顶栏隐藏无效的新命盘按钮，问 AI 沿用当前星运盘且来回跳转不重复排盘", async () => {
  render(<App />);
  await waitFor(() => expect(requests).toHaveLength(1));
  await complete(0);
  const top = screen.getByTestId("topbar-actions");
  await waitFor(() => expect(within(top).getByRole("button", {name:"问 AI"})).toBeEnabled());
  expect(within(top).queryByRole("button", {name:"新命盘"})).toBeNull();
  expect(within(top).queryByRole("button", {name:"改生辰"})).toBeNull();
  fireEvent.click(within(top).getByRole("button", {name:"问 AI"}));
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("我的命盘");
  const calculationId = aiMount.chart?.calculationId;
  expect(calculationId).toBeTruthy();
  act(() => window.history.back());
  await waitFor(() => expect(location.hash).toContain("#chart/direction"));
  act(() => window.history.forward());
  expect(await screen.findByTestId("ai-chart")).toHaveTextContent("我的命盘");
  expect(aiMount.chart?.calculationId).toBe(calculationId);
  expect(requests).toHaveLength(1);
});

it("默认主限法的单项导出包含当前命盘的判读快照", async () => {
  const writeText = vi.fn(async (_text: string) => {});
  const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
  try {
    render(<App />);
    await waitFor(() => expect(requests).toHaveLength(1));
    await complete(0);
    const top = screen.getByTestId("topbar-actions");
    await waitFor(() => expect(within(top).getByRole("button", {name:"问 AI"})).toBeEnabled(), { timeout: 10000 });
    fireEvent.click(within(top).getByRole("button", {name:"问 AI"}));
    await screen.findByTestId("ai-chart");
    act(() => saveTechniqueSnapshot("primarydirect", "当前主限法判读", {
      sourceSignature: sourceSignature(aiMount.chart),
    }));
    fireEvent.click(within(top).getByRole("button", {name:"AI 导出更多格式"}));
    fireEvent.click(screen.getByRole("menuitem", {name:/复制判读文本/}));
    await waitFor(() => expect(writeText).toHaveBeenCalled());
    const text = writeText.mock.calls.at(-1)![0] as string;
    expect(text).toContain("当前主限法判读");
  } finally {
    if (previous) Object.defineProperty(navigator, "clipboard", previous);
    else Reflect.deleteProperty(navigator, "clipboard");
  }
});


it("占星快捷法达选中对应子技法，并把当前临时本命带入星运", async () => {
  sessionStorage.setItem("xuanyu.direction.currentTab", "solarreturn");
  window.history.replaceState(null, "", "/#chart/input/astrochart");
  const temporary = result({ name: "快捷入口临时盘", params: { date: "1984-02-03", time: "12:00:00", zone: "+08:00",
    latitude: 30, longitude: 120, gender: "male", cityName: "杭州" } });
  vi.stubGlobal("fetch", async (url: string) => String(url).endsWith("/charts/calculate")
    ? Response.json(temporary) : Response.json([]));
  render(<App />);
  fireEvent.change(screen.getByLabelText("出生日期"), { target: { value: "1984-02-03" } });
  fireEvent.click(screen.getByRole("button", { name: "开始排盘" }));
  await screen.findByRole("region", { name: "星盘主舞台" }, { timeout: 10000 });
  fireEvent.click(screen.getByRole("button", { name: "导航：切换技法与页面" }));
  fireEvent.click(await screen.findByRole("button", { name: /^星运/ }));
  await waitFor(() => expect(location.hash).toBe("#chart/direction"));
  await waitFor(() => expect(requests).toHaveLength(1));
  expect(requests[0].payload).toMatchObject({ name: "快捷入口临时盘", params: { date: "1984-02-03" } });
  await complete(0);
  fireEvent.click(await screen.findByRole("tab", { name: "法达星限" }));
  expect(await screen.findByRole("tab", { name: "法达星限", selected: true })).toBeInTheDocument();
  expect(sessionStorage.getItem("xuanyu.direction.currentTab")).toBe("firdaria");
}, 20000);
