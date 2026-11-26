import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { GuiceBoard } from "../src/renderers/mundane/GuiceBoard";
import { FeiGongBoard } from "../src/renderers/mundane/FeiGongBoard";
import { XiaoChengTuPanel } from "../src/renderers/XiaoChengTuPanel";
import { TechniqueQuickFunctionsProvider } from "../src/components/result/TechniqueQuickFunctions";
import { invokeCnyibuNativeResult } from "../src/renderers/cnyibuNativeRpc";
import { calculateChartNative } from "../src/platform/tauriBridge";
import { buildJu, resolveQiZhi } from "../src/platform/feigong/feigongJu.js";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({ invokeCnyibuNativeResult: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn().mockResolvedValue({
  result: { liureng: { nongli: { monthInt: 12, dayInt: 5 }, fourColumns: {
    year: { ganzi: "己巳" }, month: { ganzi: "丙子" }, day: { ganzi: "丙寅" }, time: { ganzi: "甲午" },
  } } },
}) }));
vi.mock("../src/renderers/liuyao/LiuYaoTimePlace", () => ({
  liuyaoCoordinate: (value: unknown) => typeof value === "number" ? value : undefined,
  LiuYaoTimePlace: ({ value, onChange, label }: any) => <div>占时时地<button type="button" aria-label={`${label}测试调整时地`}
    onClick={() => onChange({ ...value, time: "13:00:00" })}>调整时地</button></div>,
}));

const chart = (kind: string) => ({ kind, id: `mobile-${kind}`, name: `手机${kind}`, calculatedAt: "2026-01-01",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 } }) as any;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  vi.mocked(invokeCnyibuNativeResult).mockImplementation(async (_endpoint, payload: any) => {
    if (payload.method === "qiGua") return { name: "乾为天", dongYao: 2, fa: "baoshu" };
    if (payload.method === "buildGuicePan") return {
      gua: payload.args[0].gua, bianName: "天风姤", bian: { ben: { lines: [1, 1, 1, 1, 1, 1] }, hu: {} },
      yan: { value: 12, siwei: [] }, duan: {}, ying: {}, lishi: {},
    };
    if (payload.method === "resolveQiZhi") return resolveQiZhi(payload.args[0]);
    if (payload.method === "buildJu") return buildJu(payload.args[0]);
    if (payload.method.includes("Snapshot")) return "真实盘面快照";
    throw Error(`Unexpected method: ${payload.method}`);
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.clearAllMocks(); });

it("轨策手机可按报数起卦，保留参数和判读页签", async () => {
  render(<GuiceBoard chart={chart("guice")} />);
  expect(screen.getByRole("main", { name: "轨策盘面" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "皇极轨策参数" }));
  let settings = screen.getByRole("dialog", { name: "皇极轨策参数" });
  chooseSelectValue("起卦法", "baoshu");
  fireEvent.change(within(settings).getByLabelText("所报之数"), { target: { value: "3,2" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "起卦" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "起卦" }));
  await waitFor(() => expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/guice-complete-native", expect.objectContaining({
    method: "qiGua", args: ["baoshu", expect.objectContaining({ nums: [3, 2] })],
  }), expect.anything()));
  await waitFor(() => expect(screen.getByRole("main", { name: "轨策盘面" })).toHaveTextContent("乾为天"));
  expect(screen.getByRole("region", { name: "轨策盘面放大查看" })).toContainElement(screen.getByRole("main", { name: "轨策盘面" }));
  fireEvent.click(screen.getByRole("button", { name: "皇极轨策参数" }));
  settings = screen.getByRole("dialog", { name: "皇极轨策参数" });
  expect(within(settings).getByLabelText("所报之数")).toHaveValue("3,2");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "皇极轨策判读" }));
  let details = screen.getByRole("dialog", { name: "皇极轨策判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "演数" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "皇极轨策判读" }));
  details = screen.getByRole("dialog", { name: "皇极轨策判读" });
  expect(within(details).getByRole("tab", { name: "演数" })).toHaveAttribute("aria-selected", "true");
});

