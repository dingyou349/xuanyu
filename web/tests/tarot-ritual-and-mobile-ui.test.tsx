import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption, openSelect } from "./helpers/select";
import { QUICK_ASK_EVENT } from "../src/ai/quickAskBridge";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotNativeBoard } from "../src/renderers/tarot/TarotNativeBoard";
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { STARQUE_SPREADS, nativeEndpoint } from "../src/renderers/tarot/starqueNativeContract";

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetStudioPreferencesForTest();
  vi.unstubAllGlobals();
});

describe("塔罗移动端与指令轨工作台", () => {
  beforeEach(() => {
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    bridge.invoke.mockReset().mockImplementation((_endpoint, request) => ({
      ResultCode: 0,
      Result: {
        reading: {
          deckId: request.deckId, spreadType: request.spreadType, seed: request.seed,
          draws: Array.from({ length: STARQUE_SPREADS[request.spreadType]?.count || 3 }, (_, i) => ({
            cardId: i, isReversed: false, position: { i: i + 1, label: `牌位${i + 1}` },
            card: { id: i, sid: `card${i}`, name_cn: `测试牌${i + 1}`, name_en: `Card ${i + 1}`, arcana: "major", number: i, keywords: ["原生"] },
          })),
          summary: { majors: 3, courts: 0, reversed: 0 },
        },
        reportPreview: "[牌阵综览]\n测试报告", completeCoreReportAvailable: true,
      },
    }));
  });

  it("手机先显示牌阵，参数可修改并保留原生抽牌与存取入口", async () => {
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "塔罗抽牌与牌阵设置" })).toBeNull();
    const sheet = screen.getByRole("dialog", { name: "塔罗" });
    expect(sheet).toHaveAttribute("data-snap-point", "74px");
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(within(sheet).getByRole("button", { name: /保存/ })).toBeVisible();
    expect(within(sheet).getByRole("button", { name: /载入/ })).toBeVisible();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "逆位" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ settings: expect.objectContaining({ reversals: false }) })));
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(screen.getByRole("button", { name: /^抽牌$/ }));
    await waitFor(() => expect(bridge.invoke.mock.calls.length).toBeGreaterThanOrEqual(3));
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    expect(within(sheet).getByRole("checkbox", { name: "逆位" })).not.toBeChecked();
  });

  it("手机判读保留页签，并能从当前牌直接打开牌义", async () => {
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
    const firstCard = await screen.findByRole("button", { name: /查看牌位1牌位：测试牌1/ });
    const sheet = screen.getByRole("dialog", { name: "塔罗" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "判读" }));
    fireEvent.click(within(sheet).getByRole("tab", { name: "今日一牌" }));
    expect(within(sheet).getByTestId("tarot-daily-card")).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    expect(within(sheet).getByRole("tab", { name: "今日一牌" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    fireEvent.click(firstCard);
    const cardDetail = await screen.findByRole("dialog", { name: "单卡全景详情" });
    fireEvent.click(within(cardDetail).getByRole("button", { name: "在透镜中查看此牌" }));
    expect(sheet).toHaveAttribute("data-snap-point", "0.5");
    expect(within(sheet).getByRole("tab", { name: "逐牌精读" })).toHaveAttribute("aria-selected", "true");
  });

  it("选择牌阵前可看见张数并搜索，特殊抽牌方式显示真实提示", async () => {
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
    const sheet = screen.getByRole("dialog", { name: "塔罗" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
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
    const sheet = screen.getByRole("dialog", { name: "塔罗" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    chooseSelectOption("牌阵模式", "凯尔特十字");
    expect(screen.getByLabelText("所选牌阵说明")).toHaveTextContent("10 张");
    fireEvent.click(screen.getByText("查看牌位说明"));
    expect(screen.getByText(/笼罩此事的整体氛围与影响/)).toBeVisible();
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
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
    const [, x, y, scale] = /translate(?:3d)?\(([-\d.]+)px, ([-\d.]+)px(?:, [-\d.]+px)?\) scale\(([\d.]+)\)/.exec(board.style.transform)!;
    expect(Number(scale)).toBeCloseTo(Math.exp(0.54));
    expect(Number(x)).toBeCloseTo(90 * (Number(scale) - 1));
    expect(Number(y)).toBeCloseTo(90 * (Number(scale) - 1));
    fireEvent.pointerDown(card, { pointerId: 1, button: 0, isPrimary: true, clientX: 100, clientY: 80 });
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 800, clientY: 800 });
    expect(viewport).toHaveAttribute("data-dragging");
    const hardLimitX = (290 * Number(scale) - 300) / 2 + 4;
    expect(Number(/translate(?:3d)?\(([-\d.]+)px/.exec(board.style.transform)?.[1])).toBeGreaterThan(hardLimitX);
    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 800, clientY: 800 });
    expect(Number(/translate(?:3d)?\(([-\d.]+)px/.exec(board.style.transform)?.[1])).toBeCloseTo(hardLimitX);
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
    const sheet = screen.getByRole("dialog", { name: "塔罗" });
    fireEvent.click(within(sheet).getByRole("button", { name: "展开半屏" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "参数" }));
    chooseSelectOption("牌阵模式", "凯尔特十字");
    fireEvent.click(within(sheet).getByRole("button", { name: "收起到底部摘要" }));
    const group = await screen.findByRole("radiogroup", { name: "牌阵布局" });
    const radios = within(group).getAllByRole("radio");
    const selected = within(group).getByRole("radio", { checked: true });
    const next = radios[(radios.indexOf(selected) + 1) % radios.length]!;
    selected.focus();
    fireEvent.keyDown(selected, { key: "ArrowRight" });
    await waitFor(() => expect(next).toHaveFocus());
    expect(next).toBeChecked();
  });

  it("手机支持切换单牌横滑精览，桌面/中屏统一使用顶部控制轨切换简明与专业模式", async () => {
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
    await waitFor(() => expect(screen.getByRole("button", { name: /查看牌位1牌位：测试牌1/ })).toBeVisible());
    fireEvent.click(screen.getByRole("radio", { name: "单牌横滑" }));
    expect(screen.getByRole("region", { name: "单牌横滑精览" })).toBeVisible();
  });

  it("桌面与中屏通过统一指令轨切换模式、打开可视选阵器并键盘切换已抽牌位", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "1990-01-01", time: "12:00:00" } } as any} />);
    const modeGroup = screen.getByRole("radiogroup", { name: "塔罗体验模式" });
    const plain = within(modeGroup).getByRole("radio", { name: /简明/ });
    const pro = within(modeGroup).getByRole("radio", { name: /专业/ });
    expect(plain).toBeChecked();
    fireEvent.click(pro);
    expect(pro).toBeChecked();
    const positions = await screen.findByRole("radiogroup", { name: "已抽牌位快速切换" });
    const current = within(positions).getByRole("radio", { checked: true });
    const next = within(positions).getAllByRole("radio")[1];
    current.focus();
    fireEvent.keyDown(current, { key: "ArrowRight" });
    await waitFor(() => expect(next).toHaveFocus());
    expect(next).toBeChecked();
    expect(screen.getByRole("button", { name: /查看牌位2牌位：测试牌2/ })).toHaveAttribute("aria-current", "true");
  });
});

