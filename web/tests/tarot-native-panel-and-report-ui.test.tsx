import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseOpenOption, chooseSelectOption, openSelect } from "./helpers/select";

const bridge = vi.hoisted(() => ({ isTauri: vi.fn(() => true), invoke: vi.fn() }));
vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotNativeBoard } from "../src/renderers/tarot/TarotNativeBoard";
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { STARQUE_DECKS, STARQUE_SPREADS, nativeEndpoint, originalDefaults, sourceDeck, validateNativeStarqueResult } from "../src/renderers/tarot/starqueNativeContract";
import { STARQUE_ARCHIVE_KEY } from "../src/renderers/tarot/starqueNativeArchive";
import { STARQUE_PREFS_KEY } from "../src/renderers/tarot/starqueUiPrefs";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { removeTechniqueSnapshot, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { resetStudioPreferencesForTest, writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";

afterEach(() => {
  cleanup();
  localStorage.clear();
  __resetAiSnapshots();
  resetStudioPreferencesForTest();
  vi.restoreAllMocks();
});

describe("图2唯一塔罗页面的原有组件原生对齐", () => {
  function useBirthPreference() {
    localStorage.setItem(STARQUE_PREFS_KEY, JSON.stringify({
      version: 1, deckId: "rws", spreadId: "three", seedMode: "birth", artStyle: "symbol", geometry: false, savedSettings: {},
    }));
  }
  function response(endpoint: string, request: any) {
    const count = STARQUE_SPREADS[request.spreadType]?.count || 3;
    const reading = {
      deckId: request.deckId, spreadType: request.spreadType, seed: request.seed,
      draws: Array.from({ length: count }, (_, i) => ({
        cardId: i, isReversed: i === 1, position: { i: i + 1, label: "牌位" + (i + 1) },
        card: { id: i, sid: "card" + i, name_cn: "Rust牌" + i, name_en: "Native Card " + i, arcana: "major", number: i, keywords: ["原生", "测试"] },
      })),
      summary: { majors: count, courts: 0, reversed: 1 },
    };
    if (["tarot/historical-reading", "tarot/continental-reading"].includes(endpoint)) return { ResultCode: 0, Result: reading };
    const key = endpoint === "tarot/complete-core-reading" ? "completeCoreReportAvailable"
      : endpoint === "tarot/etteilla-full-report" ? "completeEtteillaReportAvailable"
      : endpoint === "tarot/historical-full-report" ? "completeHistoricalReportAvailable"
      : endpoint === "tarot/oracle36-full-report" ? "completeOracle36ReportAvailable" : "completeOracle52ReportAvailable";
    return { ResultCode: 0, Result: { reading, reportPreview: "[牌阵综览]\n真实 Rust 报告", [key]: true } };
  }
  function openQuickTime() {
    fireEvent.doubleClick(screen.getByRole("button", { name: "研算时间" }));
    return screen.getByRole("textbox", { name: "塔罗快捷时间" });
  }

  beforeEach(() => {
    bridge.isTauri.mockReturnValue(true);
    bridge.invoke.mockReset().mockImplementation(response);
    localStorage.removeItem(STARQUE_ARCHIVE_KEY);
    localStorage.removeItem(STARQUE_PREFS_KEY);
    removeTechniqueSnapshot("tarot");
    writeStudioViewMode("tarot", "pro");
    writeStudioPinnedSidebar("tarot", true);
  });

  it("keeps sidebar/cards/lens/dock in one page; no Starque second-workspace button", async () => {
    const { container } = render(<TarotSpreadBoard />);
    expect(screen.getByRole("region", { name: "塔罗全真工作台" })).toBeDefined();
    expect(screen.getByRole("complementary", { name: "塔罗抽牌与牌阵设置" })).toBeDefined();
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toBeDefined();
    expect(screen.getByRole("complementary", { name: "牌阵研算透镜" })).toBeDefined();
    expect(screen.getByRole("toolbar", { name: "本地牌阵快照" })).toBeDefined();
    expect(container.querySelector(".tarot-studio-shell")).not.toBeNull();
    expect(container.querySelector(".starque-workspace")).toBeNull();
    expect(screen.queryByRole("button", { name: /星阙全系塔罗/ })).toBeNull();
    await waitFor(() => expect(screen.getAllByText("Rust牌0").length).toBeGreaterThan(0));
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/complete-core-reading", expect.objectContaining({ deckId: "rws", spreadType: "three" }));
  });

  it("all 14 source decks and their capability-filtered spreads use project AppleSelect", async () => {
    render(<TarotSpreadBoard />);
    openSelect(/流派 \/ 牌组/);
    expect(screen.getAllByRole("option")).toHaveLength(STARQUE_DECKS.length);
    chooseOpenOption(`${sourceDeck("lenormand").title} (${sourceDeck("lenormand").count}张)`);
    openSelect("牌阵模式");
    expect(screen.getByRole("option", { name: STARQUE_SPREADS.grand_tableau.label })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: STARQUE_SPREADS.celtic.label })).toBeNull();
    fireEvent.keyDown(screen.getByPlaceholderText("搜索牌阵…"), { key: "Escape" });
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("tarot/oracle36-full-report", expect.objectContaining({ deckId: "lenormand" })));
    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("etteilla").title} (${sourceDeck("etteilla").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("tarot/etteilla-full-report", expect.objectContaining({ deckId: "etteilla" })));
    expect(screen.queryByRole("region", { name: "埃蒂拉塔罗工作区" })).toBeNull();
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toBeDefined();
  });

  it("recomputes with last seed when original Tarot setting changes", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    const seed = bridge.invoke.mock.calls[0][1].seed;
    fireEvent.click(screen.getByRole("checkbox", { name: "逆位" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ seed, settings: expect.objectContaining({ reversals: false }) }));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    chooseSelectOption("定局法", "数字阈值");
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(3));
    expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/complete-core-reading", expect.objectContaining({ seed, settings: expect.objectContaining({ verdictMode: "numeric" }) }));
  });

  it("bottom dock save/load does source verification", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getByRole("textbox", { name: "完整报告" })).toBeDefined());
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    expect(JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!).request.deckId).toBe("rws");
    fireEvent.click(screen.getByRole("button", { name: /载入/ }));
    await waitFor(() => expect(screen.getByText(/按历史原种子、时地和参数核验并恢复/)).toBeDefined());
    expect(bridge.invoke).toHaveBeenCalledTimes(2);
  });

  it("uses original birthday time/latitude/longitude fields in exact seed order", async () => {
    useBirthPreference();
    const chart = { name: "甲", params: { date: "2003-11-28", time: "16:30:00", latitude: 28.6614, longitude: 121.4286 }, result: {} } as any;
    render(<TarotSpreadBoard chart={chart} />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    expect(bridge.invoke.mock.calls[0][1].seed).toBe("甲|2003-11-28|16:30:00|28n39|121e25");
    fireEvent.click(screen.getByRole("button", { name: "塔罗选择地点" }));
    const picker = within(screen.getByRole("dialog", { name: "经纬度查找" }));
    fireEvent.change(picker.getByLabelText("手输纬度"), { target: { value: "29.5" } });
    fireEvent.click(picker.getByRole("button", { name: "应用" }));
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    fireEvent.click(picker.getByRole("button", { name: "确定" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(bridge.invoke.mock.calls[1][1].seed).toBe("甲|2003-11-28|16:30:00|29n30|121e25");
  });

  it("restores old Etteilla chart archive inside the same old page only after Rust verification", async () => {
    const req = { deckId: "etteilla", spreadType: "three", seed: "historical-seed", settings: originalDefaults(sourceDeck("etteilla")), reportOptions: { clarifier: false } };
    const previous = response("tarot/etteilla-full-report", req).Result as any;
    const archive = { version: 1, savedAt: new Date().toISOString(), request: req, result: { reading: previous.reading, reportPreview: previous.reportPreview } };
    render(<TarotSpreadBoard chart={{ result: { tarot: { school: "Etteilla", nativeSnapshot: archive } } } as any} />);
    await waitFor(() => expect(screen.getByText(/已按原抽牌记录核验并恢复/)).toBeDefined());
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/etteilla-full-report", req);
    expect(screen.getByRole("textbox", { name: "完整报告" })).toBeDefined();
    expect(screen.getByRole("main", { name: "牌阵视窗" })).toBeDefined();
    expect(screen.queryByRole("region", { name: "埃蒂拉塔罗工作区" })).toBeNull();
  });

  it("rejects tampered chart archive instead of displaying cached text", async () => {
    const req = { deckId: "rws", spreadType: "three", seed: "tampered-seed", settings: originalDefaults(sourceDeck("rws")), reportOptions: { clarifier: false } };
    const previous = response("tarot/complete-core-reading", req).Result as any;
    const archive = { version: 1, savedAt: new Date().toISOString(), request: req, result: { reading: previous.reading, reportPreview: "篡改的报告", endpoint: "tarot/complete-core-reading", reportLevel: "complete-native-report" } };
    render(<TarotSpreadBoard chart={{ result: { tarot: { school: "rws", nativeSnapshot: archive } } } as any} />);
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("历史记录校验异常，无法打开旧报告"));
    expect(screen.queryByRole("textbox", { name: "完整报告" })).toBeNull();
  });

  it("plain web preview keeps all controls and draws through the local service", async () => {
    bridge.isTauri.mockReturnValue(false);
    render(<TarotSpreadBoard />);
    expect(screen.getByRole("combobox", { name: /流派 \/ 牌组/ })).toBeDefined();
    expect(screen.queryByText(/网页预览不运行本地 Rust/)).toBeNull();
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("tarot/complete-core-reading", expect.objectContaining({ deckId: "rws" })));
    await waitFor(() => expect(screen.getAllByText("Rust牌0").length).toBeGreaterThan(0));
    expect(screen.getByRole("button", { name: /重新洗牌/ }).hasAttribute("disabled")).toBe(false);
  });

  it("historical deck stays on the same page and displays the returned full report", async () => {
    render(<TarotSpreadBoard />);
    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("minchiate").title} (${sourceDeck("minchiate").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith("tarot/historical-full-report", expect.objectContaining({ deckId: "minchiate" })));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "完整报告" })).toHaveValue("[牌阵综览]\n真实 Rust 报告"));
  });

  it("keeps drafts out of the reading, then saves and restores its verified time and place", async () => {
    useBirthPreference();
    let finish!: () => void;
    bridge.invoke.mockImplementationOnce(response).mockImplementationOnce((endpoint, request) => new Promise((resolve) => { finish = () => resolve(response(endpoint, request)); }));
    const chart = { name: "甲", kind: "tarot", params: { date: "2003-11-28", time: "16:30:00", zone: "+08:00", latitude: 28.6614, longitude: 121.4286 }, result: {} } as any;
    const updates = vi.fn();
    render(<TarotSpreadBoard chart={chart} onUpdate={updates} />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const quick = openQuickTime();
    fireEvent.change(quick, { target: { value: "2004010123580" } });
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    expect(resolveTechniqueSnapshot("tarot")?.content).toContain("2003-11-28 16:30:00");
    fireEvent.change(quick, { target: { value: "20040101235800" } });
    expect(screen.queryByRole("textbox", { name: "完整报告" })).toBeNull();
    expect(screen.getByText("正在更新，当前显示上次结果。")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "复制报告" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "导出 TXT" })).toBeDisabled();
    expect(resolveTechniqueSnapshot("tarot")).toBeNull();
    expect(updates).toHaveBeenLastCalledWith(null);
    await act(async () => finish());
    await screen.findByRole("textbox", { name: "完整报告" });
    expect(resolveTechniqueSnapshot("tarot")?.content).toContain("2004-01-01 23:58:00");
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    const saved = JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!);
    expect(saved.context).toMatchObject({ castTime: "2004-01-01 23:58:00", zone: "+08:00", lat: "28.6614", lon: "121.4286" });
    fireEvent.change(openQuickTime(), { target: { value: "20050203120000" } });
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("button", { name: /载入/ }));
    await screen.findByText(/历史原种子、时地和参数/);
    expect(screen.getByRole("button", { name: "研算时间" })).toHaveTextContent("2004-01-01 23:58:00");
    expect(screen.getByText("时区 +08:00")).toBeVisible();
    expect(resolveTechniqueSnapshot("tarot")?.content).toContain("2004-01-01 23:58:00");
  });

  it("rejects invalid dates and ignores late responses from older confirmed moments", async () => {
    useBirthPreference();
    let first!: () => void, second!: () => void;
    bridge.invoke.mockImplementationOnce(response)
      .mockImplementationOnce((endpoint, request) => new Promise((resolve) => { first = () => resolve(response(endpoint, request)); }))
      .mockImplementationOnce((endpoint, request) => new Promise((resolve) => { second = () => resolve(response(endpoint, request)); }));
    const chart = { name: "甲", kind: "tarot", params: { date: "2003-11-28", time: "16:30:00", zone: "+08:00", latitude: 28, longitude: 121 }, result: {} } as any;
    render(<TarotSpreadBoard chart={chart} />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const input = openQuickTime();
    fireEvent.change(input, { target: { value: "20040230120000" } });
    expect(screen.getByRole("alert")).toHaveTextContent("无效");
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
    fireEvent.change(input, { target: { value: "20040101120000" } });
    fireEvent.change(openQuickTime(), { target: { value: "20050101120000" } });
    await act(async () => second());
    await screen.findByRole("textbox", { name: "完整报告" });
    await act(async () => first());
    expect(resolveTechniqueSnapshot("tarot")?.content).toContain("2005-01-01 12:00:00");
    expect(resolveTechniqueSnapshot("tarot")?.content).not.toContain("2004-01-01 12:00:00");
  });

  it("reports missing provenance when restoring a legacy archive", async () => {
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    const saved = JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!);
    delete saved.context;
    localStorage.setItem(STARQUE_ARCHIVE_KEY, JSON.stringify(saved));
    fireEvent.click(screen.getByRole("button", { name: /载入/ }));
    await screen.findByText(/旧档案未记录时地/);
    expect(resolveTechniqueSnapshot("tarot")?.content).toContain("旧档未记录");
    const seed = bridge.invoke.mock.calls.at(-1)![1].seed;
    fireEvent.click(screen.getByRole("checkbox", { name: "逆位" }));
    await waitFor(() => expect(bridge.invoke.mock.calls.at(-1)![1].settings.reversals).toBe(false));
    await waitFor(() => expect(resolveTechniqueSnapshot("tarot")?.content).toContain("旧档未记录"));
    expect(bridge.invoke.mock.calls.at(-1)![1].seed).toBe(seed);
    fireEvent.click(screen.getByRole("button", { name: /保存/ }));
    expect(JSON.parse(localStorage.getItem(STARQUE_ARCHIVE_KEY)!).context).toBeUndefined();
  });

  it("does not attach invalid initial dates to a reading", async () => {
    const chart = { name: "甲", kind: "tarot", params: { date: "2004-02-30", time: "12:00:00", zone: "+08:00" }, result: {} } as any;
    render(<TarotSpreadBoard chart={chart} />);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("无效"));
    expect(bridge.invoke).not.toHaveBeenCalled();
    fireEvent.change(screen.getByRole("textbox", { name: "研算时间" }), { target: { value: "2004-02-29 12:00:00" } });
    fireEvent.click(screen.getByRole("button", { name: "确定" }));
    await screen.findByRole("textbox", { name: "完整报告" });
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
  });

  it("uses a saved random mode on entry and retains that seed when settings change", async () => {
    localStorage.setItem(STARQUE_PREFS_KEY, JSON.stringify({ version: 1, deckId: "rws", spreadId: "three", seedMode: "random", artStyle: "symbol", geometry: false, savedSettings: {} }));
    render(<TarotSpreadBoard />);
    await screen.findByRole("textbox", { name: "完整报告" });
    const seed = bridge.invoke.mock.calls[0][1].seed;
    expect(seed).toMatch(/^tr1-[0-9a-f]{2688}$/);
    chooseSelectOption("种子来源", "出生时地");
    fireEvent.click(screen.getByRole("checkbox", { name: "逆位" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(2));
    expect(bridge.invoke.mock.calls[1][1].seed).toBe(seed);
  });
});

