import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption, openSelect } from "./helpers/select";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotNativeBoard } from "../src/renderers/tarot/TarotNativeBoard";
import { STARQUE_SPREADS } from "../src/renderers/tarot/starqueNativeContract";

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  bridge.invoke.mockReset().mockImplementation((_endpoint, request) => ({
    ResultCode: 0,
    Result: {
      reading: { deckId: request.deckId, spreadType: request.spreadType, seed: request.seed,
        draws: Array.from({ length: STARQUE_SPREADS[request.spreadType]?.count || 3 }, (_, i) => ({
          cardId: i, isReversed: false, position: { i: i + 1, label: `牌位${i + 1}` },
          card: { id: i, sid: `card${i}`, name_cn: `测试牌${i + 1}`, name_en: `Card ${i + 1}`,
            arcana: "major", number: i, keywords: ["原生"] },
        })), summary: { majors: 3, courts: 0, reversed: 0 } },
      reportPreview: "[牌阵综览]\n测试报告", completeCoreReportAvailable: true,
    },
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it("手机先显示牌阵，参数可修改并保留原生抽牌与存取入口", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
  expect(screen.getByRole("main", { name: "牌阵视窗" })).toBeVisible();
  expect(screen.queryByRole("complementary", { name: "塔罗起卦与盘面设置" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "塔罗参数" }));
  const settings = screen.getByRole("dialog", { name: "塔罗参数" });
  expect(within(settings).getByRole("button", { name: /保存/ })).toBeVisible();
  expect(within(settings).getByRole("button", { name: /载入/ })).toBeVisible();
  fireEvent.click(within(settings).getByRole("checkbox", { name: "逆位" }));
  await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading",
    expect.objectContaining({ settings: expect.objectContaining({ reversals: false }) })));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: /^抽牌$/ }));
  await waitFor(() => expect(bridge.invoke.mock.calls.length).toBeGreaterThanOrEqual(3));
  fireEvent.click(screen.getByRole("button", { name: "塔罗参数" }));
  expect(within(screen.getByRole("dialog", { name: "塔罗参数" })).getByRole("checkbox", { name: "逆位" })).not.toBeChecked();
});

it("手机判读保留页签，并能从当前牌直接打开牌义", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  const firstCard = await screen.findByRole("button", { name: /查看牌位1牌位：测试牌1/ });
  fireEvent.click(screen.getByRole("button", { name: "塔罗判读" }));
  let details = screen.getByRole("dialog", { name: "塔罗判读" });
  fireEvent.click(within(details).getByRole("tab", { name: "日课" }));
  expect(within(details).getByTestId("tarot-daily-card")).toBeVisible();
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "塔罗判读" }));
  details = screen.getByRole("dialog", { name: "塔罗判读" });
  expect(within(details).getByRole("tab", { name: "日课" })).toHaveAttribute("aria-selected", "true");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  fireEvent.click(firstCard);
  const cardDetail = await screen.findByRole("dialog", { name: "单卡全景详情" });
  fireEvent.click(within(cardDetail).getByRole("button", { name: "在透镜中查看此牌" }));
  details = screen.getByRole("dialog", { name: "塔罗判读" });
  expect(within(details).getByRole("tab", { name: "牌义" })).toHaveAttribute("aria-selected", "true");
});

it("选择牌阵前可看见张数并搜索，特殊抽牌方式显示真实提示", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
  fireEvent.click(screen.getByRole("button", { name: "塔罗参数" }));
  openSelect("牌阵模式");
  const celtic = screen.getByRole("option", { name: "凯尔特十字" });
  expect(celtic).toHaveTextContent("10 张");
  expect(celtic).toHaveTextContent("牌位：环绕(现状) · 交叉(阻碍) · 上方(目标)");
  expect(celtic).toHaveAccessibleDescription(/10 张.*牌位：环绕\(现状\)/);
  fireEvent.change(screen.getByPlaceholderText("搜索牌阵…"), { target: { value: "10 张" } });
  await waitFor(() => expect(screen.getByRole("option", { name: "凯尔特十字" })).toBeVisible());
  fireEvent.change(screen.getByPlaceholderText("搜索牌阵…"), { target: { value: "单张逆位" } });
  const reversal = await screen.findByRole("option", { name: "单张逆位占卜" });
  expect(reversal).toHaveTextContent("翻至首张逆位");
  fireEvent.click(reversal);
  expect(screen.getByLabelText("所选牌阵说明")).toHaveTextContent("翻至首张逆位");
});

it("手机几何视图在同一画布显示全部牌位，并支持键盘进入", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
  fireEvent.click(screen.getByRole("button", { name: "塔罗参数" }));
  chooseSelectOption("牌阵模式", "凯尔特十字");
  expect(screen.getByLabelText("所选牌阵说明")).toHaveTextContent("10 张");
  fireEvent.click(screen.getByText("查看牌位说明"));
  expect(screen.getByText(/笼罩此事的整体氛围与影响/)).toBeVisible();
  fireEvent.click(within(screen.getByRole("dialog", { name: "塔罗参数" })).getByRole("button", { name: "关闭" }));
  await waitFor(() => expect(screen.getByRole("radio", { name: /几何阵形/ })).toBeVisible());
  fireEvent.click(screen.getByRole("radio", { name: /几何阵形/ }));
  const geometry = screen.getByRole("region", { name: "几何阵形" });
  expect(geometry).toHaveAttribute("tabindex", "0");
  expect(within(geometry).getAllByRole("button", { name: /^查看.*牌位/ })).toHaveLength(10);
});

