import { chooseSelectOption } from "./helpers/select";
import { sourceDeck, STARQUE_SPREADS } from "../src/renderers/tarot/starqueNativeContract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * 塔罗 internal 端点消费验收（真实生产信封）：
 * - tarot/card-meaning：牌义页签「Rust 逐牌释义（当前读法）」
 * - tarot/verdict：定局页签「八法全判定」（八种 Yes/No + 四口径精华牌）
 * - tarot/timing：定局页签「五法计时」（同一抽牌逐法实算）
 * - tarot/opening-of-key：开钥页签「换表重算」
 *
 * 所有 mock 均为 Rust service / Tauri 的真实信封形状：
 *   {ResultCode:0, Result:{...}, fullReadingAvailable:false}
 * verdict 例外：其分支本身即 {ResultCode, Result, source} 信封。
 * 非 0 ResultCode / 缺 Result / HTTP 400 必须显式抛错，不得静默回退为伪造数据。
 */

const bridge = vi.hoisted(() => ({
  isTauri: vi.fn(() => true),
  invoke: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: bridge.isTauri,
  invokeUniversalBackendRpc: bridge.invoke,
}));

import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { StarqueOpening, StarqueSynthesis } from "../src/renderers/tarot/StarqueNativeInsights";
import {
  fetchTarotCardMeaning,
  fetchTarotOpeningOfKey,
  fetchTarotTiming,
  fetchTarotVerdict,
  supportsCore78FineGrained,
} from "../src/platform/tarot/nativeFineGrained";
import { STARQUE_PREFS_KEY } from "../src/renderers/tarot/starqueUiPrefs";
import { STARQUE_ARCHIVE_KEY } from "../src/renderers/tarot/starqueNativeArchive";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";

const VERDICT_MODES = [
  "majority", "orientation", "single", "numeric",
  "polarity", "weighted_center", "anchor", "single3",
] as const;

function coreCard(id: number, name = `原生牌${id}`) {
  return {
    id, sid: `card_${id}`, name_cn: name, name_en: `Native Card ${id}`,
    arcana: "major", number: id, element: "fire", astro: "Aries",
    keywords_upright: [`${name}正`], keywords_reversed: [`${name}逆`],
    meaningsManual: { up: `${name}正位`, rev: `${name}逆位` },
  };
}

/** tarot/card-meaning 生产信封（xuanyu_tarot::tarot_meaning_engine）。 */
function cardMeaningEnvelope(params: any) {
  const cardId = params.cardId;
  return {
    ResultCode: 0,
    Result: {
      cardId,
      system: params.system ?? "manual",
      reversalMode: params.reversalMode ?? "stored",
      reversed: params.reversed === true,
      meaning: `原生释义[${params.reversalMode ?? "stored"}·${params.reversed ? "逆" : "正"}]：原生牌${cardId}`,
      card: coreCard(cardId),
      source: "Original StarQue Tarot cardSchema and Marseille rules",
    },
    fullReadingAvailable: false,
  };
}

/** tarot/verdict 生产信封（自身即信封，与 Tauri/service 一致）。 */
function verdictEnvelope(params: any) {
  const draws = Array.isArray(params.draws) ? params.draws : [];
  return {
    ResultCode: 0,
    Result: {
      yesNo: VERDICT_MODES.map((mode) => ({
        mode,
        result: {
          verdict: mode === "numeric" ? "NO 否" : "YES 是",
          score: mode === "numeric" ? -2 : 2,
          mode,
          ...(mode === "weighted_center" ? { note: null } : {}),
        },
      })),
      quint: [
        { mode: "standard", includeCourts: true, cardId: 8 },
        { mode: "standard", includeCourts: false, cardId: 8 },
        { mode: "fool22", includeCourts: true, cardId: 8 },
        { mode: "fool22", includeCourts: false, cardId: 21 },
      ],
      theosophical: {
        total: { cardId: 8, card: coreCard(8, "力量") },
        outer: { cardId: 8, card: coreCard(8, "力量") },
        left: { cardId: draws[0]?.cardId ?? 0, card: coreCard(draws[0]?.cardId ?? 0) },
        right: { cardId: draws[1]?.cardId ?? 1, card: coreCard(draws[1]?.cardId ?? 1) },
      },
    },
    source: "Original StarQue tarot/verdict.js",
  };
}