it("小成图手机以盘面为先，参数和判读抽屉保留输入与页签", () => {
  render(<TechniqueQuickFunctionsProvider kind="xiaochengtu" onSave={vi.fn()} onLoad={vi.fn()} onOpenAi={vi.fn()}>
    <XiaoChengTuPanel chart={chart("xiaochengtu")} />
  </TechniqueQuickFunctionsProvider>);
  const quickActions = screen.getByRole("group", { name: "小成图快捷功能" });
  expect(within(quickActions).queryByRole("button", { name: /^起卦$/ })).toBeNull();
  expect(within(quickActions).getByRole("button", { name: "载入" })).toBeVisible();
  expect(screen.getByRole("main", { name: "小成图盘面" })).toHaveTextContent("未起卦");
  expect(screen.queryByRole("table", { name: "小成图九宫盘" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "小成图参数" }));
  let settings = screen.getByRole("dialog", { name: "小成图参数" });
  fireEvent.change(within(settings).getByRole("combobox", { name: "起卦法" }), { target: { value: "number" } });
  fireEvent.change(within(settings).getByLabelText("上数"), { target: { value: "3" } });
  fireEvent.change(within(settings).getByLabelText("下数"), { target: { value: "2" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "起卦" }));
  const board = screen.getByRole("main", { name: "小成图盘面" });
  expect(within(board).getByRole("table", { name: "小成图九宫盘" }).querySelectorAll("tbody td")).toHaveLength(9);
  expect(within(board).getByRole("group", { name: "本卦 山地剥 之 山地剥" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "小成图参数" }));
  settings = screen.getByRole("dialog", { name: "小成图参数" });
  expect(within(settings).getByLabelText("上数")).toHaveValue(3);
  expect(within(settings).getByLabelText("下数")).toHaveValue(2);
  fireEvent.change(within(settings).getByLabelText("问事"), { target: { value: "工作" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "小成图判读" }));
  let details = screen.getByRole("dialog", { name: "小成图判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "四象" }));
  expect(within(details).getByRole("tabpanel")).toHaveTextContent("本卦山地剥");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "小成图判读" }));
  details = screen.getByRole("dialog", { name: "小成图判读" });
  expect(within(details).getByRole("tab", { name: "四象" })).toHaveAttribute("aria-selected", "true");
});

it("小成图桌面使用共享三栏，左侧参数、中央盘面和右侧判读各自占位", () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<XiaoChengTuPanel chart={chart("xiaochengtu")} />);
  const workbench = screen.getByLabelText("小成图工作台");
  expect(workbench).toHaveAttribute("data-workbench-columns", "standard");
  expect(workbench).toHaveAttribute("data-workbench-height", "fill");
  expect(Array.from(workbench.children)).toEqual([
    screen.getByRole("complementary", { name: "小成图设置" }),
    screen.getByRole("main", { name: "小成图盘面" }),
    screen.getByRole("complementary", { name: "推演判读" }),
  ]);
  expect(within(workbench).getByRole("tablist", { name: "推演判读分目" })).toBeVisible();
});

it("飞宫按占时定局等待日干支和时支，准备完成后一次定局", async () => {
  let finish!: (result: unknown) => void;
  vi.mocked(calculateChartNative).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render(<FeiGongBoard chart={chart("feigong")} />);
  const cast = screen.getByRole("button", { name: "定局" });
  expect(cast).toBeDisabled();
  await act(async () => finish({ result: { liureng: { fourColumns: { day: { ganzi: "丙寅" }, time: { ganzi: "甲午" } } } } }));
  expect(cast).toBeEnabled();
  fireEvent.click(cast);
  expect(await screen.findByRole("img", { name: /飞宫同心盘 起支午/ })).toBeVisible();
});

