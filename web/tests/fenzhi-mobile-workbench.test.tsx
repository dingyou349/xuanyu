import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { FenZhiJieQiBoard } from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { clearJieqiYearCache } from "../src/platform/jieqiYear";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";
import { chooseSelectOption } from "./helpers/select";
import { TechniqueQuickFunctionsProvider } from "../src/components/workbench/TechniqueQuickFunctions";
import { resetStudioPreferencesForTest, writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";

vi.mock("../src/platform/tauriBridge", () => ({
  invokeUniversalBackendRpc: vi.fn(), calculateChartNative: vi.fn(), invokeRustBackend: vi.fn(), isTauri: vi.fn(),
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div><strong>真实星盘</strong><input aria-label="星盘临时选择" defaultValue="初始" /></div> }));
vi.mock("../src/SpaceChart", () => ({ SpaceChart: () => <div>真实三维盘</div> }));
vi.mock("../src/renderers/suzhan/SuZhanPanel", () => ({
  SuZhanPanel: () => <div>节气宿盘</div>,
  SuZhanProInspector: () => <div>宿盘专业资料</div>,
}));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({ onConfirm }: any) => <div role="dialog" aria-label="地点选择"><button onClick={() => onConfirm({ latitude: 30, longitude: 120, zone: "+08:00", city: "测试地点" })}>采用地点</button></div> }));

let media: { matches: boolean; addEventListener: ReturnType<typeof vi.fn>; removeEventListener: ReturnType<typeof vi.fn> };
const viewportListeners = new Set<() => void>();

beforeEach(() => {
  clearJieqiYearCache();
  resetStudioPreferencesForTest();
  vi.resetAllMocks();
  media = { matches: true, addEventListener: vi.fn((_name, callback) => { viewportListeners.add(callback); }), removeEventListener: vi.fn((_name, callback) => { viewportListeners.delete(callback); }) };
  vi.stubGlobal("matchMedia", () => media);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (cmd: string, args: any) => {
    if (cmd === "jieqi/year") {
      return { ResultCode: 0, Result: { jieqi24: referenceYear.rows.map((row) => ({
        ...row, time: `${args.year}${row.time.slice(4)}`,
      })) } } as any;
    }
    if (cmd === "jieqi/season-real-swiss") return { ResultCode: 0, completeOriginalJieqiAvailable: false, Result: {
      nativeSwiss: true, result: { chart: { objects: [], houses: [] } },
      params: { date: `${args.year}-03-20`, time: "12:00:00", zone: args.zone, latitude: args.latitude, longitude: args.longitude },
    } } as any;
    throw new Error(`unexpected ${cmd}`);
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); viewportListeners.clear(); });

it("手机先展示节气并通过底部参数和视图选择真实节气盘", async () => {
  render(<FenZhiJieQiBoard />);
  await screen.findByRole("heading", { name: "春分" });
  expect(screen.getByRole("region", { name: "二十四节气交节时刻与四柱纳音" })).toBeVisible();
  expect(screen.queryByRole("region", { name: "节气时空控制" })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "分至参数" }));
  let settings = screen.getByRole("dialog", { name: "分至参数" });
  fireEvent.change(within(settings).getByLabelText("年份"), { target: { value: "2024" } });
  fireEvent.blur(within(settings).getByLabelText("年份"));
  fireEvent.click(within(settings).getByRole("button", { name: "经纬度选择" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "采用地点" }));
  settings = screen.getByRole("dialog", { name: "分至参数" });
  expect(within(settings).getByText(/120°00′E · 30°00′N/)).toBeVisible();
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));

  fireEvent.click(screen.getByRole("button", { name: "分至视图" }));
  let views = screen.getByRole("dialog", { name: "分至视图" });
  chooseSelectOption("选择节气", "春分");
  fireEvent.click(within(views).getByRole("button", { name: "查看盘面" }));
  await screen.findByText("真实星盘");
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.some(([cmd, args]: any[]) => cmd === "jieqi/season-real-swiss" && args.term === "春分" && args.year === 2024 && args.latitude === 30 && args.longitude === 120)).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "分至视图" }));
  views = screen.getByRole("dialog", { name: "分至视图" });
  expect(within(views).getByRole("combobox", { name: "选择节气" })).toHaveTextContent("春分");
  fireEvent.click(within(views).getByRole("tab", { name: "宿盘" }));
  fireEvent.click(within(views).getByRole("button", { name: "查看盘面" }));
  expect(await screen.findByText("节气宿盘")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "分至视图与资料" }));
  views = screen.getByRole("dialog", { name: "分至视图与资料" });
  fireEvent.click(within(views).getByRole("tab", { name: "总览" }));
  fireEvent.click(within(views).getByRole("button", { name: "查看盘面" }));
  expect(screen.getByRole("region", { name: "二十四节气交节时刻与四柱纳音" })).toBeVisible();
});

