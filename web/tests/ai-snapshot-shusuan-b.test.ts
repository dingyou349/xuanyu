import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  saveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots, collectAiSnapshots, collectMountedAiSnapshots } from "../src/ai/snapshotRegistry";
import { SHUSUAN_B_KEYS, SHUSUAN_B_KEY_MAP, SHUSUAN_B_WIRED_KEYS } from "../src/ai/original/shusuan/keys";
import {
  canpingModelFromNative,
  canpingSnapshotFromNative,
  heluoModelFromNative,
  heluoSnapshotFromNative,
  zhengchuanModelFromSchools,
  zhengchuanSnapshotFromSchools,
  saveShusuanBSnapshot,
} from "../src/ai/original/shusuan/adapters-b";
import { buildShuSuanSnapshotModels, ShuSuanBoard } from "../src/renderers/ShuSuanBoard";
import {
  shaoziModelFromNative,
  dadingModelFromNative,
  liuqinModelFromNative,
} from "../src/ai/original/shusuan/adapters-b";
import {
  registerShuSuanSchoolModel,
  readShuSuanSchoolModels,
  __resetShuSuanSchoolModels,
} from "../src/renderers/shusuan/snapshotModels";
import canpingOracle from "../../rust/horosa-shusuan/test-data/shusuan-canping-source-oracle.json";
import heluoOracle from "./fixtures/heluo-native-period-original-ui.json";
import { buildSnapshotText as buildCanpingSnapshotText, calculate as canpingCalculate } from "../src/ai/original/shusuan/canpingLocal.js";
import { buildSnapshotText as buildHeluoSnapshotText, calculate as heluoCalculate } from "../src/ai/original/shusuan/heluoLocal.js";
import { buildZhengChuanSnapshotText } from "../src/ai/original/shusuan/zhengchuanSnapshot.js";
import { buildYizhangjingModel, buildYizhangjingSnapshotText } from "../src/platform/yizhangjing";
import { buildYanqinYanfaSnapshot } from "../src/platform/yanqin/yanqinSnapshot.js";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { SuZhanPanel } from "../src/renderers/SuZhanPanel";
import { invokeRustBackend, invokeChartRpc, isTauri, calculateChartNative } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeRustBackend: vi.fn(),
  invokeChartRpc: vi.fn(),
  calculateChartNative: vi.fn(),
}));

/**
 * 数术族 B（task-25）金标：
 *  · canping / heluo —— 用**逐字移植的原版本地引擎**从同一组真实四柱算出模型，再走原版 buildSnapshotText；
 *    引擎与 builder 都来自原版（sha256 见各文件头），因此断言的是「移植件仍产出原版段结构」。
 *  · suzhan —— 面板级：真实原生响应（28 宿界 + 入宿 + 宫位）→ 原版 buildSuzhanSnapshotText → 落库。
 *  · yizhangjing / xianqin —— 本仓逐字随包 builder + 真实本地引擎输出 → 落库口径。
 *  · 空/无模型一律不写（不覆盖旧快照）。
 */

// ── 宿占面板用的真实原生响应（与 tests/suzhan-panel.test.tsx 同形） ──
const BIRTH = { date: "2026-07-18", time: "08:20:00", zone: "+08:00", lon: "116e24", lat: "39n54" };
const PLANETS: [string, number][] = [
  ["Sun", 100.5], ["Moon", 210.25], ["Mercury", 118.75], ["Venus", 55.5], ["Mars", 12.25],
  ["Jupiter", 300.75], ["Saturn", 350.5], ["North Node", 40.25], ["South Node", 220.25],
  ["Asc", 90.5], ["MC", 180.75],
];