describe("塔罗沉浸占卜仪式与双模式旗舰工作台", () => {
  function makeDeckResponse(request: any) {
    const spread = STARQUE_SPREADS[request.spreadType];
    const count = spread?.count || 3;
    const draws = Array.from({ length: count }, (_, idx) => ({
      cardId: idx, isReversed: idx === 1,
      position: { i: idx + 1, label: spread?.positions?.[idx]?.label || `牌位${idx + 1}`, meaning: spread?.positions?.[idx]?.meaning || `位置释义${idx + 1}` },
      dignity: idx === 0 ? { strength: "相生强化" } : undefined,
      card: {
        id: idx, sid: idx === 0 ? "the_magician" : idx === 1 ? "wands_01" : "cups_02",
        name_cn: idx === 0 ? "魔术师" : idx === 1 ? "权杖王牌" : "圣杯二",
        name_en: idx === 0 ? "The Magician" : idx === 1 ? "Ace of Wands" : "Two of Cups",
        arcana: idx === 0 ? "major" : "minor", suit: idx === 0 ? undefined : idx === 1 ? "wands" : "cups",
        number: idx === 0 ? 1 : idx === 1 ? 1 : 2, element: idx === 0 ? "air" : idx === 1 ? "fire" : "water",
        hebrew: idx === 0 ? "Beth" : undefined, symbol: idx === 0 ? "Ⅰ" : "✦",
        keywords_upright: [`正位核心${idx + 1}`, "洞察"], keywords_reversed: [`逆位提醒${idx + 1}`, "内省"],
        meaningsManual: { up: `逐牌正位精解${idx + 1}`, rev: `逐牌逆位精解${idx + 1}` },
      },
    }));
    const endpoint = nativeEndpoint(request.deckId);
    const flag = endpoint === "tarot/complete-core-reading" ? "completeCoreReportAvailable" : endpoint === "tarot/oracle36-full-report" ? "completeOracle36ReportAvailable" : "completeHistoricalReportAvailable";
    return {
      ResultCode: 0,
      Result: {
        reading: {
          deckId: request.deckId, spreadType: request.spreadType, seed: request.seed, draws,
          summary: { total: count, majors: 1, courts: 0, reversed: 1, domElementCn: "火", elemCount: { fire: 1, water: 1, air: 1, earth: 0 } },
          verdict: { label: "偏吉推进", note: "行动与灵感并进" },
        },
        reportPreview: "[牌阵综览]\n原生测试报告", [flag]: true,
      },
    };
  }

  beforeEach(() => {
    localStorage.clear();
    resetStudioPreferencesForTest();
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(prefers-reduced-motion: reduce)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    bridge.invoke.mockReset().mockImplementation(async (_endpoint: string, request: any) => makeDeckResponse(request));
  });

  it("默认进入简明问牌模式：隐藏左侧术语栏、呈现能量仪表盘、单牌精判与快捷 AI 追问", async () => {
    const askSpy = vi.fn();
    window.addEventListener(QUICK_ASK_EVENT, askSpy as EventListener);
    try {
      render(<TarotSpreadBoard />);
      await waitFor(() => expect(screen.getByTestId("tarot-plain-deck")).toBeVisible());
      expect(screen.queryByRole("complementary", { name: "塔罗抽牌与牌阵设置" })).toBeNull();
      expect(screen.getByRole("tab", { name: "直断总览" })).toHaveAttribute("aria-selected", "true");
      expect(screen.getByRole("tab", { name: "逐牌精读" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "牌阵脉络" })).toBeVisible();
      expect(screen.getByRole("tab", { name: "今日一牌" })).toBeVisible();
      await waitFor(() => expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("偏吉推进"));
      expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("1 张 (33%)");
      expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("2 正 / 1 逆");
      const secondCard = await screen.findByRole("button", { name: /查看.*牌位：权杖王牌（逆位）/ });
      fireEvent.click(secondCard);
      const inspector = screen.getByTestId("tarot-card-inspector");
      expect(inspector).toHaveTextContent(/权杖一|权杖王牌/);
      expect(inspector).toHaveTextContent("逆位");
      fireEvent.click(within(inspector).getByRole("button", { name: /问 AI 此牌/ }));
      expect(askSpy).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener(QUICK_ASK_EVENT, askSpy as EventListener);
    }
  });

  it("全仪式扇形摸牌闭环：全宽暗夜仪式台 → 设问洗牌 → 亲选 3 张 → 生成确定性 pick 种子交 Rust → 逐张 3D 翻牌与一键全翻", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /新占问/ }));
    const ritual = screen.getByTestId("tarot-ritual-stage");
    expect(ritual).toBeVisible();
    expect(screen.queryByTestId("tarot-plain-deck")).toBeNull();
    fireEvent.change(within(ritual).getByLabelText("仪式占问主题"), { target: { value: "这次新项目是否顺利落地？" } });
    fireEvent.click(within(ritual).getByRole("button", { name: /开始洗牌/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /完成洗牌/ }));
    fireEvent.click(within(ritual).getByRole("button", { name: /顺手一刀切开/ }));
    const fanRegion = await within(ritual).findByRole("region", { name: "弧形塔罗摸牌扇面" });
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 3 张牌" }));
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 12 张牌" }));
    fireEvent.click(within(fanRegion).getByRole("button", { name: "抽取扇面第 19 张牌" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    const ritualReq = bridge.invoke.mock.calls[1][1];
    expect(ritualReq.seed).toMatch(/^pick:03-12-19\|/);
    expect(ritualReq.settings.question).toBe("这次新项目是否顺利落地？");
    const faceDownButtons = await screen.findAllByRole("button", { name: /^翻开.*牌背$/ });
    expect(faceDownButtons).toHaveLength(3);
    expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("请轻触牌桌上的牌背逐张揭牌");
    expect(screen.getByTestId("tarot-plain-deck")).not.toHaveTextContent("圣杯二");
    fireEvent.click(faceDownButtons[0]);
    expect(await screen.findByRole("button", { name: /查看.*牌位：魔术师（正位）/ })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /一键全翻 \(2\)/ }));
    expect(await screen.findByRole("button", { name: /查看.*牌位：圣杯二（正位）/ })).toBeVisible();
    expect(screen.queryByRole("button", { name: /^翻开.*牌背$/ })).toBeNull();
    expect(screen.getByTestId("tarot-plain-deck")).toHaveTextContent("偏吉推进");
  });

  it("可视化牌组与牌阵选择器可筛选 71 阵与 14 牌系，切托特牌系渲染矢量烫金神秘学卡面", async () => {
    const { container } = render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: /三张.*3张/ }));
    const dialog = await screen.findByRole("dialog", { name: "选择塔罗牌阵与牌系" });
    fireEvent.change(within(dialog).getByLabelText("搜索牌阵或牌系"), { target: { value: "凯尔特十字" } });
    fireEvent.click(within(dialog).getByRole("button", { name: /凯尔特十字.*10 张/ }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ spreadType: "celtic" })));
    fireEvent.click(screen.getByRole("button", { name: /凯尔特十字.*10张/ }));
    const dialog2 = await screen.findByRole("dialog", { name: "选择塔罗牌阵与牌系" });
    fireEvent.click(within(dialog2).getByRole("tab", { name: /选择牌系/ }));
    expect(dialog2.querySelectorAll(".tarot-deck-thumb").length).toBe(14);
    expect(within(dialog2).getAllByText("历史馆藏真画").length).toBeGreaterThanOrEqual(8);
    expect(within(dialog2).getAllByText("公版典籍皮肤").length).toBe(2);
    expect(within(dialog2).getAllByText("流派精绘艺术").length).toBe(2);
    fireEvent.click(within(dialog2).getByRole("button", { name: /Thoth|透特/i }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ deckId: "thoth" })));
    await waitFor(() => expect(container.querySelectorAll(".tarot-vector-thoth").length).toBeGreaterThan(0));
  });

  it("专业研阵模式支持尊位微标、全屏观阵与钉住左侧参数栏", async () => {
    const { container } = render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("radio", { name: "专业研阵" }));
    expect(screen.getByRole("tab", { name: "定局" })).toBeVisible();
    expect(screen.getByRole("tab", { name: "生命牌" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: /三张.*3张/ }));
    const dialog = await screen.findByRole("dialog", { name: "选择塔罗牌阵与牌系" });
    fireEvent.click(within(dialog).getByRole("tab", { name: /选择牌系/ }));
    fireEvent.click(within(dialog).getByRole("button", { name: /Thoth|透特/i }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ deckId: "thoth" })));
    fireEvent.click(screen.getByRole("button", { name: "固定参数栏" }));
    expect(await screen.findByRole("checkbox", { name: "元素尊位" })).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "尊位微标" }));
    await waitFor(() => expect(container.querySelector(".tarot-card-dignity-badge")).toHaveTextContent("相生强化"));
    fireEvent.click(screen.getByRole("button", { name: "全屏观阵" }));
    expect(screen.queryByRole("complementary", { name: "牌阵研算透镜" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "全屏观阵" }));
    expect(screen.getByRole("complementary", { name: "牌阵研算透镜" })).toBeVisible();
  });
});