describe("塔罗结构化报告接线", () => {
  const card = (id: number, name: string) => ({
    id, sid: `sid_${id}`, name_cn: name, name_en: name, arcana: "major", number: id, element: "fire",
    keywords_upright: [`${name}正`], keywords_reversed: [`${name}逆`], meaningsManual: { up: `${name}正位`, rev: `${name}逆位` }, astro: "Aries",
  });
  const STRUCTURED = {
    summary: {
      total: 3, suitCount: { wands: 1, cups: 0, swords: 0, pentacles: 0 }, elemCount: { fire: 1, water: 0, air: 0, earth: 0 },
      majors: 1, courts: 0, reversed: 0, domElement: "fire", domElementCn: "火", repeats: {},
      activePassive: { yang: 1, yin: 0, verdict: "主动出击期" }, reversalDiagnosis: null, modeCount: { 本位: 0, 固定: 0, 变动: 0 },
      planetGroups: [], signGroups: [], oddEven: { odd: 0, even: 0 }, phaseTally: { "上升(初发)": 0, "续座(全盛)": 0, "下降(收变)": 0 },
      majorRatioNote: null, elementInteraction: null,
    },
    verdict: { mode: "majority", label: "YES 是", score: 2, note: null, quintMode: "standard", quint: { cardId: 8, card: card(8, "力量") }, theosophical: null },
    quint: { cardId: 8, card: card(8, "力量") },
    timing: { method: "suit_unit", label: "花色单位", lines: ["位置1:愚者 → 大牌:时机由命运定,难以精确计时"] },
    comboHints: [{ key: "wish", theme: "许愿牌", matched: ["圣杯九"], hint: "心愿之牌在场(正位尤吉)——所求有成的传统吉征。", guard: null }],
    birthCards: { personality: { number: 4, cardId: 3, card: card(3, "皇帝") }, soul: { number: 4, cardId: 3, card: card(3, "皇帝") }, year: null },
  };
  function readingFor(deckId: string, spreadType: string, seed: string) {
    const spread = STARQUE_SPREADS[spreadType];
    return {
      deckId, spreadType, seed,
      draws: Array.from({ length: spread.count }, (_, index) => ({ position: { ...spread.positions[index], i: index + 1 }, cardId: index, isReversed: false, card: card(index, `原生牌${index}`) })),
      settings: { verdictMode: "majority", quintMode: "standard", timingMethod: "suit_unit", timingUnit: "周", birth: {} }, restIds: [], ...STRUCTURED,
    };
  }

  beforeEach(() => {
    bridge.isTauri.mockReturnValue(true);
    bridge.invoke.mockReset();
    localStorage.removeItem(STARQUE_PREFS_KEY);
    localStorage.removeItem(STARQUE_ARCHIVE_KEY);
    writeStudioViewMode("tarot", "pro");
    writeStudioPinnedSidebar("tarot", true);
  });

  it("BOTA 走 tarot/bota-full-report，并从 wrapper 读取真实结构化字段", () => {
    const request = { deckId: "bota", spreadType: "three", seed: "bota-seed", settings: originalDefaults(sourceDeck("bota")), reportOptions: { clarifier: false } };
    expect(nativeEndpoint("bota")).toBe("tarot/bota-full-report");
    const reading = readingFor("bota", "three", "bota-seed");
    const validated = validateNativeStarqueResult({ ResultCode: 0, Result: { reading, reportPreview: "[牌阵综览]\nBOTA 原生报告", completeBotaReportAvailable: true, ...STRUCTURED } }, request);
    expect(validated.reportLevel).toBe("complete-native-report");
    expect(validated.structured.verdict!.label).toBe("YES 是");
    expect(validated.structured.quint!.card.name_cn).toBe("力量");
    expect(validated.structured.timing!.lines[0]).toContain("时机由命运定");
    expect(validated.structured.comboHints![0].theme).toBe("许愿牌");
    expect(validated.structured.birthCards!.personality.card.name_cn).toBe("皇帝");
    expect(() => validateNativeStarqueResult({ ResultCode: 0, Result: { reading, reportPreview: "x", completeBotaReportAvailable: false } }, request)).toThrow("完整报告");
  });

  it("历史牌组完整报告继续渲染 Rust structured 综合/定局/计时/组合/生命牌", async () => {
    bridge.invoke.mockImplementation(async (_endpoint: string, request: any) => {
      if (request.deckId === "bota") return { ResultCode: 0, Result: { reading: readingFor("bota", request.spreadType, request.seed), reportPreview: "[牌阵综览]\nBOTA 原生报告", completeBotaReportAvailable: true, ...STRUCTURED } };
      if (request.deckId === "minchiate") return { ResultCode: 0, Result: { reading: readingFor("minchiate", request.spreadType, request.seed), reportPreview: "[牌阵综览]\n历史牌组原生报告", completeHistoricalReportAvailable: true } };
      return { ResultCode: 0, Result: { reading: readingFor("rws", request.spreadType, request.seed), reportPreview: "[牌阵综览]\nRWS 原生报告", completeCoreReportAvailable: true } };
    });
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("minchiate").title} (${sourceDeck("minchiate").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/historical-full-report", expect.objectContaining({ deckId: "minchiate" })));
    fireEvent.click(screen.getByRole("tab", { name: "综合" }));
    await waitFor(() => expect(screen.getByText("总牌数 3")).toBeDefined());
    expect(screen.queryByText(/该牌组暂不提供全文报告/)).toBeNull();
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    await waitFor(() => expect(screen.getByText("定局推演")).toBeDefined());
    const verdictText = document.body.textContent || "";
    expect(verdictText).toContain("Yes/No：YES 是");
    expect(verdictText).toContain("精华牌：力量");
    expect(verdictText).toContain("时机由命运定");
    expect(verdictText).toContain("许愿牌");
    fireEvent.click(screen.getByRole("tab", { name: "生命牌" }));
    await waitFor(() => expect(screen.getByText(/生命牌与灵魂牌|生命牌结果/)).toBeDefined());
    expect(screen.getAllByText(/皇帝/).length).toBeGreaterThan(0);
    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("bota").title} (${sourceDeck("bota").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith("tarot/bota-full-report", expect.objectContaining({ deckId: "bota" })));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    await waitFor(() => expect(screen.getByText("定局推演")).toBeDefined());
    expect(document.body.textContent).toContain("Yes/No：YES 是");
  });
});

describe("塔罗 · 日课页签可达性", () => {
  beforeEach(() => {
    bridge.isTauri.mockReturnValue(false);
    bridge.invoke.mockReset().mockResolvedValue({ ResultCode: 0, Result: {} });
    localStorage.clear();
    resetStudioPreferencesForTest();
    __resetAiSnapshots();
  });

  it("简明模式「今日一牌」与专业模式「日课」均渲染真实今日牌（而非「尚未接入」占位）", () => {
    render(<TarotNativeBoard chart={{ kind: "tarot", params: { date: "2026-10-17", time: "12:00:00" }, name: "测试" } as any} />);
    fireEvent.click(screen.getByRole("tab", { name: "今日一牌" }));
    expect(screen.getByTestId("tarot-daily-card")).toBeTruthy();
    expect(screen.getByTestId("tarot-daily-name").textContent).not.toBe("");
    expect(screen.queryByText(/原生日课数据尚未接入/)).toBeNull();
    expect(screen.getByTestId("tarot-daily-mirror-manual")).toBeTruthy();
    expect(screen.getByTestId("tarot-daily-stats")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "专业研阵" }));
    fireEvent.click(screen.getByRole("tab", { name: "日课" }));
    expect(screen.getByTestId("tarot-daily-card")).toBeTruthy();
    expect(screen.getByTestId("tarot-daily-name").textContent).not.toBe("");
  });
});