function nativeResponse(doubingSu28: number) {
  const step = 360 / 28;
  const fixedStarSu28 = (Su28 as string[]).map((name: string, i: number) => ({
    name, ra: Number((i * step).toFixed(6)), lon: Number((i * step).toFixed(6)),
    sign: "Aries", signlon: 0, wuxing: "木", animal: "木蛟", type: "Fixed Star",
  }));
  const objects = PLANETS.map(([id, ra]) => ({
    id, name: id, ra, lon: ra, signlon: ra % 30, sign: "Aries",
    lonspeed: id === "Mercury" ? -0.5 : 1,
    su28: fixedStarSu28[Math.min(27, Math.floor(ra / step))].name,
    house: "House1",
  }));
  return {
    harmonic: 1,
    positions: [],
    conjunctions: [],
    chart: {
      chart: {
        objects,
        houses: Array.from({ length: 12 }, (_v, i) => ({ id: `House${i + 1}`, lon: i * 30, ra: i * 30, sign: "Aries" })),
        fixedStarSu28,
        nongli: { bazi: { time: { branch: { cell: "辰" } }, year: {}, month: {}, day: {} } },
        displayCoord: "equatorial",
      },
      aspects: { normalAsp: {} },
      lots: [],
      params: { doubingSu28 },
    },
    parityLimit: "test",
  };
}

function baziResponse() {
  const pillar = (ganzi: string, naying: string) => ({ ganzi, naying, branch: { cell: ganzi.slice(1) } });
  return {
    kind: "bazi",
    result: {
      bazi: {
        nongli: {
          year: "二〇二六", month: "六月", day: "初五", leap: false,
          birth: "2026-07-18 08:20:00", solarTime: "2026-07-18 08:12:33", clockTime: "2026-07-18 08:20:00",
          jiedelta: "小暑后第12天",
        },
        fourColumns: {
          year: pillar("丙午", "天河水"), month: pillar("乙未", "沙中金"),
          day: pillar("庚辰", "白蜡金"), time: pillar("庚辰", "白蜡金"),
        },
      },
    },
  };
}

afterEach(() => { cleanup(); });beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  __resetShuSuanSchoolModels();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) =>
    request.kind === "bazi" ? baziResponse() as any : { result: nativeResponse(Number(request.params?.doubingSu28)).chart } as any);
  vi.mocked(invokeChartRpc).mockResolvedValue({ ResultCode: 1 } as any);
  vi.mocked(invokeRustBackend).mockImplementation(async (cmd: string, args: any) => {
    if (cmd !== "astro_predictive_native") throw Error("unexpected native op " + cmd);
    if (args?.method !== "harmonic") throw Error("unexpected method " + args?.method);
    return nativeResponse(Number(args?.params?.doubingSu28)) as any;
  });
});