/** tarot/timing 生产信封（compute_native_timing）。 */
function timingEnvelope(params: any) {
  return {
    ResultCode: 0,
    Result: {
      seed: params.seed,
      deckId: params.deckId,
      spreadType: params.spreadType,
      lines: [`${params.settings?.timingMethod ?? "suit_unit"} 原生计时行`],
      method: params.settings?.timingMethod ?? "suit_unit",
      fullReadingAvailable: false,
    },
    fullReadingAvailable: false,
  };
}

/** tarot/opening-of-key 生产信封（compute_opening_of_key）。 */
function openingEnvelope(params: any) {
  return {
    ResultCode: 0,
    Result: {
      sigId: params.sigId,
      operations: [{
        op: 1, name: "四元素 / YHVH 四界",
        pileLabel: params.table === "sephira" ? "生命树质点" : "火·权杖界(Yod)",
        pileIndex: 0, pileSize: 19,
        chain: [{ card: coreCard(3, "皇帝"), isReversed: false }],
        pairs: [{
          a: coreCard(3, "皇帝"), b: coreCard(4, "教皇"),
          aRev: false, bRev: true, strength: "同元素", notes: "原生配对",
        }],
      }],
      op5: { op: 5, name: "细化 / 收束", summary: "原生五操作收束" },
    },
    fullReadingAvailable: false,
  };
}

/** complete-core-reading 生产信封（含完整报告 + 结构化字段）。 */
function fullReportEnvelope(request: any) {
  const count = request.spreadType === "opening_of_key" ? 1 : 3;
  const draws = Array.from({ length: count }, (_, index) => ({
    position: { i: index + 1, label: `牌位${index + 1}`, meaning: `牌位义${index + 1}` },
    cardId: index, isReversed: index === 1,
    card: coreCard(index),
  }));
  const isOok = request.spreadType === "opening_of_key";
  return {
    ResultCode: 0,
    Result: {
      reading: {
        deckId: request.deckId, deckTitle: "Rider–Waite–Smith (RWS)",
        spreadType: request.spreadType, seed: request.seed,
        question: "", settings: request.settings,
        draws, summary: { total: count, majors: count, courts: 0, reversed: 1 },
        pairs: null,
        significator: isOok ? { cardId: 3, card: coreCard(3, "皇后") } : null,
        ook: isOok ? {
          sigId: 3,
          operations: [{
            op: 1, name: "四元素 / YHVH 四界", pileLabel: "主链桩",
            pileIndex: 0, pileSize: 19,
            chain: [{ card: coreCard(3, "皇后"), isReversed: false }],
            pairs: [],
          }],
          op5: { op: 5, name: "细化 / 收束", summary: "主链开钥收束" },
        } : null,
        restIds: [],
      },
      reportPreview: "[牌阵综览]\n真实 Rust 原生报告",
      completeCoreReportAvailable: true,
      summary: { total: count, majors: count, courts: 0, reversed: 1 },
      verdict: {
        mode: "majority", label: "YES 是", score: 2, note: null,
        quintMode: "standard", quint: { cardId: 8, card: coreCard(8, "力量") },
        theosophical: null,
      },
      timing: { method: "suit_unit", label: "花色单位", lines: ["主链计时行"] },
      comboHints: [], birthCards: null,
    },
  };
}

