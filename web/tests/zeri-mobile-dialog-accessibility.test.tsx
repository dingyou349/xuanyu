import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SanshiZeriWorkspace } from "../src/renderers/zeri/SanshiZeriWorkspace";
import { QizhengZeriWorkspace } from "../src/renderers/zeri/QizhengZeriWorkspace";
import { IndiaZeriWorkspace } from "../src/renderers/zeri/IndiaZeriWorkspace";
import { QimenZeriWorkspace } from "../src/renderers/zeri/QimenZeriWorkspace";
import { BaziZeriWorkspace } from "../src/renderers/zeri/BaziZeriWorkspace";
import { ZiweiZeriWorkspace } from "../src/renderers/zeri/ZiweiZeriWorkspace";
import { TaiyiZeriWorkspace } from "../src/renderers/zeri/TaiyiZeriWorkspace";
import { HuangliZeriWorkspace } from "../src/renderers/zeri/HuangliZeriWorkspace";

vi.mock("../src/renderers/QiMenNinePalaceBoard", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { QiMenNinePalaceBoard: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="遁甲" className="test-workbench" settings={sidebarExtra} stage={<div>奇门盘</div>} details={<div>判读</div>} /> };
});
vi.mock("../src/components/result/BaZiResultSection", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { BaZiResultSection: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="八字" className="test-workbench" settings={sidebarExtra} stage={<div>八字盘</div>} details={<div>判读</div>} /> };
});
vi.mock("../src/components/result/ZiWeiStudio", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { ZiWeiStudio: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="紫微" className="test-workbench" settings={sidebarExtra} stage={<div>紫微盘</div>} details={<div>判读</div>} /> };
});

vi.mock("../src/renderers/sanshi/SanShiUnitedPanel", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { SanShiUnitedPanel: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="三式择日" className="test-workbench" settings={sidebarExtra} stage={<div>三式盘</div>} details={<div>判读</div>} /> };
});
vi.mock("../src/renderers/qizheng/QiZhengStudio", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { QiZhengStudio: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="七政" className="test-workbench" settings={sidebarExtra} stage={<div>七政盘</div>} details={<div>判读</div>} /> };
});
vi.mock("../src/renderers/vedic/VedicStudio", async () => {
  const { ResponsiveWorkbench } = await import("../src/components/workbench/ResponsiveWorkbench");
  return { VedicStudio: ({ sidebarExtra }: any) => <ResponsiveWorkbench title="印占" className="test-workbench" settings={sidebarExtra} stage={<div>印度盘</div>} details={<div>判读</div>} /> };
});
vi.mock("../src/renderers/zeri/SanshiZeriPanel", () => ({ SanshiZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/QizhengZeriPanel", () => ({ QizhengZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/IndiaZeriSearch", () => ({ IndiaZeriSearch: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/QimenZeriPanel", () => ({ QimenZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/BaziZeriPanel", () => ({ BaziZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/ZiweiZeriPanel", () => ({ ZiweiZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/renderers/zeri/TaiyiZeriPanel", () => ({ TaiyiZeriPanel: () => <button>测试找局表单</button> }));
vi.mock("../src/api", async importOriginal => ({ ...await importOriginal<typeof import("../src/api")>(), publicApi: vi.fn().mockResolvedValue({}) }));

const chart = { params: { zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试" } };
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it.each([
  ["三式", "三式择日", <SanshiZeriWorkspace chart={chart} />],
  ["七政", "七政", <QizhengZeriWorkspace chart={chart} />],
  ["印度", "印占", <IndiaZeriWorkspace chart={chart} />],
  ["奇门", "遁甲", <QimenZeriWorkspace chart={chart} />],
  ["八字", "八字", <BaziZeriWorkspace chart={chart} />],
  ["紫微", "紫微", <ZiweiZeriWorkspace chart={chart} />],
  ["太乙", "太乙择日", <TaiyiZeriWorkspace chart={chart} />],
])("%s 手机参数中的找局弹窗可访问并能返回", async (name, settingsTitle, workspace) => {
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(workspace);
  fireEvent.click(screen.getByRole("button", { name: `${settingsTitle}参数` }));
  const settings = screen.getByRole("dialog", { name: `${settingsTitle}参数` });
  const trigger = within(settings).getByRole("button", { name: `${name}择日…` });
  trigger.focus();
  fireEvent.click(trigger);
  const search = await screen.findByRole("dialog", { name: new RegExp(`^${name}择日·(择时|找局)工作台$`) });
  expect(search.closest("[data-base-ui-portal]")?.parentElement).toBe(settings.closest("[data-base-ui-portal]"));
  expect(within(search).getByRole("button", { name: "测试找局表单" })).toBeVisible();
  fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.getByRole("dialog", { name: `${settingsTitle}参数` })).toBeVisible());
  await waitFor(() => expect(trigger).toHaveFocus());
});

it("黄历找局日卡逐层响应 Escape，并将焦点还给对应入口", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-20T04:00:00Z"));
  vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<HuangliZeriWorkspace chart={chart} />);

  const grid = screen.getByRole("grid", { name: "老黄历月历" });
  const selectedDate = within(grid).getByRole("gridcell", { name: "2026-11-10" });
  fireEvent.click(selectedDate);
  const settingsTrigger = screen.getByRole("button", { name: "黄历择日参数" });
  settingsTrigger.focus();
  fireEvent.click(settingsTrigger);
  const settings = screen.getByRole("dialog", { name: "黄历择日参数" });
  const searchTrigger = within(settings).getByRole("button", { name: "黄历择日…" });
  searchTrigger.focus();
  fireEvent.click(searchTrigger);

  const search = await screen.findByRole("dialog", { name: "黄历择日·择吉工作台" });
  fireEvent.click(within(search).getByRole("button", { name: "本月" }));
  fireEvent.click(within(search).getByRole("button", { name: "找局" }));
  const dayTrigger = await within(search).findByRole("button", { name: "查看 2026-11-20 日卡" });
  dayTrigger.focus();
  fireEvent.click(dayTrigger);

  const day = await screen.findByRole("dialog", { name: "2026-11-20 ~ 2026-11-21 · 日课" });
  expect(day.closest("[data-base-ui-portal]")?.parentElement).toBe(search.closest("[data-base-ui-portal]"));
  expect(within(day).getByText(/2026-11-20 · 星期/)).toBeVisible();
  expect(within(day).getByRole("table", { name: "时辰吉凶" })).toBeVisible();
  await waitFor(() => expect(day.contains(document.activeElement)).toBe(true));

  fireEvent.keyDown(document.activeElement!, { key: "Escape" });
  await waitFor(() => expect(dayTrigger).toHaveFocus());
  expect(day).not.toBeInTheDocument();
  expect(search).toBeVisible();
  fireEvent.keyDown(dayTrigger, { key: "Escape" });
  await waitFor(() => expect(searchTrigger).toHaveFocus());
  expect(settings).toBeVisible();
  fireEvent.keyDown(searchTrigger, { key: "Escape" });
  await waitFor(() => expect(settingsTrigger).toHaveFocus());
  expect(selectedDate).toHaveAttribute("aria-selected", "true");
});