describe("canping（邵子参评数）· 逐字移植引擎 + 原版 buildSnapshotText", () => {
  const RESULT = () => canpingCalculate({
    yearGz: "丙午", monthBranch: "未", dayBranch: "辰", hourBranch: "辰",
    gender: "男", method: "ming", qiyunAge: 1, dayunRule: "mingGongQiyun",
  } as any);

  it("真实四柱 → 引擎模型 → 快照含 [起盘]/[本命]/[大运·歲運] 与年纳音真值", () => {
    const r: any = RESULT();
    const text = buildCanpingSnapshotText(r, {}) as string;
    expect(text).toContain("[起盘]");
    expect(text).toContain("[本命]");
    expect(text).toContain("[大运·歲運]");
    expect(text).toContain(`年纳音：${r.element}（${r.partName}）`);
    expect(text).toContain(`日宫支：${r.dayPalaceBranch}  命宫：${r.mingGong}`);
    expect(text).toContain(`顺 ${(r.benming.verses || {}).numShun}：${(r.benming.verses || {}).textShun}`);
    expect(text).toContain("| 歲段 |");
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("流年行喂入（原版 liunianRows）→ 出 [流年·歲運] 全生涯表", () => {
    const r: any = RESULT();
    const rows = [
      { age: 1, year: 2026, ganzhi: "丙午", taisuiBranch: "午", dayunBranch: "未", verses: { numShun: 3, numNi: 4 } },
      { age: 2, year: 2027, ganzhi: "丁未", taisuiBranch: "未", dayunBranch: "未", verses: { numShun: 5, numNi: 6 } },
    ];
    const text = buildCanpingSnapshotText(r, { liunianRows: rows }) as string;
    expect(text).toContain("[流年·歲運]");
    expect(text).toContain("| 歲 | 年·干支 | 太岁 | 大运 | 顺 | 逆 |");
    expect(text).toContain("| 1岁 | 2026·丙午 | 太岁午 | 大运未 | 顺3 | 逆4 |");
  });

  it("空模型 → 空串（不写键）", () => {
    expect(buildCanpingSnapshotText(null, {})).toBe("");
    expect(buildCanpingSnapshotText(undefined, {})).toBe("");
  });
});

describe("heluo（河洛理数）· 逐字移植引擎 + 原版 buildSnapshotText", () => {
  const MODEL = () => heluoCalculate({
    fourPillars: { year: "丙午", month: "乙未", day: "庚辰", hour: "庚辰" },
    gender: "男", hourZhi: "辰", birthYear: 2026, monthZhi: "未", monthYangLing: "未",
  } as any) as any;

  it("真实四柱 → [起命]/先天卦/后天卦/[命运篇] 段结构", () => {
    // 原版 calculate() 直接返回「chart」模型（天/地数、先后天卦、元堂）；jg/dy 为后续可选装配。
    const chart = MODEL();
    expect(chart).toBeTruthy();
    expect(chart.xian && chart.xian.name).toBeTruthy();
    const text = buildHeluoSnapshotText(chart, null, null, { season: "", opts: {} }) as string;
    expect(text).toContain("[起命]");
    expect(text).toContain("先天卦：");
    expect(text).toContain("后天卦：");
    expect(text).toContain("元堂");
    expect(text).not.toMatch(/undefined/);
  });

  it("空 chart → 空串（不写键）", () => {
    expect(buildHeluoSnapshotText(null, null, null, {})).toBe("");
  });
});

describe("suzhan（宿占）· 面板真实结果落库", () => {
  it("真实原生响应 → saveTechniqueSnapshot('suzhan')，正文与挂载快照同文", async () => {
    render(React.createElement(SuZhanPanel, { birth: BIRTH, standalone: true }));
    await waitFor(() => expect(loadTechniqueSnapshot("suzhan")).toBeTruthy(), { timeout: 5000 });
    const record = loadTechniqueSnapshot("suzhan")!;
    expect(record.content).toContain("[起盘信息]");
    expect(record.content).toContain("[宿盘宫位与二十八宿星曜]");
    expect(record.content).toContain(`日期：${BIRTH.date}`);
    expect(record.meta?.builder).toBe("buildSuzhanSnapshotText");
    const mounted = collectMountedAiSnapshots().find((s) => s.id === "suzhan.pan");
    expect(mounted?.text).toBe(record.content);
  });
});

describe("yizhangjing（一掌经）· 随包 builder 落库口径", () => {
  it("真实八字 → 模型 → 快照正文非空且带段头；无模型时不产文本", () => {
    const r: any = computeBazi({
      date: "2026-07-18", time: "08:20:00", gender: 1, lon: 116.4, timeAlg: 1, zone: "+08:00",
      after23NewDay: 1, lateZiHourUseNextDay: 1,
    } as any);
    const bazi = (r && r.bazi) || null;
    expect(bazi).toBeTruthy();
    const model = buildYizhangjingModel(bazi, {} as any);
    expect(model).toBeTruthy();
    const text = buildYizhangjingSnapshotText(model) as string;
    expect(typeof text).toBe("string");
    expect(text.length).toBeGreaterThan(0);
    expect(text).toMatch(/\[.+\]/);
    expect(buildYizhangjingSnapshotText(null)).toBe("");
  });
});

describe("xianqin（演禽）· 随包 builder 落库口径", () => {
  it("真实时刻 + 农历月 → 演法快照五段；缺参数 → 空串", () => {
    const text = buildYanqinYanfaSnapshot({
      year: 2026, month: 7, day: 18, hour: 8, lunarMonth: 6,
    } as any) as string;
    expect(text).toContain("[演法·流派]");
    expect(text).toContain("[演法·起禽]");
    expect(text).toContain("[演法·择日]");
    expect(text).toContain("[演法·卜占]".replace("卜占", "占卜"));
    expect(text).toContain("[演法·投胎]");
    expect(buildYanqinYanfaSnapshot(null as any)).toBe("");
    // 公元前 0 年非法输入 → 空串（原版同口径）
    expect(buildYanqinYanfaSnapshot({ year: 0, month: 1, day: 1, hour: 0 } as any)).toBe("");
  });
});

describe("神数正传 · 逐字移植件（本批未接线，只验可移植性与空入参）", () => {
  it("buildZhengChuanSnapshotText 空模型返回空串；有模型时按校分派并出 [起盘信息] 段", () => {
    expect(buildZhengChuanSnapshotText(null, {})).toBe("");
    const model = {
      school: "tieban",
      input: {
        pillars: ["丙午", "乙未", "庚辰", "庚辰"], gender: "男",
        lunarMonth: 6, lunarDay: 5, isLeapMonth: false, askGz: "庚辰",
      },
      benming: { steps: [], items: {} },
      dayun: [],
    };
    const text = buildZhengChuanSnapshotText(model, {}) as string;
    expect(typeof text).toBe("string");
    expect(text).toContain("[起盘信息]");
  });
});

describe("键台账 · 数术族 B 状态与原因登记", () => {
  it("九键齐备；wired 键与实现一致；未接线键必须写明原因（不留半接线）", () => {
    const keys = SHUSUAN_B_KEYS.map((k) => k.key);
    for (const expected of ["canping", "heluo", "zhengchuan", "yizhangjing", "xianqin", "cetian", "suzhan", "guolao", "qizhengkin"]) {
      expect(keys, expected).toContain(expected);
    }
    for (const key of SHUSUAN_B_WIRED_KEYS) {
      expect(SHUSUAN_B_KEY_MAP[key].status, key).toBe("wired");
    }
    for (const item of SHUSUAN_B_KEYS) {
      if (item.status === "wired") continue;
      expect(item.note && item.note.length > 10, `${item.key} 必须登记原因`).toBe(true);
    }
    // 已接线键的 sha256（或来源说明）不得为空
    for (const item of SHUSUAN_B_KEYS) {
      expect(item.sourceRelPath.length, item.key).toBeGreaterThan(0);
    }
  });

  it("落库键在仓库层可被 AI 解析（别名列表命中）", () => {
    saveTechniqueSnapshot("suzhan", "[起盘信息]\n测试", { tab: "pan" });
    expect(loadTechniqueSnapshot("suzhan")?.content).toContain("[起盘信息]");
    // 空文本不覆盖
    saveTechniqueSnapshot("suzhan", "", { tab: "pan" });
    expect(loadTechniqueSnapshot("suzhan")?.content).toContain("[起盘信息]");
  });
});


/* ─────────────── canping / heluo / zhengchuan（task-25 续做） ─────────────── */

describe("canping · native→原版模型适配层 + 落库", () => {
  const fixture = (canpingOracle as any).cases[4];
  const nativeModel = () => ({ ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } });

  it("真实 oracle 原生模型 → 适配层保留原版字段 → 原版 builder 出 [起盘]/[本命]/[大运·歲運]", () => {
    const model = canpingModelFromNative(nativeModel())!;
    expect(model).toBeTruthy();
    expect(model.element).toBe(fixture.expected.element);
    expect(model.partName).toBe(fixture.expected.partName);
    expect(model.benming.verses.numShun).toBe(fixture.expected.benming.verses.numShun);
    const text = canpingSnapshotFromNative(nativeModel())!;
    expect(text).toContain("[起盘]");
    expect(text).toContain("[本命]");
    expect(text).toContain("[大运·歲運]");
    expect(text).toContain(fixture.expected.partName);
    expect(text).not.toMatch(/undefined|NaN/);
  });

  it("模型不齐（缺本命顺逆辞 / 缺大运 / 缺起运岁）→ 适配层返回 null（不写键）", () => {
    const base = nativeModel();
    expect(canpingModelFromNative(null)).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, benming: {} })).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, dayun: undefined })).toBeNull();
    expect(canpingSnapshotFromNative({ ...base, qiyunAge: undefined })).toBeNull();
  });

  it("面板级：完整流年尚未取得时不把局部参评正文标成可导出结果", async () => {
    const rendered = render(React.createElement(ShuSuanBoard, {
      chart: {
        kind: "canping",
        params: { date: fixture.request.date || "2003-11-28", time: fixture.request.time || "16:30:25" },
        result: { ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } },
      } as any,
    } as any));
    const record = loadTechniqueSnapshot("canping");
    expect(record).toBeNull();
    expect(await screen.findByRole("alert")).toHaveTextContent("未能取得流年结果");
    expect(loadTechniqueSnapshot("canping")).toBeNull();
    rendered.unmount();
  });
});