it("飞宫手动起支和手动日干支在历法失败时仍按新时地重排", async () => {
  render(<FeiGongBoard chart={{ ...chart("feigong"), id: "manual-calendar-failure" }} />);
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  let settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  chooseSelectValue("飞宫起支", "manualZhi");
  chooseSelectValue("飞宫指定起支", "卯");
  chooseSelectValue("飞宫日干支", "manual");
  chooseSelectValue("飞宫手动日干", "庚");
  chooseSelectValue("飞宫手动日支", "申");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "定局" }));
  expect(await screen.findByRole("img", { name: /飞宫同心盘 起支卯/ })).toBeVisible();

  vi.mocked(invokeCnyibuNativeResult).mockClear();
  vi.mocked(calculateChartNative).mockRejectedValueOnce(Error("历法暂不可用"));
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "飞宫测试调整时地" }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/feigong-original-native", expect.objectContaining({
    method: "buildJu", args: [expect.objectContaining({ zhi: "卯", dayGan: "庚", dayZhi: "申" })],
  }), expect.anything()));
  expect(await screen.findByRole("img", { name: /飞宫同心盘 起支卯/ })).toBeVisible();
  expect(screen.queryByText("历法暂不可用")).toBeNull();
});

it("飞宫选支但日干支随盘时，修改时地后继续等待对应历法", async () => {
  render(<FeiGongBoard chart={{ ...chart("feigong"), id: "auto-day-calendar-wait" }} />);
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  let settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  chooseSelectValue("飞宫起支", "manualZhi");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "定局" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "定局" }));
  expect(await screen.findByRole("img", { name: /飞宫同心盘 起支子/ })).toBeVisible();
  let finish!: (result: unknown) => void;
  vi.mocked(calculateChartNative).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  vi.mocked(invokeCnyibuNativeResult).mockClear();
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  fireEvent.click(within(settings).getByRole("button", { name: "飞宫测试调整时地" }));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  expect(screen.queryByRole("img", { name: /飞宫同心盘/ })).toBeNull();
  expect(vi.mocked(invokeCnyibuNativeResult).mock.calls.some(([, payload]: any) => payload.method === "buildJu")).toBe(false);
  await act(async () => finish({ result: { liureng: { fourColumns: { day: { ganzi: "丁卯" }, time: { ganzi: "乙未" } } } } }));
  expect(await screen.findByRole("img", { name: /飞宫同心盘 起支子/ })).toBeVisible();
  expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/feigong-original-native", expect.objectContaining({
    method: "buildJu", args: [expect.objectContaining({ zhi: "子", dayGan: "丁", dayZhi: "卯" })],
  }), expect.anything());
});

it("飞宫手机显示无效数提示，使用实际参数定局并保留判读", async () => {
  render(<FeiGongBoard chart={chart("feigong")} />);
  expect(screen.getByRole("main", { name: "飞宫盘面" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  let settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  chooseSelectValue("飞宫起支", "manualNum");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "定局" })).toBeEnabled());
  fireEvent.click(screen.getByRole("button", { name: "定局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("大于零的整数");
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门参数" }));
  settings = screen.getByRole("dialog", { name: "飞宫小奇门参数" });
  fireEvent.change(within(settings).getByLabelText("飞宫数取"), { target: { value: "7" } });
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "定局" }));
  await waitFor(() => expect(invokeCnyibuNativeResult).toHaveBeenCalledWith("cnyibu/feigong-original-native", expect.objectContaining({
    method: "resolveQiZhi", args: [expect.objectContaining({ mode: "manualNum", num: 7 })],
  }), expect.anything()));
  await waitFor(() => expect(screen.getByRole("img", { name: /飞宫同心盘 起支午/ })).toBeVisible());
  expect(screen.getByRole("region", { name: "飞宫盘面放大查看" })).toContainElement(screen.getByRole("main", { name: "飞宫盘面" }));
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门判读" }));
  let details = screen.getByRole("dialog", { name: "飞宫小奇门判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "宫面" }));
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "飞宫小奇门判读" }));
  details = screen.getByRole("dialog", { name: "飞宫小奇门判读" });
  expect(within(details).getByRole("tab", { name: "宫面" })).toHaveAttribute("aria-selected", "true");
});