it("年份草稿只在失焦或回车时提交，空值不会重排", async () => {
  media.matches = false;
  writeStudioViewMode("fenzhi", "pro");
  writeStudioPinnedSidebar("fenzhi", true);
  render(<FenZhiJieQiBoard />);
  await screen.findByRole("heading", { name: "春分" });
  const year = screen.getByLabelText("年份");
  const initial = new Date().getFullYear();
  const nextYear = initial === 2024 ? 2025 : 2024;
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  fireEvent.focus(year);
  fireEvent.change(year, { target: { value: String(nextYear) } });
  expect(year).toHaveValue(nextYear);
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  fireEvent.keyDown(year, { key: "Enter" });
  await waitFor(() => expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.some(([cmd, args]: any[]) =>
    cmd === "jieqi/year" && args.year === nextYear)).toBe(true));
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  fireEvent.change(year, { target: { value: "" } });
  fireEvent.blur(year);
  expect(year).toHaveValue(nextYear);
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
});

it("年份快捷操作跨越公元前后并可回到公元今年", async () => {
  media.matches = false;
  writeStudioViewMode("fenzhi", "pro");
  writeStudioPinnedSidebar("fenzhi", true);
  render(<TechniqueQuickFunctionsProvider kind="fenzhi"><FenZhiJieQiBoard /></TechniqueQuickFunctionsProvider>);
  const quick = within(screen.getByRole("group", { name: "分至节气快捷功能" }));
  const year = screen.getByLabelText("年份");
  fireEvent.change(year, { target: { value: "1" } });
  fireEvent.blur(year);
  fireEvent.click(quick.getByRole("button", { name: "上一年" }));
  expect(screen.getByRole("combobox", { name: "纪元" })).toHaveAttribute("data-value", "BC");
  expect(year).toHaveValue(1);
  fireEvent.click(quick.getByRole("button", { name: "下一年" }));
  expect(screen.getByRole("combobox", { name: "纪元" })).toHaveAttribute("data-value", "AD");
  expect(year).toHaveValue(1);
  chooseSelectOption("纪元", "公元前");
  fireEvent.change(year, { target: { value: "3" } });
  fireEvent.blur(year);
  fireEvent.click(quick.getByRole("button", { name: "上一年" }));
  expect(year).toHaveValue(4);
  const stageYearControls = within(document.querySelector(".fenzhi-mobile-heading") as HTMLElement);
  fireEvent.click(stageYearControls.getByRole("button", { name: "上一年" }));
  expect(year).toHaveValue(5);
  fireEvent.click(stageYearControls.getByRole("button", { name: "下一年" }));
  expect(year).toHaveValue(4);
  fireEvent.click(screen.getByRole("button", { name: /回今年（/ }));
  expect(screen.getByRole("combobox", { name: "纪元" })).toHaveAttribute("data-value", "AD");
  expect(year).toHaveValue(new Date().getFullYear());
});

it("手机和桌面切换时保留当前盘面实例", async () => {
  const ai = vi.fn();
  render(<TechniqueQuickFunctionsProvider kind="fenzhi" onOpenAi={ai}><FenZhiJieQiBoard /></TechniqueQuickFunctionsProvider>);
  expect(screen.queryByRole("group", {name:"分至节气快捷功能"})).toBeNull();
  await screen.findByRole("heading", { name: "春分" });
  fireEvent.click(screen.getByRole("button", { name: "分至视图" }));
  chooseSelectOption("选择节气", "春分");
  fireEvent.click(within(screen.getByRole("dialog", { name: "分至视图" })).getByRole("button", { name: "查看盘面" }));
  const input = await screen.findByLabelText("星盘临时选择") as HTMLInputElement;
  fireEvent.change(input, { target: { value: "保留" } });
  act(() => { media.matches = false; viewportListeners.forEach(listener => listener()); });
  expect(screen.getByLabelText("星盘临时选择")).toBe(input);
  expect(input.value).toBe("保留");
  expect(screen.getByRole("tab", { name: "星盘" })).toHaveAttribute("aria-selected", "true");
  const workspace = document.querySelector(".fenzhi-workbench")!;
  expect(workspace).toHaveClass("fenzhi-studio-shell");
  expect(workspace.querySelector(".fenzhi-stage-layout")).toBeTruthy();
  expect(workspace.querySelector(".fenzhi-inspector")).toBeTruthy();
  const quick = within(screen.getByRole("group", {name:"分至节气快捷功能"}));
  fireEvent.click(quick.getByRole("button", {name:"宿盘"}));
  expect(await screen.findByText("节气宿盘")).toBeVisible();
  fireEvent.click(quick.getByRole("button", {name:"AI助手"}));
  expect(ai).toHaveBeenCalledOnce();
  fireEvent.click(quick.getByRole("button", {name:"二十四节气"}));
  expect(screen.getByRole("region", {name:"二十四节气交节时刻与四柱纳音"})).toBeVisible();
  fireEvent.click(quick.getByRole("button", {name:"上一年"}));
  await waitFor(() => expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.some(([cmd, args]: any[]) =>
    cmd === "jieqi/year" && args.year === new Date().getFullYear() - 1)).toBe(true));
});