describe("heluo · native→原版 chart/jg/dy 适配层 + 落库", () => {
  const snap = (heluoOracle as any).snapshots[0];
  const nativeResult = snap.response.Result;
  const request = snap.request;

  it("真实 oracle 原生响应 → chart=reading / dy=daYun → 原版 builder 出 [起命]/先天卦/后天卦", () => {
    const model = heluoModelFromNative(nativeResult, request)!;
    expect(model).toBeTruthy();
    expect(model.chart.xian && model.chart.xian.name).toBe(nativeResult.reading.xian.name);
    expect(model.chart.tian).toBe(nativeResult.reading.tian);
    const text = heluoSnapshotFromNative(nativeResult, request)!;
    expect(text).toContain("[起命]");
    expect(text).toContain("先天卦：");
    expect(text).toContain("后天卦：");
    expect(text).toContain("元堂");
    expect(text).not.toMatch(/undefined/);
  });

  it("缺先天/后天卦或天地数 → 适配层 null（不写键）", () => {
    expect(heluoModelFromNative(null)).toBeNull();
    expect(heluoSnapshotFromNative({ reading: { tian: 1, di: 2 } })).toBeNull();
    expect(heluoSnapshotFromNative({ reading: { xian: {}, hou: {}, tian: 1 } })).toBeNull();
  });

  it("saveShusuanBSnapshot 空文本不写、非空写入", () => {
    expect(saveShusuanBSnapshot("heluo", "   ")).toBeNull();
    expect(loadTechniqueSnapshot("heluo")).toBeNull();
    const rec = saveShusuanBSnapshot("heluo", "[起命]\n真实正文");
    expect(rec?.content).toContain("[起命]");
  });
});