function installBridge() {
  writeStudioViewMode("tarot", "pro");
  writeStudioPinnedSidebar("tarot", true);
  bridge.isTauri.mockReturnValue(true);
  bridge.invoke.mockReset().mockImplementation(async (endpoint: string, payload: any) => {
    switch (endpoint) {
      case "tarot/complete-core-reading": return fullReportEnvelope(payload);
      case "tarot/card-meaning": return cardMeaningEnvelope(payload);
      case "tarot/verdict": return verdictEnvelope(payload);
      case "tarot/timing": return timingEnvelope(payload);
      case "tarot/opening-of-key": return openingEnvelope(payload);
      default: throw new Error(`unexpected endpoint ${endpoint}`);
    }
  });
}

beforeEach(() => {
  installBridge();
  localStorage.removeItem(STARQUE_PREFS_KEY);
  localStorage.removeItem(STARQUE_ARCHIVE_KEY);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("塔罗 internal 端点适配器（双通道）", () => {
  it("Tauri 通道：card-meaning 使用真实信封并返回 Result", async () => {
    const out = await fetchTarotCardMeaning({
      cardId: 4, system: "manual", reversalMode: "blocked", reversed: true,
    });
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/card-meaning", {
      cardId: 4, system: "manual", reversalMode: "blocked", reversed: true,
    });
    expect(out.meaning).toContain("blocked·逆");
    expect(out.card.id).toBe(4);
  });

  it("非 0 ResultCode 与缺 Result 都显式抛错", async () => {
    bridge.invoke.mockResolvedValueOnce({ ResultCode: 7, code: "ENGINE_ERROR", message: "boom" });
    await expect(fetchTarotCardMeaning({ cardId: 1 })).rejects.toThrow(/塔罗排盘暂未完成：boom/);
    bridge.invoke.mockResolvedValueOnce({ ResultCode: 0 });
    await expect(fetchTarotCardMeaning({ cardId: 1 })).rejects.toThrow(/塔罗排盘返回结果不完整/);
  });

  it("四个已接入端点的非 0/缺 Result 均 fail-closed", async () => {
    const calls: Array<[string, () => Promise<unknown>]> = [
      ["card-meaning", () => fetchTarotCardMeaning({ cardId: 1 })],
      ["verdict", () => fetchTarotVerdict([{ cardId: 0, isReversed: false }])],
      ["timing", () => fetchTarotTiming({
        seed: "s", deckId: "rws", spreadType: "three",
        settings: { timingMethod: "suit_unit", timingUnit: "周" },
      })],
      ["opening-of-key", () => fetchTarotOpeningOfKey({
        deckId: "golden_dawn", seed: "s", sigId: 0,
      })],
    ];
    for (const [name, call] of calls) {
      bridge.invoke.mockResolvedValueOnce({ ResultCode: 5, message: `${name} failed` });
      await expect(call(), name).rejects.toThrow(new RegExp(`塔罗排盘暂未完成：${name} failed`));
      bridge.invoke.mockResolvedValueOnce({ ResultCode: 0 });
      await expect(call(), name).rejects.toThrow(/塔罗排盘返回结果不完整/);
    }
  });

  it("浏览器通道：直接 POST /api/v1/predict/native，并原样传递 endpoint/params", async () => {
    bridge.isTauri.mockReturnValue(false);
    const fetchMock = vi.fn(async () => ({
      ok: true, status: 200,
      json: async () => timingEnvelope({
        seed: "seed-1", deckId: "rws", spreadType: "three",
        settings: { timingMethod: "decan_full", timingUnit: "周" },
      }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    const out = await fetchTarotTiming({
      seed: "seed-1", deckId: "rws", spreadType: "three",
      settings: { timingMethod: "decan_full", timingUnit: "周" },
    });
    expect(out.method).toBe("decan_full");
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/predict/native", expect.objectContaining({
      method: "POST",
      headers: { "Content-Type": "application/json" },
    }));
    const body = JSON.parse((fetchMock.mock.calls[0] as any[])[1].body);
    expect(body.endpoint).toBe("tarot/timing");
    expect(body.params).toMatchObject({
      seed: "seed-1", deckId: "rws", spreadType: "three",
      settings: { timingMethod: "decan_full", timingUnit: "周" },
    });
    expect(bridge.invoke).not.toHaveBeenCalled();
  });

  it("浏览器 HTTP 400：抛出后端真实原因，不返回占位结果", async () => {
    bridge.isTauri.mockReturnValue(false);
    vi.stubGlobal("fetch", vi.fn(async () => ({
      ok: false, status: 400,
      json: async () => ({ code: "INVALID_INPUT", message: "Tarot timing requires seed" }),
    })));
    await expect(fetchTarotTiming({
      seed: "x", deckId: "rws", spreadType: "three", settings: {},
    })).rejects.toThrow(/塔罗排盘暂未完成：Tarot timing requires seed/);
  });

  it("verdict 自身即信封：八法/四口径精华牌完整返回，结构不符即报错", async () => {
    const out = await fetchTarotVerdict([{ cardId: 0, isReversed: false }]);
    expect(out.yesNo).toHaveLength(8);
    expect(out.quint).toHaveLength(4);
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/verdict", {
      draws: [{ cardId: 0, isReversed: false }],
    });
    bridge.invoke.mockResolvedValueOnce({ ResultCode: 0, Result: { yesNo: [] } });
    await expect(fetchTarotVerdict([{ cardId: 0, isReversed: false }]))
      .rejects.toThrow(/塔罗定局结果暂未生成/);
  });

  it("opening-of-key 的源错误对象是真实结果，不当成传输成功数据", async () => {
    bridge.invoke.mockResolvedValueOnce({
      ResultCode: 0,
      Result: { error: "开钥必须选定指示牌（Significator），它是全部五操作的锚点。" },
      fullReadingAvailable: false,
    });
    const out = await fetchTarotOpeningOfKey({
      deckId: "golden_dawn", seed: "s", sigId: null,
    });
    expect("error" in out && out.error).toContain("开钥必须选定指示牌");
  });

  it("牌池能力门控：只有 CORE78 核心牌组走细分牌义/判定", () => {
    expect(supportsCore78FineGrained("rws")).toBe(true);
    expect(supportsCore78FineGrained("bota")).toBe(true);
    expect(supportsCore78FineGrained("etteilla")).toBe(false);
    expect(supportsCore78FineGrained("lenormand")).toBe(false);
  });
});