it("牌阵默认完整显示，支持滚轮缩放和拖动画布，恢复全览后仍可点牌", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  const card = await screen.findByRole("button", { name: /查看牌位1牌位：测试牌1/ });
  const stage = screen.getByRole("main", { name: "牌阵视窗" });
  const viewport = within(stage).getByRole("region", { name: "牌阵画布" });
  const board = viewport.querySelector<HTMLElement>(".tarot-native-card-row")!;
  Object.defineProperties(viewport, { clientWidth: { value: 300 }, clientHeight: { value: 280 } });
  Object.defineProperties(board, { offsetWidth: { value: 290 }, offsetHeight: { value: 270 } });
  vi.spyOn(viewport, "getBoundingClientRect").mockReturnValue(new DOMRect(40, 30, 300, 280));
  expect(viewport).not.toHaveAttribute("data-zoomed");

  fireEvent.wheel(viewport, { deltaY: -180, clientX: 100, clientY: 80 });
  expect(viewport).toHaveAttribute("data-zoomed");
  const [, x, y, scale] = /translate3d\(([\d.]+)px, ([\d.]+)px, 0px\) scale\(([\d.]+)\)/.exec(board.style.transform)!;
  expect(Number(scale)).toBeCloseTo(Math.exp(0.54));
  expect(Number(x)).toBeCloseTo(90 * (Number(scale) - 1));
  expect(Number(y)).toBeCloseTo(90 * (Number(scale) - 1));

  fireEvent.pointerDown(card, { pointerId: 1, button: 0, isPrimary: true, clientX: 100, clientY: 80 });
  fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 800, clientY: 800 });
  expect(viewport).toHaveAttribute("data-dragging");
  expect(Number(/translate3d\(([\d.]+)px/.exec(board.style.transform)?.[1])).toBeCloseTo((290 * Number(scale) - 300) / 2 + 4);
  fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 800, clientY: 800 });
  fireEvent.click(card, { detail: 1 });
  expect(screen.queryByRole("dialog", { name: "单卡全景详情" })).not.toBeInTheDocument();

  const zoomedPosition = board.style.transform;
  fireEvent.pointerDown(card, { pointerId: 2, button: 0, isPrimary: true });
  fireEvent.click(card, { detail: 1 });
  const details = await screen.findByRole("dialog", { name: "单卡全景详情" });
  fireEvent.click(within(details).getByRole("button", { name: "关闭详情面板" }));
  await waitFor(() => expect(card).toHaveFocus());
  expect(board.style.transform).toBe(zoomedPosition);
  fireEvent.click(within(stage).getByRole("button", { name: "恢复牌阵全览" }));
  expect(viewport).not.toHaveAttribute("data-zoomed");
  expect(board.style.transform).toBe("");
  fireEvent.pointerDown(card, { pointerId: 2, button: 0, isPrimary: true });
  fireEvent.click(card, { detail: 1 });
  expect(await screen.findByRole("dialog", { name: "单卡全景详情" })).toBeVisible();
});

it("牌阵布局选择以方向键改变视图并暴露选中状态", async () => {
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
  fireEvent.click(screen.getByRole("button", { name: "塔罗参数" }));
  chooseSelectOption("牌阵模式", "凯尔特十字");
  fireEvent.click(within(screen.getByRole("dialog", { name: "塔罗参数" })).getByRole("button", { name: "关闭" }));
  const group = await screen.findByRole("radiogroup", { name: "牌阵布局" });
  const selected = within(group).getByRole("radio", { checked: true });
  const next = within(group).getAllByRole("radio").find(item => item !== selected)!;
  selected.focus(); fireEvent.keyDown(selected, { key: "ArrowRight" });
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
});

it("中屏视图切换以方向键选择展示模式", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const { container } = render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  const group = screen.getByRole("radiogroup", { name: "塔罗移动端视图切换" });
  const all = within(group).getByRole("radio", { name: /全览/ });
  const cards = within(group).getByRole("radio", { name: /^牌阵/ });
  expect(all).toBeChecked();
  expect(cards).not.toBeChecked();
  all.focus();
  fireEvent.keyDown(all, { key: "ArrowRight" });
  await waitFor(() => expect(cards).toHaveFocus());
  expect(cards).toBeChecked();
  expect(all).not.toBeChecked();
  expect(container.querySelector(".tarot-workspace-grid")).toHaveClass("tarot-mobile-mode-cards");
  fireEvent.click(within(group).getByRole("radio", { name: "牌系设置" }));
  expect(container.querySelector(".tarot-workspace-grid")).toHaveClass("tarot-mobile-mode-settings");
});

it("中屏常用牌阵和已抽牌位支持方向键并更新实际内容", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false,
    addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
  const spreadGroup = await screen.findByRole("radiogroup", { name: "常用牌阵速切" });
  const three = within(spreadGroup).getByRole("radio", { name: "三张流转", checked: true });
  three.focus(); fireEvent.keyDown(three, { key: "ArrowRight" });
  const triangle = within(spreadGroup).getByRole("radio", { name: "马蹄铁" });
  await waitFor(() => expect(triangle).toHaveFocus());
  expect(triangle).toBeChecked();
  await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading",
    expect.objectContaining({ spreadType: "horseshoe" })));
  const positions = await screen.findByRole("radiogroup", { name: "已抽牌位快速切换" });
  const current = within(positions).getByRole("radio", { checked: true });
  const next = within(positions).getAllByRole("radio")[1];
  current.focus(); fireEvent.keyDown(current, { key: "ArrowRight" });
  await waitFor(() => expect(next).toHaveFocus());
  expect(next).toBeChecked();
  expect(screen.getByRole("button", { name: /查看牌位2牌位：测试牌2/ })).toHaveAttribute("aria-current", "true");
});