describe("zhengchuan · 公共层只读汇总出口（ShuSuanBoard.buildShuSuanSnapshotModels）", () => {
  const fixture = (canpingOracle as any).cases[4];
  const nativeModel = { ...fixture.expected, nativePillars: { ...fixture.request, year: fixture.request.yearGz } };

  it("汇总出口：canping 模型可汇总；无合格正传模型时 zhengchuan=null（不写键）", () => {
    const summary = buildShuSuanSnapshotModels({ canping: nativeModel, schools: null });
    expect(summary.canping).toBeTruthy();
    expect(summary.zhengchuan).toBeNull();
    expect(zhengchuanSnapshotFromSchools(summary.zhengchuan ? { tieban: summary.zhengchuan } : null)).toBeNull();
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
  });

  it("不合格模型（缺 input.pillars / 缺 benming）→ 一律不认", () => {
    expect(zhengchuanModelFromSchools(null)).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban" } })).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban", input: { pillars: [] }, benming: {} } })).toBeNull();
    expect(zhengchuanModelFromSchools({ tieban: { school: "tieban", input: { pillars: ["丙午"] }, benming: null } })).toBeNull();
  });

  it("合格模型（真实四柱 + benming 结构）→ 原版分派出 [起盘信息]（含真实四柱）", () => {
    const p = fixture.request;
    const model = {
      school: "tieban",
      input: { pillars: [p.yearGz, p.monthBranch, p.dayBranch, p.hourBranch], gender: "男", lunarMonth: 1, lunarDay: 1, isLeapMonth: false, askGz: p.hourBranch },
      benming: { steps: [], items: {} },
    };
    expect(zhengchuanModelFromSchools({ tieban: model })).toBeTruthy();
    const text = zhengchuanSnapshotFromSchools({ tieban: model })!;
    expect(text).toContain("[起盘信息]");
    expect(text).toContain(p.yearGz);
  });
});


