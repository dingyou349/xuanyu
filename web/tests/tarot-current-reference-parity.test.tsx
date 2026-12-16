import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";

const bridge = vi.hoisted(() => ({ invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => true,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { TarotDailyCard } from "../src/renderers/tarot/TarotDailyCard";
import { buildDailyCourse } from "../src/renderers/tarot/tarotDaily";
import { cardMeaning } from "../src/renderers/tarot/engine/cardSchema.js";
import { CORE78 } from "../src/renderers/tarot/decks/core78.js";
import { DAILY_LOG_KEY } from "../src/renderers/tarot/engine/dailyCourse.js";
import { STARQUE_DECKS, STARQUE_SPREADS, sourceDeck } from "../src/renderers/tarot/starqueNativeContract";
import { STARQUE_ARCHIVE_KEY, compareNativeTarotArchive, parseNativeTarotArchive } from "../src/renderers/tarot/starqueNativeArchive";
import { STARQUE_PREFS_KEY } from "../src/renderers/tarot/starqueUiPrefs";
import { StarqueMeanings, StarqueOpening, StarqueSpecialDraws } from "../src/renderers/tarot/StarqueNativeInsights";
import { TarotCardsStage } from "../src/renderers/tarot/TarotCardsStage";
import { fitTarotGeometry, fitTarotGrid } from "../src/renderers/tarot/tarotSpreadLayout";
import { collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";

function response(endpoint: string, request: any) {
  const count = STARQUE_SPREADS[request.spreadType].count;
  const reading = {
    deckId: request.deckId, spreadType: request.spreadType, seed: request.seed,
    settings: request.settings,
    draws: Array.from({ length: count }, (_, index) => ({
      cardId: index, isReversed: false, position: { i: index + 1, label: `牌位${index + 1}` },
      card: { id: index, sid: `card${index}`, name_cn: `牌${index}`, arcana: "major", number: index },
    })),
  };
  const flags: Record<string, string> = {
    "tarot/complete-core-reading": "completeCoreReportAvailable",
    "tarot/bota-full-report": "completeBotaReportAvailable",
    "tarot/etteilla-full-report": "completeEtteillaReportAvailable",
    "tarot/historical-full-report": "completeHistoricalReportAvailable",
    "tarot/oracle36-full-report": "completeOracle36ReportAvailable",
    "tarot/oracle52-full-report": "completeOracle52ReportAvailable",
  };
  return { ResultCode: 0, Result: { reading, reportPreview: "[牌阵综览]\n报告", [flags[endpoint]]: true } };
}

beforeEach(() => {
  localStorage.clear();
  writeStudioViewMode("tarot", "pro");
  writeStudioPinnedSidebar("tarot", true);
  bridge.invoke.mockReset().mockImplementation(response);
});

describe("塔罗与当前参考端的输入行为", () => {
  it.each([
    ["NotAllowedError", true],
    ["AbortError", false],
  ])("系统分享返回 %s 时浏览器下载为 %s", async (errorName, shouldDownload) => {
    const previousShare = Object.getOwnPropertyDescriptor(navigator, "share");
    const previousCanShare = Object.getOwnPropertyDescriptor(navigator, "canShare");
    const previousCreate = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
    const previousRevoke = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");
    const share = vi.fn().mockRejectedValue(new DOMException("Permission denied", errorName));
    const create = vi.fn(() => "blob:tarot-report");
    const revoke = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    Object.defineProperty(navigator, "share", { configurable: true, value: share });
    Object.defineProperty(navigator, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: create });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: revoke });
    try {
      render(<TarotSpreadBoard />);
      await screen.findByRole("textbox", { name: "完整报告" });
      fireEvent.click(screen.getByRole("button", { name: "导出 TXT" }));
      await waitFor(() => expect(share).toHaveBeenCalledOnce());
      if (shouldDownload) {
        await waitFor(() => expect(click).toHaveBeenCalledOnce());
        expect(create).toHaveBeenCalledWith(expect.any(Blob));
        expect(revoke).toHaveBeenCalledWith("blob:tarot-report");
        expect(screen.queryByText("Permission denied")).not.toBeInTheDocument();
      } else {
        expect(click).not.toHaveBeenCalled();
        expect(create).not.toHaveBeenCalled();
      }
    } finally {
      click.mockRestore();
      for (const [target, key, descriptor] of [
        [navigator, "share", previousShare], [navigator, "canShare", previousCanShare],
        [URL, "createObjectURL", previousCreate], [URL, "revokeObjectURL", previousRevoke],
      ] as const) {
        if (descriptor) Object.defineProperty(target, key, descriptor);
        else Reflect.deleteProperty(target, key);
      }
    }
  });

  it("总览展示原生报告的完整综合断语", async () => {
    bridge.invoke.mockImplementation((endpoint: string, request: any) => {
      const value = response(endpoint, request);
      value.Result.reportPreview = "[牌阵综览]\n报告\n[综合断语]\n花色:权杖1 圣杯0 宝剑1 钱币0；极性:阳2 阴0→主动出击期";
      return value;
    });
    render(<TarotSpreadBoard />);
    const summary = await screen.findByRole("region", { name: "综合断语" });
    expect(within(summary).getByText("花色:权杖1 圣杯0 宝剑1 钱币0")).toBeInTheDocument();
    expect(within(summary).getByText("极性:阳2 阴0→主动出击期")).toBeInTheDocument();
  });

  it("特殊牌位的宫廷牌使用当前牌组名称", () => {
    const card = CORE78.find((item: any) => item.sid === "wands_king");
    expect(card).toBeDefined();
    const reading = { deckId: "golden_dawn", significator: { card },
      cutCard: { card }, bottomCard: { card },
      draws: [{ position: { label: "核心" }, overlay: { card } }] };
    render(<StarqueSpecialDraws reading={reading} />);
    expect(screen.getByText("指示牌").parentElement).toHaveTextContent("指示牌权杖骑士");
    expect(screen.getAllByText("权杖骑士")).toHaveLength(4);
    expect(screen.queryByText("权杖国王")).not.toBeInTheDocument();
  });

  it("开钥计数链和配对按牌组命名并显示尊位及中心牌", () => {
    const card = (id: string) => CORE78.find((item: any) => item.sid === id);
    const value = { operations: [{ op: 1, name: "四界", pileLabel: "土", pileSize: 3,
      chain: [{ card: card("wands_king") }, { card: card("cups_page") }],
      pairs: [{ a: card("wands_king"), b: card("swords_page"), strength: "强" },
        { a: card("cups_page"), b: null }] }] };
    render(<StarqueOpening value={value} nativeContext={{ deckId: "golden_dawn", seed: "12345",
      sigId: 0, table: "standard", includeBlank: false }} />);
    expect(screen.getByText(/计数链：/)).toHaveTextContent("权杖骑士 → 圣杯公主");
    expect(screen.getByText(/首尾配对：/)).toHaveTextContent("权杖骑士／宝剑公主·强");
    expect(screen.getByText(/首尾配对：/)).toHaveTextContent("圣杯公主(中心)");
  });
  it("首次打开默认真实牌面，并保留用户选择的符号样式", async () => {
    const view = render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    expect(screen.getByRole("radio", { name: "真实牌面" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "简约符号" }));
    expect(screen.getByRole("radio", { name: "简约符号" })).toBeChecked();
    view.unmount();
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    expect(screen.getByRole("radio", { name: "简约符号" })).toBeChecked();
  });
  it.each(STARQUE_DECKS.map(deck => deck.id))(
    "%s 仅显示参考端允许的盘面开关", async deckId => {
      render(<TarotSpreadBoard />);
      await screen.findByRole("textbox", { name: "完整报告" });
      const deck = sourceDeck(deckId);
      if (deckId !== "rws") {
        chooseSelectOption(/流派 \/ 牌组/, `${deck.title} (${deck.count}张)`);
        await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(expect.any(String),
          expect.objectContaining({ deckId })));
        await screen.findByRole("textbox", { name: "完整报告" });
      }
      const visible = (name: string) => Boolean(screen.queryByRole("checkbox", { name }));
      expect(visible("逆位")).toBe(deck.caps.reversals !== false);
      expect(visible("元素尊位")).toBe(Boolean(deck.caps.dignities));
      expect(visible("显示进阶对应")).toBe(Boolean(deck.caps.variant));
      for (const name of ["牌底牌(基调)", "切牌(心态)", "大牌加盖"])
        expect(visible(name), name).toBe(deck.caps.readingMethod === "tarot");
      expect(visible("空白牌(79张)")).toBe(Boolean(deck.caps.blank));
    },
  );
  it.each(["wirth", "egyptian", "visconti", "minchiate"])("%s 牌组显示完整原生报告", async deckId => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const deck = sourceDeck(deckId);
    chooseSelectOption(/流派 \/ 牌组/, `${deck.title} (${deck.count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("tarot/historical-full-report",
      expect.objectContaining({ deckId })));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "完整报告" })).toHaveValue("[牌阵综览]\n报告"));
  });
  it("自动指示牌的星座使用参考端可识别的标识", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    chooseSelectOption("选取方式", "自动");
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    chooseSelectOption("星座", "白羊");
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(3));
    expect(bridge.invoke.mock.calls[2][1].settings.sig).toMatchObject({ mode: "auto", sign: "Aries" });
  });

  it("未选星座时提示无法确定指示牌，清空年龄不等同于零岁", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    chooseSelectOption("选取方式", "自动");
    expect(screen.getByText(/未选星座时.*无法定指示牌/)).toBeInTheDocument();
    chooseSelectOption("星座", "白羊");
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ settings: expect.objectContaining({ sig: expect.objectContaining({ sign: "Aries" }) }) })));
    const age = screen.getByRole("spinbutton", { name: "指示牌年龄" });
    fireEvent.change(age, { target: { value: "" } });
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ settings: expect.objectContaining({ sig: expect.objectContaining({ age: null }) }) })));
    expect(age).toHaveValue(null);
    fireEvent.change(age, { target: { value: "0" } });
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ settings: expect.objectContaining({ sig: expect.objectContaining({ age: 0 }) }) })));
  });

  it("埃蒂拉双指示牌提示男女对应的牌号", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const deck = sourceDeck("etteilla");
    chooseSelectOption(/流派 \/ 牌组/, `${deck.title} (${deck.count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ deckId: "etteilla" })));
    chooseSelectOption("选取方式", "埃蒂拉双指示牌");
    chooseSelectOption("问卜者性别", "女（牌八）");
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ settings: expect.objectContaining({ sig: expect.objectContaining({ mode: "etteilla", gender: "female" }) }) })));
  });

  it("自动指示牌的十二星座选项均传入对应标识，并沿用当前种子", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    chooseSelectOption("选取方式", "自动");
    for (const [label, sign] of [["白羊", "Aries"], ["金牛", "Taurus"], ["双子", "Gemini"],
      ["巨蟹", "Cancer"], ["狮子", "Leo"], ["处女", "Virgo"], ["天秤", "Libra"],
      ["天蝎", "Scorpio"], ["射手", "Sagittarius"], ["摩羯", "Capricorn"],
      ["水瓶", "Aquarius"], ["双鱼", "Pisces"]]) {
      chooseSelectOption("星座", label);
      await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
        expect.objectContaining({ seed, settings: expect.objectContaining({ sig: expect.objectContaining({ sign }) }) })));
    }
    chooseSelectOption("星座", "未选");
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ seed, settings: expect.objectContaining({ sig: expect.objectContaining({ sign: "" }) }) })));
    expect(screen.getByText(/未选星座时.*无法定指示牌/)).toBeInTheDocument();
  });

  it("手动指示牌的十六张宫廷牌均传入对应标识，并沿用当前种子", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    chooseSelectOption("选取方式", "手动");
    for (const [suit, suitLabel] of [["wands", "权杖"], ["cups", "圣杯"],
      ["swords", "宝剑"], ["pentacles", "钱币"]]) {
      for (const [rank, rankLabel] of [["page", "侍从"], ["knight", "骑士"],
        ["queen", "王后"], ["king", "国王"]]) {
        chooseSelectOption("手动宫廷牌", `${suitLabel}${rankLabel}`);
        await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
          expect.objectContaining({ seed, settings: expect.objectContaining({ sig:
            expect.objectContaining({ manualId: `${suit}_${rank}` }) }) })));
      }
    }
  });

  it("定局法使用参考端中文名称并将选择送入计算", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    chooseSelectOption("定局法", "答案锚位");
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String),
      expect.objectContaining({ seed, settings: expect.objectContaining({ verdictMode: "anchor" }) })));
  });

  it.each([true, false])("通过原种子补抽并收起澄清牌，结构化返回为 %s", async (structured) => {
    const clarifierLine = "澄清牌:愚者（0 The Fool） — 补充判读";
    bridge.invoke.mockImplementation((endpoint: string, request: any) => {
      const value = response(endpoint, request);
      if (!request.reportOptions.clarifier) return value;
      return { ...value, Result: { ...value.Result,
        reportPreview: `[定局]\n未定\n${clarifierLine}`,
        ...(structured ? { clarifier: {
          cardId: 3, card: { id: 3 }, name: "愚者（0 The Fool）", meaning: "补充判读",
        } } : {}),
      } };
    });
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    const panel = screen.getByRole("region", { name: "澄清牌" });
    fireEvent.click(within(panel).getByRole("button", { name: "抽一张澄清牌" }));
    expect(await within(panel).findByText("愚者（0 The Fool）", { exact: structured })).toBeVisible();
    expect(panel).toHaveTextContent("补充判读");
    expect(screen.getByRole("textbox", { name: "完整报告" })).toHaveValue(`[定局]\n未定\n${clarifierLine}`);
    expect(collectMountedAiSnapshots().find(item => item.id === "tarot.reading")?.text).toContain(clarifierLine);
    expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
      seed, reportOptions: { clarifier: true },
    }));
    fireEvent.click(within(panel).getByRole("button", { name: "收起澄清牌" }));
    await waitFor(() => expect(within(panel).queryByText(/愚者（0 The Fool）/)).not.toBeInTheDocument());
    expect(collectMountedAiSnapshots().find(item => item.id === "tarot.reading")?.text).not.toContain(clarifierLine);
    expect(bridge.invoke).toHaveBeenLastCalledWith(expect.any(String), expect.objectContaining({
      seed, reportOptions: { clarifier: false },
    }));
  });

  it("定局显示后端判定注解，计时拆成独立可读的结果", async () => {
    bridge.invoke.mockImplementation((endpoint: string, request: any) => {
      const value = response(endpoint, request);
      return { ...value, Result: { ...value.Result,
        reportPreview: "[定局]\nYes/No=MAYBE 未定(答案锚位,score 0)\n计时(花色单位):过去约 3 日 ｜ 未来约 2 周",
        verdict: { label: "MAYBE 未定", score: 0, mode: "anchor", note: "此牌阵无答案锚位" },
        timing: { label: "花色单位", lines: ["过去约 3 日", "未来约 2 周"] },
      } };
    });
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    expect(screen.getByText("此牌阵无答案锚位")).toBeVisible();
    const timing = screen.getByRole("region", { name: "计时结果" });
    expect(within(timing).getByText("未来约 2 周")).toBeVisible();
    expect(timing).toHaveTextContent("一年");
  });

  it("在切换手动种子后显示当前读牌真正使用的种子", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    const currentSeed = screen.getByLabelText("当前种子");
    expect(currentSeed).toHaveAttribute("title", seed);
    chooseSelectOption("种子来源", "手动可复现");
    fireEvent.change(screen.getByRole("textbox", { name: "塔罗手动种子" }), { target: { value: " 测试种子 " } });
    expect(currentSeed).toHaveAttribute("title", seed);
    fireEvent.click(screen.getByRole("button", { name: "重新洗牌" }));
    await waitFor(() => expect(screen.getByLabelText("当前种子").textContent).toBe(" 测试种子 "));
  });

  it("从星阙备份迁移生辰和图像偏好，忽略逐局输入", async () => {
    localStorage.setItem("horosa.tarot.settings.v1", JSON.stringify({ v: 1, values: {
      deckId: "rws", spreadType: "three", seedMode: "birth", artStyle: "image",
      useReversals: false, manualSeed: "private", question: "private",
    } }));
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    expect(bridge.invoke.mock.calls[0][1]).toMatchObject({ settings: { reversals: false, question: "" } });
    expect(JSON.parse(localStorage.getItem(STARQUE_PREFS_KEY)!)).toMatchObject({
      seedMode: "birth", artStyle: "image", savedSettings: { reversals: false },
    });
    expect(localStorage.getItem(STARQUE_PREFS_KEY)).not.toContain("private");
  });

  it("首次打开以完整随机记录抽牌，保存及锁定时保留记录", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    expect(seed).toMatch(/^tr1-[0-9a-f]{2688}$/);
    expect(JSON.parse(localStorage.getItem(STARQUE_PREFS_KEY)!).seedMode).toBe("random");
    fireEvent.click(screen.getByRole("button", { name: "锁定复现" }));
    expect(screen.getByRole("textbox", { name: "塔罗手动种子" })).toHaveValue(seed);
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    expect(JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!).request.seed).toBe(seed);
  });

  it("没有可载入的本机快照时，保留当前读牌和导出", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("button", { name: "载入" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("没有保存过的全系塔罗本机档案");
    expect(screen.getByRole("button", { name: "导出 TXT" })).toBeEnabled();
    expect(screen.getByRole("textbox", { name: "完整报告" })).toHaveValue("[牌阵综览]\n报告");
  });

  it("载入本机快照时恢复存档的牌面样式", async () => {
    const onUpdate = vi.fn();
    render(<TarotSpreadBoard onUpdate={onUpdate} />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("radio", { name: "简约符号" }));
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ cardStyle: "symbol" }));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    fireEvent.click(screen.getByRole("radio", { name: "真实牌面" }));
    fireEvent.click(screen.getByRole("button", { name: "载入" }));
    await waitFor(() => expect(screen.getByRole("radio", { name: "简约符号" })).toBeChecked());
  });

  it("从判读打开任一张牌时，详情从该牌位开始翻阅", async () => {
    render(<TarotSpreadBoard />);
    const lens = screen.getByRole("complementary", { name: "牌阵研算透镜" });
    fireEvent.click(await within(lens).findByRole("button", { name: "牌2" }));
    const drawer = screen.getByRole("dialog", { name: "单卡全景详情" });
    expect(within(drawer).getByRole("navigation", { name: "同牌阵卡牌切换" })).toHaveTextContent("第 3/3 牌");
    fireEvent.click(within(drawer).getByRole("button", { name: /上一牌位/ }));
    expect(within(drawer).getByRole("navigation", { name: "同牌阵卡牌切换" })).toHaveTextContent("第 2/3 牌");
  });

  it("生命牌年份可在重算期间连续输入，且焦点不丢失", async () => {
    const pending: Array<() => void> = [];
    bridge.invoke.mockImplementation((endpoint: string, request: any) => {
      if (!request.settings.birth.year) return response(endpoint, request);
      return new Promise(resolve => pending.push(() => resolve(response(endpoint, request))));
    });
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("tab", { name: "生命牌" }));
    const year = screen.getByRole("spinbutton", { name: "出生年" });
    const panel = screen.getByRole("tabpanel", { name: "生命牌" });
    panel.scrollTop = 80;
    year.focus();
    for (const value of ["2", "20", "200", "2001"]) {
      fireEvent.change(year, { target: { value } });
      expect(screen.getByRole("spinbutton", { name: "出生年" })).toBe(year);
      expect(year).toHaveFocus();
      expect(panel.scrollTop).toBe(80);
    }
    expect(year).toHaveValue(2001);
    expect(screen.getByText("正在更新，当前显示上次结果。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制报告" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出 TXT" })).toBeDisabled();
    await act(async () => { pending.forEach(resolve => resolve()); });
    expect(screen.getByRole("spinbutton", { name: "出生年" })).toHaveValue(2001);
    expect(screen.queryByText("正在更新，当前显示上次结果。")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制报告" })).toBeEnabled();
  });

  it("重算失败后保留可编辑输入并标明旧结果，修正后可恢复", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("tab", { name: "生命牌" }));
    bridge.invoke.mockRejectedValueOnce(new Error("模拟计算失败"));
    fireEvent.change(screen.getByRole("spinbutton", { name: "出生年" }), { target: { value: "2" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("模拟计算失败");
    expect(screen.getByText("更新未完成，当前显示上次结果。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制报告" })).toBeDisabled();
    fireEvent.change(screen.getByRole("spinbutton", { name: "出生年" }), { target: { value: "2001" } });
    await waitFor(() => expect(screen.queryByText("更新未完成，当前显示上次结果。")).not.toBeInTheDocument());
    expect(screen.getByRole("spinbutton", { name: "出生年" })).toHaveValue(2001);
    expect(screen.getByRole("button", { name: "复制报告" })).toBeEnabled();
  });

  it("维斯康蒂的大牌区域序显示参考端方向并使用对应值", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const deck = sourceDeck("visconti");
    chooseSelectOption(/流派 \/ 牌组/, `${deck.title} (${deck.count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/historical-full-report",
      expect.objectContaining({ deckId: "visconti" })));
    chooseSelectOption("Dummett 大牌区域序", "B 东");
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/historical-full-report",
      expect.objectContaining({ deckId: "visconti", settings: expect.objectContaining({ dummettOrder: "B" }) })));
  });

  it("可保存为事盘，同时保留独立的本机快照操作", async () => {
    const saveCase = vi.fn();
    render(<TarotSpreadBoard onSaveCase={saveCase} />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("button", { name: "保存事盘" }));
    expect(saveCase).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "保存快照" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "载入快照" })).toBeEnabled();
  });

  it.each(["birth", "random"] as const)("手动种子不覆盖上次保存的 %s 来源", async (previousMode) => {
    localStorage.setItem(STARQUE_PREFS_KEY, JSON.stringify({
      version: 1, deckId: "rws", spreadId: "three", seedMode: previousMode,
      artStyle: "symbol", geometry: false, savedSettings: {},
    }));
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    chooseSelectOption("种子来源", "手动可复现");
    await waitFor(() => expect(JSON.parse(localStorage.getItem(STARQUE_PREFS_KEY)!).seedMode).toBe(previousMode));
  });

  it("手动模式修改时地保留已抽牌及种子，只更新保存的时地", async () => {
    const chart = { name: "甲", kind: "tarot", params: {
      date: "2003-11-28", time: "16:30:00", zone: "+08:00", latitude: 28, longitude: 121,
    }, result: {} } as any;
    render(<TarotSpreadBoard chart={chart} />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    chooseSelectOption("种子来源", "手动可复现");
    fireEvent.change(screen.getByRole("textbox", { name: "塔罗手动种子" }), { target: { value: "下一次" } });
    fireEvent.doubleClick(screen.getByRole("button", { name: "研算时间" }));
    await act(async () => {
      fireEvent.change(screen.getByRole("textbox", { name: "塔罗快捷时间" }), { target: { value: "20040101120000" } });
    });
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: "完整报告" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    const saved = JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!);
    expect(saved.request.seed).toBe(seed);
    expect(saved.context.castTime).toBe("2004-01-01 12:00:00");
  });

  it.each([
    ["一年", "2024-02-29 12:00:00", "2025-02-28 12:00:00"],
    ["一月", "2024-01-31 12:00:00", "2024-02-29 12:00:00"],
    ["一天", "2024-02-28 12:00:00", "2024-02-29 12:00:00"],
    ["一小时", "2024-02-28 12:00:00", "2024-02-28 13:00:00"],
    ["四分钟", "2024-02-28 12:00:00", "2024-02-28 12:04:00"],
  ])("时间步长 %s 按参考端调整并提交当地时间", async (step, input, expected) => {
    localStorage.setItem(STARQUE_PREFS_KEY, JSON.stringify({
      version: 1, deckId: "rws", spreadId: "three", seedMode: "birth",
      artStyle: "symbol", geometry: false, savedSettings: {},
    }));
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.doubleClick(screen.getByRole("button", { name: "研算时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "塔罗快捷时间" }), { target: { value: input.replace(/\D/g, "") } });
    await waitFor(() => expect(bridge.invoke.mock.calls.at(-1)?.[1].seed).toContain(input.split(" ")[0]));
    chooseSelectOption("塔罗时间步长", step);
    fireEvent.click(screen.getByRole("button", { name: "时间增加" }));
    expect(screen.getByRole("button", { name: "研算时间" })).toHaveTextContent(expected);
    await waitFor(() => expect(bridge.invoke.mock.calls.at(-1)?.[1].seed).toContain(expected.split(" ")[0]));
  });

  it("所问输入期间保留牌阵，失焦后沿原种子重算", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    const input = screen.getByRole("textbox", { name: "塔罗占问主题" });
    await act(async () => { fireEvent.change(input, { target: { value: "此事如何" } }); });
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("textbox", { name: "完整报告" })).toBeInTheDocument();
    fireEvent.blur(input);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(bridge.invoke.mock.calls[1][1]).toMatchObject({ seed, settings: { question: "此事如何" } });
  });
});

describe("历史档案升级", () => {
  it("旧历史牌组档案重算并核对真实抽牌，新报告取自 Rust", () => {
    const request = { deckId: "minchiate", spreadType: "three", seed: "old", settings: {
      ...sourceDeck("minchiate"), question: ""
    }, reportOptions: { clarifier: false } } as any;
    const reading = { deckId: "minchiate", spreadType: "three", seed: "old", draws: [] };
    const archive = parseNativeTarotArchive({ version: 1, savedAt: new Date().toISOString(), request,
      result: { endpoint: "tarot/historical-reading", reportLevel: "native-reading-only", reportPreview: null, reading } });
    const result = { endpoint: "tarot/historical-full-report", reportLevel: "complete-native-report",
      reportPreview: "[牌阵综览]\n新报告", reading: { ...reading, spreadTitle: "三张" }, structured: {} } as any;
    expect(() => compareNativeTarotArchive(archive, result)).not.toThrow();
    expect(() => compareNativeTarotArchive(archive, { ...result, reading: { ...result.reading,
      draws: [{ cardId: 1 }] } })).toThrow("历史记录校验异常，无法打开旧报告");
  });
});

describe("日课与当前参考端", () => {
  it("三镜随当前逆位读法变化", () => {
    const dateStr = "2026-10-17";
    const candidate = Array.from({ length: 100 }, (_, i) => String(i)).find(baseSeed =>
      buildDailyCourse({ dateStr, baseSeed, deckId: "rws", reversals: true })?.isReversed);
    expect(candidate).toBeDefined();
    const draw = buildDailyCourse({ dateStr, baseSeed: candidate, deckId: "rws", reversals: true })!;
    const expected = cardMeaning(draw.card, true, "manual", "blocked");
    expect(expected).not.toBe(draw.mirrors.manual);
    render(<TarotDailyCard today={dateStr} baseSeed={candidate} deckId="rws" reversals reversalMode="blocked" />);
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toHaveTextContent(expected);
  });

  it("历史牌组的非 CORE78 今日牌也可记入日志", () => {
    const dateStr = "2026-10-17";
    const known = new Set((CORE78 as any[]).map(card => card.sid));
    const candidate = Array.from({ length: 200 }, (_, i) => String(i)).find(baseSeed => {
      const course = buildDailyCourse({ dateStr, baseSeed, deckId: "minchiate", reversals: true });
      return course && !known.has(course.card.sid);
    });
    expect(candidate).toBeDefined();
    const course = buildDailyCourse({ dateStr, baseSeed: candidate, deckId: "minchiate", reversals: true })!;
    render(<TarotDailyCard today={dateStr} baseSeed={candidate} deckId="minchiate" reversals />);
    fireEvent.click(screen.getByRole("button", { name: "记入日课" }));
    expect(JSON.parse(localStorage.getItem(DAILY_LOG_KEY)!)).toEqual([
      { d: dateStr, deck: "minchiate", sid: course.card.sid, rev: course.isReversed },
    ]);
    expect(screen.getByRole("button", { name: "今日已记入" })).toBeDisabled();
  });
});

describe("牌阵画布按可用空间完整排布", () => {
  it.each([{ width: 310, height: 360 }, { width: 430, height: 460 }, { width: 620, height: 650 }])(
    "在 $width × $height 内显示所有平铺牌面及矩阵表头", (area) => {
      for (const spread of Object.values(STARQUE_SPREADS)) {
        const matrix = spread.matrix && { columns: spread.matrix.cols, rows: spread.matrix.rowLabels.length,
          columnLabels: Boolean(spread.matrix.colLabels?.length) };
        const grid = fitTarotGrid(area, spread.count, matrix);
        const rows = matrix?.rows ?? Math.ceil(spread.count / grid.columns);
        expect(grid.slotWidth * grid.columns + grid.rowHeader + grid.gap * (grid.columns - (matrix ? 0 : 1)))
          .toBeLessThanOrEqual(area.width);
        expect(grid.slotHeight * rows + grid.colHeader + grid.gap * (rows - (matrix?.columnLabels ? 0 : 1)))
          .toBeLessThanOrEqual(area.height);
        if (!matrix && spread.count <= 3) expect(grid.columns).toBe(spread.count);
      }
    },
  );

  it.each([
    { width: 310, height: 360, crossing: true }, { width: 620, height: 650, crossing: true },
    { width: 310, height: 360, crossing: false }, { width: 620, height: 650, crossing: false },
  ])(
    "几何牌位在 $width × $height 内可见，横置开关为 $crossing 时仅实际横置牌可重叠", (area) => {
      for (const [spreadId, spread] of Object.entries(STARQUE_SPREADS)) {
        const points = spread.positions.flatMap(position => typeof position.x === "number" && typeof position.y === "number"
          ? [{ x: position.x, y: position.y, crossed: area.crossing && position.crossFixed }] : []);
        if (points.length < 4) continue;
        if (spread.fixedCenter) points.push({ x: 0.5, y: 0.5, crossed: false });
        const layout = fitTarotGeometry(area, points, spreadId);
        const bounds = layout.positions.map(point => {
          const x = layout.horizontalInset + point.x * (area.width - 2 * layout.horizontalInset);
          const y = layout.verticalInset + point.y * (layout.boardHeight - 2 * layout.verticalInset);
          const dx = (point.crossed ? layout.slotHeight : layout.slotWidth) / 2;
          const dy = (point.crossed ? layout.slotWidth : layout.slotHeight) / 2;
          return { x, y, crossed: point.crossed, left: x - dx, right: x + dx, top: y - dy, bottom: y + dy };
        });
        bounds.forEach((box, index) => {
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.top).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(area.width);
          expect(box.bottom).toBeLessThanOrEqual(layout.boardHeight);
          for (const other of bounds.slice(index + 1)) {
            if (box.x === other.x && box.y === other.y && (box.crossed || other.crossed)) continue;
            expect(Math.min(box.right, other.right) <= Math.max(box.left, other.left) ||
              Math.min(box.bottom, other.bottom) <= Math.max(box.top, other.top), spread.label).toBe(true);
          }
        });
      }
    },
  );
});

describe("牌面与牌义显示", () => {
  const card = { ...CORE78[1] };
  const draw = { cardId: card.id, card, isReversed: true,
    position: { i: 2, label: "交叉", crossFixed: true } };
  const rows = [{ cardId: card.id, nameCn: "参考名", nameEn: "Reference name",
    meaning: "当前逆位读法——能量受阻", correspondence: "当前对应 · 路径连", overlayMeaning: null }];
  it("牌义表显示后端按当前读法及对应开关生成的值", () => {
    render(<StarqueMeanings draws={[draw]} displayRows={rows} />);
    expect(screen.getByText("当前逆位读法——能量受阻")).toBeInTheDocument();
    expect(screen.getByText("当前对应 · 路径连")).toBeInTheDocument();
  });
  it("牌义页的加盖牌名遵循当前牌组", () => {
    const overlay = { card: { name_cn: "星币三", arcana: "minor", suit: "pentacles", number: 3 }, isReversed: true };
    render(<StarqueMeanings deckId="rws" draws={[{ ...draw, overlay }]} displayRows={rows} />);
    expect(screen.getByText(/盖：钱币三/)).toBeInTheDocument();
    expect(screen.queryByText(/盖：星币三/)).not.toBeInTheDocument();
  });
  it("关闭交叉横置时使用实际抽牌状态与当前牌名", () => {
    const first = { ...draw, cardId: 0, card: CORE78[0], position: { i: 1, label: "现状" } };
    const firstRow = { ...rows[0], cardId: 0 };
    const { container } = render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="rws" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws: [first, draw] }, displayRows: [firstRow, ...rows], deckId: "rws", spreadId: "celtic",
        onUnsupportedOrientation: () => {} }} />);
    expect(container.querySelectorAll(".tarot-card-slot")[1]).not.toHaveClass("is-crossed-slot");
    expect(screen.getByRole("button", { name: "查看交叉牌位：参考名（逆位）" })).toBeVisible();
  });
  it("牌桌只展示牌位、牌面与正逆，解释字段由详情承载", () => {
    const typedDraw = { ...draw, dignity: { strength: "强", notes: "元素相助" } };
    render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="thoth" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws: [typedDraw] }, displayRows: rows, deckId: "thoth", spreadId: "single",
        onUnsupportedOrientation: () => {} }} />);
    const stage = screen.getByRole("main", { name: "牌阵视窗" });
    expect(within(stage).getByRole("button", { name: "查看交叉牌位：参考名（逆位）" })).toBeVisible();
    expect(stage).not.toHaveTextContent("当前逆位读法——能量受阻");
    expect(stage).not.toHaveTextContent("当前对应 · 路径连");
    expect(stage).not.toHaveTextContent("尊位·强");
  });
  it("普通牌阵在牌桌显示已选指示牌并使用牌组名称", () => {
    const sig = CORE78.find((entry: any) => entry.sid === "wands_king")!;
    const { rerender } = render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="thoth" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws: [draw], significator: { card: sig } }, deckId: "thoth", spreadId: "single",
        onUnsupportedOrientation: () => {} }} />);
    expect(screen.getByRole("region", { name: "指示牌" })).toHaveTextContent("权杖骑士");
    rerender(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="thoth" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws: [draw], significator: null }, deckId: "thoth", spreadId: "single",
        onUnsupportedOrientation: () => {} }} />);
    expect(screen.queryByRole("region", { name: "指示牌" })).not.toBeInTheDocument();
  });
  it("因果七杯呈现不入抽的圣杯七图钥，保留七张实际抽牌", () => {
    const draws = CORE78.slice(0, 7).map((entry: any, index: number) => ({
      cardId: entry.id, card: entry, isReversed: false, position: { i: index + 1, label: `牌位${index + 1}` },
    }));
    const { container } = render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="rws" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws }, deckId: "rws", spreadId: "causal7", onUnsupportedOrientation: () => {} }} />);
    const key = screen.getByRole("region", { name: "图钥（不入抽）" });
    expect(key).toHaveTextContent("圣杯七");
    expect(container.querySelectorAll(".tarot-card-select")).toHaveLength(7);
    expect(STARQUE_SPREADS.causal7.fixedCenter).toBe("cups_07");
    fireEvent.click(screen.getByRole("radio", { name: "平铺矩阵" }));
    expect(screen.getByRole("region", { name: "图钥（不入抽）" })).toHaveTextContent("圣杯七");
    expect(container.querySelectorAll(".tarot-card-select")).toHaveLength(7);
  });
  it("首张逆位没有结果时，在牌桌显示原生原因", () => {
    const error = "此占法以「第一张逆位牌」为讯息载体,须先在左栏开启逆位。";
    render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="rws" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { draws: [], firstReversal: { error } }, deckId: "rws", spreadId: "first_reversal",
        onUnsupportedOrientation: () => {} }} />);
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toHaveTextContent(error);
  });
  it("开钥中栏显示指示牌及每次操作的落堆和完整计数链", () => {
    const sig = { ...CORE78[0], name_cn: "指示牌甲", symbol: "甲" };
    const next = { ...CORE78[1], name_cn: "计数牌乙", symbol: "乙" };
    const reading = { deckId: "thoth", spreadType: "opening_of_key", draws: [draw],
      significator: { card: sig }, ook: { operations: [
        { op: 1, name: "四界", pileLabel: "风界", pileSize: 19,
          chain: [{ card: sig, isReversed: false }, { card: next, isReversed: true }] },
        { op: 2, name: "十二宫", pileLabel: "第一宫", pileSize: 6, chain: [] },
      ], op5: { name: "收束", summary: "原生最终结果" } } };
    const { container } = render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="thoth" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading, deckId: "thoth", spreadId: "opening_of_key", onUnsupportedOrientation: () => {} }} />);
    const stage = screen.getByRole("main", { name: "牌阵视窗" });
    expect(stage).toHaveTextContent("指示牌甲");
    expect(stage).toHaveTextContent("四界");
    expect(stage).toHaveTextContent("风界");
    expect(stage).toHaveTextContent("19 张");
    expect(stage).toHaveTextContent("计数牌乙");
    expect(stage).toHaveTextContent("逆位");
    expect(stage).toHaveTextContent("指示牌未落此堆");
    expect(stage).toHaveTextContent("原生最终结果");
    expect(container.querySelector(".tarot-native-card-row")).not.toBeInTheDocument();
  });

  it("开钥缺少指示牌时显示原生错误而非普通单张牌", () => {
    render(<TarotCardsStage spread={[]} selectedIdx={0} setSelectedIdx={() => {}}
      school="thoth" cardStyle="symbol" handleToggleCardOrientation={() => {}}
      native={{ reading: { deckId: "thoth", spreadType: "opening_of_key", draws: [draw],
        ook: { error: "开钥必须选定指示牌" } }, deckId: "thoth", spreadId: "opening_of_key",
        onUnsupportedOrientation: () => {} }} />);
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toHaveTextContent("开钥必须选定指示牌");
  });
});