describe("塔罗页签消费 internal 端点", () => {
  it("主链只请求一次 full-report；细分端点不自动重复取数", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledTimes(1));
    expect(bridge.invoke.mock.calls[0][0]).toBe("tarot/complete-core-reading");
    await waitFor(() => expect(screen.getAllByText("原生牌0").length).toBeGreaterThan(0));
    expect(bridge.invoke).toHaveBeenCalledTimes(1);
  });

  it("牌义页签：按当前读法逐牌调用 card-meaning 并显示 Rust 原生释义", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getAllByText("原生牌0").length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("tab", { name: "牌义" }));
    const run = await screen.findByRole("button", { name: "查看逐牌释义（当前读法）" });
    fireEvent.click(run);
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/card-meaning",
      expect.objectContaining({ cardId: 0, reversalMode: "stored", reversed: false }),
    ));
    await waitFor(() => expect(screen.getByLabelText("逐牌释义").textContent)
      .toContain("原生释义[stored·正]：原生牌0"));
    expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/card-meaning",
      expect.objectContaining({ cardId: 1, reversed: true }),
    );
  });

  it("定局页签：八法全判定显示八种结果与四口径精华牌", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getAllByText("原生牌0").length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    fireEvent.click(await screen.findByRole("button", { name: "运行八法全判定" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/verdict",
      expect.objectContaining({
        draws: expect.arrayContaining([
          expect.objectContaining({ cardId: 0, isReversed: false }),
          expect.objectContaining({ cardId: 1, isReversed: true }),
        ]),
      }),
    ));
    const panel = await screen.findByLabelText("八法全判定");
    await waitFor(() => expect(panel.textContent).toContain("数字阈值"));
    expect(panel.textContent).toContain("NO 否");
    expect(panel.textContent).toContain("愚人廿二·不含宫廷");
    expect(panel.textContent).toContain("力量");
  });

  it("定局页签：五法计时对同一抽牌逐法调用 timing 并显示真实行", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getAllByText("原生牌0").length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole("tab", { name: "定局" }));
    fireEvent.click(await screen.findByRole("button", { name: "运行五法计时" }));
    await waitFor(() => expect(bridge.invoke.mock.calls
      .filter(([endpoint]) => endpoint === "tarot/timing").length).toBe(5));
    const methods = new Set(bridge.invoke.mock.calls
      .filter(([endpoint]) => endpoint === "tarot/timing")
      .map(([, payload]) => payload.settings.timingMethod));
    expect([...methods].sort()).toEqual(
      ["ace_hunt", "decan_full", "major_number", "major_zodiac", "suit_unit"],
    );
    const panel = await screen.findByLabelText("五法计时");
    await waitFor(() => expect(panel.textContent).toContain("ace_hunt 原生计时行"));
    expect(panel.textContent).toContain("major_zodiac 原生计时行");
  });

  it("开钥页签：换表重算调用 opening-of-key，并显示返回的原生操作", async () => {
    render(<StarqueOpening
      value={{ operations: [], op5: { summary: "主链收束" } }}
      nativeContext={{
        deckId: "golden_dawn", seed: "ook-seed", sigId: 3,
        table: "standard", includeBlank: false,
      }}
    />);
    fireEvent.change(screen.getByLabelText("开钥计数表（重算）"), {
      target: { value: "sephira" },
    });
    fireEvent.click(screen.getByRole("button", { name: "按所选计数表重算" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/opening-of-key",
      expect.objectContaining({
        deckId: "golden_dawn", seed: "ook-seed", sigId: 3, table: "sephira",
      }),
    ));
    const panel = await screen.findByLabelText("重算开钥结果");
    await waitFor(() => expect(panel.textContent).toContain("生命树质点"));
    expect(panel.textContent).toContain("原生五操作收束");
  });

  it("开钥页签：按完整报告的真实 seed/指示牌接线换表重算", async () => {
    render(<TarotSpreadBoard />);
    await waitFor(() => expect(screen.getAllByText("原生牌0").length).toBeGreaterThan(0));
    chooseSelectOption(/流派 \/ 牌组/, `${sourceDeck("golden_dawn").title} (${sourceDeck("golden_dawn").count}张)`);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/complete-core-reading", expect.objectContaining({ deckId: "golden_dawn" }),
    ));
    chooseSelectOption("牌阵模式", STARQUE_SPREADS.opening_of_key.label);
    await waitFor(() => expect(bridge.invoke).toHaveBeenLastCalledWith(
      "tarot/complete-core-reading",
      expect.objectContaining({ deckId: "golden_dawn", spreadType: "opening_of_key" }),
    ));
    fireEvent.click(await screen.findByRole("tab", { name: "开钥" }));
    fireEvent.change(await screen.findByLabelText("开钥计数表（重算）"), {
      target: { value: "sephira" },
    });
    fireEvent.click(screen.getByRole("button", { name: "按所选计数表重算" }));
    await waitFor(() => expect(bridge.invoke).toHaveBeenCalledWith(
      "tarot/opening-of-key",
      expect.objectContaining({
        deckId: "golden_dawn", sigId: 3, table: "sephira", includeBlank: false,
      }),
    ));
    const panel = await screen.findByLabelText("重算开钥结果");
    await waitFor(() => expect(panel.textContent).toContain("生命树质点"));
  });
});

it("keeps the native reading section heading level in shared cards", () => {
  const {container} = render(<StarqueSynthesis summary={{total: 3, majors: 1}} />);
  const sections = [...container.querySelectorAll("section.starque-insight")];
  expect(sections.length).toBeGreaterThan(0);
  for(const section of sections) {
    expect(section.getAttribute("data-slot")).toBe("card");
    expect(section.querySelector("[data-slot=section-header] h5")).toBeTruthy();
  }
});