describe("zhengchuan · 正传五校只搬形状包装模型（task-25 收尾）", () => {
  const SHAOZI_NATIVE = {
    reading: {
      xianTian: { tian: 30, di: 24, tianRem: 2, diRem: 4, tianGua: "坎", diGua: "离", groupA: true, gua: { name: "乾" } },
      tianMing: { q: 1, r: 2, num: 123 },
      diMing: { q: 3, r: 4, num: 456 },
      renMing: { gua: "坎", guaNum: 1, sound: "宫", qiNum: 2, num: 789 },
    },
    verses: {},
  };
  const SHAOZI_INPUTS = {
    pillars: ["丙午", "乙未", "庚辰", "庚辰"], gender: "男",
    fatherAge: "30", motherAge: "28", lunarMonth: "6", lunarDay: "5", isLeapMonth: "no",
  };

  it("邵子：真实原生结果 + 面板真实输入 → 包装模型（school/input/xianTian 齐备）", () => {
    const model = shaoziModelFromNative(SHAOZI_NATIVE, SHAOZI_INPUTS)!;
    expect(model.school).toBe("shaozi");
    expect(model.input.pillars).toEqual(SHAOZI_INPUTS.pillars);
    expect(model.input.lunarMonth).toBe(6);
    expect(model.input.lunarDay).toBe(5);
    expect(model.xianTian).toBe(SHAOZI_NATIVE.reading.xianTian);
  });

  it("邵子：缺 xianTian / 缺输入 / 缺农历日 → null（不补默认值）", () => {
    expect(shaoziModelFromNative(null, SHAOZI_INPUTS)).toBeNull();
    expect(shaoziModelFromNative({ reading: {} }, SHAOZI_INPUTS)).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, null)).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, { ...SHAOZI_INPUTS, lunarDay: "" })).toBeNull();
    expect(shaoziModelFromNative(SHAOZI_NATIVE, { ...SHAOZI_INPUTS, pillars: ["丙午"] })).toBeNull();
  });

  it("大定：NativeYear{derived,birthPillars,yearChain} → 包装模型；缺三运/虚岁 → null", () => {
    const native = {
      derived: { year: 2026, age: 1, dayun: "丁酉", xiaoyun: "丙子", suijun: "丙午" },
      birthPillars: ["丙午", "乙未", "庚辰", "庚辰"],
      yearChain: { items: [{ gz: "丙午", gan: "丙", zhi: "午", nayin: "天河水", ben: 1, ce: 2 }], steps: [{ label: "a", detail: "b", value: 1 }] },
    };
    const model = dadingModelFromNative(native)!;
    expect(model.school).toBe("dading");
    expect(model.input.dayun).toBe("丁酉");
    expect(model.year.items).toBe(native.yearChain.items);
    expect(dadingModelFromNative({ ...native, derived: { year: 2026, age: 1 } })).toBeNull();
    expect(dadingModelFromNative({ ...native, yearChain: { items: [] } })).toBeNull();
    expect(dadingModelFromNative(null)).toBeNull();
  });

  it("六亲：原生缺 lunarDay/gender → null；补真实 supplement 后 → 包装模型", () => {
    const native = {
      birthPillars: ["丙午", "乙未", "庚辰", "庚辰"], lunarMonth: 6, isLeapMonth: false,
      shengxiao: { steps: [], items: { spouse: { gong: "夫妻", gz: "丙午", dun: {} }, parent: { gong: "父母", gz: "乙未", dun: {} } } },
    };
    expect(liuqinModelFromNative(native)).toBeNull();
    const model = liuqinModelFromNative(native, { lunarDay: 5, gender: 1 })!;
    expect(model.school).toBe("liuqin");
    expect(model.input.lunarDay).toBe(5);
  });

  it("非正传面板不把其他校已登记模型写成当前正传快照", () => {
    registerShuSuanSchoolModel("shaozi", shaoziModelFromNative(SHAOZI_NATIVE, SHAOZI_INPUTS));
    const view = render(React.createElement(ShuSuanBoard, {
      chart: { kind: "tieban", params: { date: "2026-07-18", time: "08:20:00" }, result: {} } as any,
    } as any));
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
    view.unmount();
    expect(readShuSuanSchoolModels().shaozi).toBeTruthy();
    __resetShuSuanSchoolModels();
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
  });

  it("无合格模型时 zhengchuan 不写（登记 null 也注销）", () => {
    registerShuSuanSchoolModel("shaozi", null);
    render(React.createElement(ShuSuanBoard, {
      chart: { kind: "shusuan", params: {}, result: {} } as any,
    } as any));
    expect(loadTechniqueSnapshot("zhengchuan")).toBeNull();
  });
});
