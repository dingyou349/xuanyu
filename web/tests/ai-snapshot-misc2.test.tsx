import { chooseSelectValue } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, fireEvent, screen, waitFor, cleanup } from "@testing-library/react";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { gunzipSync } from "node:zlib";

import { buildMonthCalendar } from "../src/platform/calendar/monthCalendar";
import { buildNongliSnapshotText, utcZoneText } from "../src/ai/original/misc/nongliSnapshot";
import { CalendarAlmanacBoard } from "../src/renderers/calendar/CalendarAlmanacBoard";
import { WangJiBoard } from "../src/renderers/mundane/WangJiBoard";
import { DicePanel } from "../src/renderers/dice/DicePanel";
import { msg, rollDice } from "../src/platform/dice/index";
import { GuiceCompleteSourcePanel } from "../src/renderers/GuiceCompleteSourcePanel";
import { isTauri, invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import {
  __resetTechniqueSnapshots,
  loadTechniqueSnapshot,
  resolveTechniqueSnapshot,
} from "../src/ai/techniqueSnapshots";
import { __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import {
  MANTIC_PANEL_SNAPSHOT_BUILDERS,
  MANTIC_PANEL_SNAPSHOT_KEYS,
  buildManticPanelResultSnapshot,
  saveManticPanelResultSnapshot,
} from "../src/ai/original/mantic/panelResultSnapshots";
import { MANTIC_VERBATIM_BUILDERS } from "../src/ai/original/mantic/index";
import {
  buildHuangJiSnapshotFromPanel,
  HUANGJI_ENGINE_AVAILABLE,
} from "../src/ai/original/eastern/huangjiAdapter";

vi.mock("../src/platform/tauriBridge", () => ({ isTauri: vi.fn(), invokeUniversalBackendRpc: vi.fn() }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: vi.fn(async () => ({})) }));

/**
 * task-26 杂项收口金标（隔离文件：不并入 task-18 的 ai-snapshot-misc.test.ts）。
 *
 * 覆盖：
 *  1. `calendar`（NongLiMain 农历键）：参考历法回包与离线月历的页面、表格、详情及快照接线；
 *  2. `guice`（皇极轨策）：只有 Rust buildGuiceSnapshotText 真返回文本才落库（空返回不写）；
 *  3. 骰子可复算性：正文含当次真实投掷结果 + `[不可复算]`，meta.reproducible=false；刷新/重挂载不冒充历史；
 *  4. `huangji` 空结果不写快照，有真实结果才保存；
 *  5. `jingjue`/`shenyishu`/`wuzhao`/`taixuan` 缺面板如实登记：当前无任何写盘点（缺面板/缺引擎），
 *     本测试锁住「不得凭空出现一个写键点」——将来真接线时必须连同真实结果一起改这条断言。
 */

beforeEach(() => {
  __resetTechniqueSnapshots();
  __resetAiSnapshots();
  localStorage.clear();
});

/* ───────────────────────── 1. calendar（NongLiMain 农历键） ───────────────────────── */

describe("calendar · 农历月历快照（NongLiMain 键）", () => {
  const fixture = path.resolve(__dirname, "../../rust/horosa-contract/test-data/backend-calendar-final-java.json.gz");
  const recorded = JSON.parse(gunzipSync(readFileSync(fixture)).toString()).cases;

  it("用参考月历的正午干支、节气与合朔同时渲染详情和导出", async () => {
    const { decoded, request } = recorded.find((item: { id: string }) => item.id === "b13");
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce(decoded);

    render(<CalendarAlmanacBoard chart={{ kind: "nongli", params: { ...request, date: "2024-02-04" } }} />);
    const detail = () => screen.getByLabelText("选中日农历详情");
    await waitFor(() => expect(detail()).toHaveTextContent("2024-02-04 16:27:08"));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("calendar/month", {
      date: "2024-02-01", ad: 1, zone: "+08:00", lon: "116e24",
    });
    expect(detail()).toHaveTextContent("月柱乙丑");
    expect(detail()).toHaveTextContent("日柱戊戌");
    expect(detail()).toHaveTextContent("小寒后第30天，己土用事");

    fireEvent.click(screen.getByRole("gridcell", { name: "2024-02-05" }));
    expect(detail()).toHaveTextContent("癸卯年腊月廿六");
    expect(loadTechniqueSnapshot("calendar")?.content).toContain("干支：甲辰年 丙寅月");

    fireEvent.click(screen.getByRole("gridcell", { name: "2024-02-10" }));
    expect(detail()).toHaveTextContent(/朔月.*06:59:11/);
    expect(loadTechniqueSnapshot("calendar")?.content).toContain("朔月：2024-02-10 06:59:11");
  });

  it("月份快速切换时保留当前月，切回后复用该时区的历法结果", async () => {
    const { decoded, request } = recorded.find((item: { id: string }) => item.id === "b24");
    let finishJune!: (value: unknown) => void;
    const june = new Promise((resolve) => { finishJune = resolve; });
    vi.mocked(invokeUniversalBackendRpc).mockReturnValueOnce(june).mockRejectedValueOnce(Error("service unavailable"));
    render(<CalendarAlmanacBoard chart={{ kind: "nongli", params: request }} />);
    const cell = (date: string) => screen.getByRole("gridcell", { name: date });
    expect(cell("2024-06-21")).toHaveTextContent("夏至");
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("calendar/month", {
      date: "2024-06-01", ad: 1, zone: "-07:00", lon: "122w25",
    }));
    chooseSelectValue("黄历月", "7");
    expect(await screen.findByRole("button", { name: "重试月历" })).toBeVisible();
    await act(async () => { finishJune(decoded); });
    expect(loadTechniqueSnapshot("calendar")?.content).toContain("查询月份：2024-07");

    chooseSelectValue("黄历月", "6");
    await waitFor(() => expect(cell("2024-06-20")).toHaveTextContent("夏至"));
    expect(cell("2024-06-21")).not.toHaveTextContent("夏至");
    expect(loadTechniqueSnapshot("calendar")?.content).toContain("夏至 2024-06-20 13:51:00");
  });

  it("西时区月历更新时，公历星期、所在列和判读快照保持一致", async () => {
    const { days, prevDays, nextDays } = buildMonthCalendar(1988, 12);
    const serviceDays = (rows: typeof days) => rows.map(row => ({ ...row, dayOfWeek: (row.dayOfWeek + 1) % 7 }));
    let finish!: (value: unknown) => void;
    vi.mocked(invokeUniversalBackendRpc).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    render(<CalendarAlmanacBoard chart={{ kind: "nongli", params: { date: "1988-12-03", zone: "-05:00", longitude: -74 } }} />);
    const day = () => screen.getByRole("gridcell", { name: "1988-12-03" });
    const weekdayIndex = () => Array.from(day().parentElement!.children).indexOf(day());
    const details = () => screen.getByLabelText("选中日农历详情");
    expect(details()).toHaveTextContent("1988-12-03 · 周六");
    expect(weekdayIndex()).toBe(6);
    await act(async () => finish({ days: serviceDays([...days, ...nextDays]), prevDays: serviceDays(prevDays).reverse() }));
    expect(screen.queryByText(/当前为离线月历/)).toBeNull();
    expect(details()).toHaveTextContent("1988-12-03 · 周六");
    expect(weekdayIndex()).toBe(6);
    expect(loadTechniqueSnapshot("calendar")?.content).toMatch(/12-03[^\n]*周六/);
  });

  it("空态：无月历行也无选中日真值 → 空串（调用方不写键），且不覆盖旧快照", () => {
    expect(buildNongliSnapshotText(null)).toBe("");
    expect(buildNongliSnapshotText({})).toBe("");
    expect(buildNongliSnapshotText({ days: [] })).toBe("");
  });

  it("真实月历 + 真实选中日：四段齐全、GFM 表行与干支/农历字段逐字来自引擎真值", () => {
    const month = buildMonthCalendar(2026, 7);
    const day = month.days[0];
    const text = buildNongliSnapshotText({
      days: month.days,
      dateSelected: day,
      offline: true,
    });

    // 段头与一致（且顺序固定）
    const heads = (text.match(/^\[[^\]]+\]$/gm) || []).map((h) => h.slice(1, -1));
    expect(heads).toEqual(["起盘信息", "当月月历", "选中日详情", "方法说明"]);

    // 起盘信息：月份真值（面板无时区/经度输入源 → 不写这两行，绝不补造）
    expect(text).toContain("查询月份：2026-07");
    expect(text).not.toContain("时区：");
    expect(text).not.toContain("历算经度：");

    // 当月月历表：表头 + 分隔行 + 真实首行（07-01 周三 十七 丙子）
    expect(text).toContain("| 公历 | 星期 | 农历 | 日干支 | 节气/朔望 |");
    expect(text).toContain("| --- | --- | --- | --- | --- |");
    expect(text).toContain("| 07-01 | 周三 | 十七 | 丙子 |");
    // 整月 31 行全部来自引擎（不含跨月补位）
    expect(text.match(/^\| \d{2}-\d{2} \| /gm)?.length).toBe(month.days.length);

    // 选中日详情：农历/干支均取自 buildHuangliDay 真值；时柱来自同日 times 表命中的时辰
    expect(text).toContain("公历：2026-07-01 周三");
    expect(text).toContain("农历：丙午年五月十七");
    expect(text).toContain(`干支：丙午年 甲午月 丙子日 ${day.time}时`);
    // 本仓无数据源的段一律省略（不写「未取数」占位）
    expect(text).not.toContain("年纳音：");
    expect(text).not.toContain("节候：");
    expect(text).not.toContain("奇门年卦：");

    // 方法说明恒在（口径声明）
    expect(text).toContain("月干支：以当天正午12点是否已跨节气决定归属月。");
    expect(text).toContain("年柱口径：干支年以节气（立春）为界");
  });

  it("闰月月首使用同一月份字段并正确显示时区", () => {
    const { days } = buildMonthCalendar(2025, 7);
    const leap = days.find((row) => row.date === "2025-07-25");
    expect(leap).toMatchObject({ day: "初一", dayInt: 1, month: "六月", leap: true });
    expect(buildNongliSnapshotText({ days })).toContain("| 07-25 | 周五 | 闰六月初一 |");
    expect(utcZoneText(8)).toBe("UTC+08:00");
    expect(utcZoneText("+05:30")).toBe("UTC+05:30");
    expect(utcZoneText(-5.5)).toBe("UTC-05:30");
  });

  it.each([[-44, "-0044"], [10001, "10001"]])("快照保留历史纪年 %d 的月份和日号", (year, formatted) => {
    const { days } = buildMonthCalendar(year, 3);
    const snapshot = buildNongliSnapshotText({ days });
    expect(snapshot).toContain(`查询月份：${formatted}-03`);
    expect(snapshot).toContain("| 03-01 |");
  });

  it("面板接线：农历视图用真实月历写 'calendar' 键；老黄历视图不写该键", async () => {
    const { unmount } = render(<CalendarAlmanacBoard chart={{ params: { date: "2026-07-01", hour: 12 } }} />);
    // 默认视图是「老黄历」：只写 huangli/tongshu 族，绝不写 calendar（不用别的视图数据顶替）
    await waitFor(() => expect(loadTechniqueSnapshot("huangli")).not.toBeNull());
    expect(loadTechniqueSnapshot("calendar")).toBeNull();

    // 切到「农历」视图 → 真实月历行 + 选中日详情 → 落库
    fireEvent.click(screen.getByRole("tab", { name: "农历" }));
    await waitFor(() => expect(loadTechniqueSnapshot("calendar")).not.toBeNull());
    const rec = loadTechniqueSnapshot("calendar")!;
    expect(rec.module).toBe("calendar");
    expect(rec.content).toContain("[当月月历]");
    expect(rec.content).toContain("查询月份：2026-07");
    expect(rec.content).toContain("[选中日详情]");
    expect(rec.content).toContain("农历：丙午年五月十七");
    expect(rec.meta).toMatchObject({ tab: "nongli", builder: "buildNongliSnapshotText" });
    unmount();
  });
});

/* ───────────────────────── 2. guice（皇极轨策） ───────────────────────── */

describe("guice · 皇极轨策快照落库", () => {
  const rpc = vi.mocked(invokeUniversalBackendRpc);

  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(isTauri).mockReturnValue(true);
    rpc.mockImplementation(async (op: string, p?: any) => {
      const q = p as Record<string, any>;
      if (op === "cnyibu/guice-complete-native" && q.method === "qiGua") {
        return { ResultCode: 0, completeModuleAvailable: false, Result: { up: "乾", lo: "坤", dongYao: 5, fa: "time", steps: [] } } as any;
      }
      if (op === "cnyibu/guice-full-pan-native" && q.method === "buildGuicePan") {
        const x = q.args[0];
        return {
          ResultCode: 0, completeModuleAvailable: false,
          Result: {
            gua: { ...x.gua, name: "天地否" },
            yan: { mode: "ce", body: 216, value: 2595, parts: { kept: 2595 }, tiGua: "乾", yongGua: "坤", formula: "策轨公式", siwei: [] },
            bian: { bian: { up: "离", lo: "坤" }, hu: { shangHu: "艮", xiaHu: "震" } },
            duan: { tiYong: { tiGua: "乾", yongGua: "坤", key: "用生体", duan: "助力" }, qingZhong: { rows: [], zhongYing: "吉利" }, zhuKe: { zhuSuan: 13, keSuan: 9, sheng: "主算胜" }, guaQi: {}, kongQue: { quan: "四位皆实" } },
            ying: { label: "心易发微版", recorded: 1, total: 10, items: [] },
            shiFang: null, lishi: {}, dading: null, settings: x.settings,
          },
        } as any;
      }
      if (op === "cnyibu/guice-full-pan-native" && q.method === "buildGuiceSnapshotText") {
        return { ResultCode: 0, completeModuleAvailable: false, Result: "[占事直断]\n| 项 | 值 |\n" } as any;
      }
      throw Error("Unexpected RPC " + op + "/" + q.method);
    });
  });

  it("真实快照返回 → 写入 'guice' 键（带 tab/builder/source meta）", async () => {
    render(<GuiceCompleteSourcePanel />);
    fireEvent.click(screen.getByRole("button", { name: "起卦 → 演数 → 大定" }));
    await waitFor(() => expect(loadTechniqueSnapshot("guice")).not.toBeNull());
    const rec = loadTechniqueSnapshot("guice")!;
    expect(rec.module).toBe("guice");
    expect(rec.content).toBe("[占事直断]\n| 项 | 值 |");
    expect(rec.meta).toMatchObject({ tab: "complete", builder: "buildGuiceSnapshotText", source: "cnyibu/guice-full-pan-native" });
    cleanup();
  });

  it("Rust 返回空快照 → 不写键（空不覆盖旧值）", async () => {
    // 完整链路照常跑通，只让 buildGuiceSnapshotText 返回空串（真实可能：引擎无内容可排）
    rpc.mockImplementation(async (op: string, p?: any) => {
      const q = p as Record<string, any>;
      if (op === "cnyibu/guice-complete-native" && q.method === "qiGua") {
        return { ResultCode: 0, completeModuleAvailable: false, Result: { up: "乾", lo: "坤", dongYao: 5, fa: "time", steps: [] } } as any;
      }
      if (op === "cnyibu/guice-full-pan-native" && q.method === "buildGuicePan") {
        return {
          ResultCode: 0, completeModuleAvailable: false,
          Result: {
            gua: { up: "乾", lo: "坤", dongYao: 5, name: "天地否" },
            yan: { mode: "ce", body: 216, value: 2595, parts: { kept: 2595 }, tiGua: "乾", yongGua: "坤", formula: "策轨公式", siwei: [] },
            bian: { bian: {}, hu: {} },
            duan: { tiYong: {}, qingZhong: { rows: [] }, zhuKe: {}, guaQi: {}, kongQue: {} },
            ying: { label: "心易发微版", recorded: 0, total: 10, items: [] },
            shiFang: null, lishi: {}, dading: null, settings: {},
          },
        } as any;
      }
      if (op === "cnyibu/guice-full-pan-native" && q.method === "buildGuiceSnapshotText") {
        return { ResultCode: 0, completeModuleAvailable: false, Result: "   " } as any;
      }
      throw Error("Unexpected RPC " + op + "/" + q.method);
    });
    render(<GuiceCompleteSourcePanel />);
    fireEvent.click(screen.getByRole("button", { name: "起卦 → 演数 → 大定" }));
    await waitFor(() => expect(screen.getByLabelText("皇极轨策完整演算结果")).toBeTruthy());
    expect(loadTechniqueSnapshot("guice")).toBeNull();
    cleanup();
  });
});

/* ───────────────────────── 3. 骰子可复算性 ───────────────────────── */

describe("骰子 · 快照只记当次真实结果且标记不可复算", () => {
  const DRAWS = [0.51234, 0.07891, 0.64012];
  function seededRandom(draws: number[]) {
    let at = 0;
    return () => draws[at++ % draws.length];
  }

  it("投掷后 'otherbu' 正文含当次真实骰面 + [不可复算]，meta.reproducible=false", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} />);
    fireEvent.change(screen.getByLabelText("所问之事"), { target: { value: "明日出行顺利吗" } });
    fireEvent.click(screen.getByLabelText("投掷六面骰"));
    await waitFor(() => expect(loadTechniqueSnapshot("otherbu")).not.toBeNull());
    const rec = loadTechniqueSnapshot("otherbu")!;
    // 正文 = 当次真实结果（含所问之事与骰面三要素）
    expect(rec.content).toContain("明日出行顺利吗");
    expect(rec.content).toContain("[骰子结果]");
    expect(rec.content).toContain("[不可复算]");
    expect(rec.content).toContain("本快照保存当次真实掷出的行星、星座和宫位");
    expect(rec.content).not.toContain("undefined");
    // meta：不可复算标记 + 真实骰面
    expect(rec.meta).toMatchObject({ reproducible: false, tab: "cast", builder: "buildDiceSnapshotText" });
    const meta = rec.meta as any;
    // meta 里的骰面 = 本次真实投掷结果（与同一随机源的 rollDice 逐字一致）
    const expected = rollDice({ tradition: 1 }, seededRandom(DRAWS));
    expect(meta).toMatchObject({ planet: expected.planet, sign: expected.sign, house: expected.house });
    // 正文「[骰子结果]」段为真实骰面（msg() 中文名），不是占位
    expect(rec.content).toContain("[骰子结果]");
    expect(rec.content).toMatch(/行星：\S+/);
    expect(rec.content).toMatch(/星座：\S+/);
    expect(rec.content).toMatch(/宫位：第\S+宫/);
    expect(rec.content).toContain(msg(expected.planet));
    cleanup();
  });

  it("刷新/重挂载但未投掷 → 不写任何快照（不冒充历史投掷）", async () => {
    render(<DicePanel random={seededRandom(DRAWS)} />);
    // 只挂载不投掷：不得产生 otherbu 快照
    await new Promise((r) => setTimeout(r, 30));
    expect(loadTechniqueSnapshot("otherbu")).toBeNull();
    cleanup();
  });
});

/* ───────────────────────── 4. huangji 快照 ───────────────────────── */

describe("huangji · 真实结果快照", () => {
  beforeEach(() => vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} }));
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
  it("adapter：无 pan / 空 pan / 占位盘一律返回空串", () => {
    expect(HUANGJI_ENGINE_AVAILABLE).toBe(true);
    expect(buildHuangJiSnapshotFromPanel(null, null)).toBe("");
    expect(buildHuangJiSnapshotFromPanel(undefined, {})).toBe("");
    expect(buildHuangJiSnapshotFromPanel({}, null)).toBe("");
    expect(buildHuangJiSnapshotFromPanel([], null)).toBe("");
    // 结构上有 key 但内容为空 → builder 会吐「暂无皇极经世数据」占位句，adapter 必须把它过滤掉
    expect(buildHuangJiSnapshotFromPanel({ yunshi: null, gua: null }, null)).toBe("");
  });

  it("工作台保存返回的内容，切换为空盘时使旧快照失效", () => {
    const result = { raw: { 日期: "1989-01-01 12:00" }, sections: [{ title: "元会运世", rows: [{ label: "运卦", value: "姤" }] }] };
    const board = render(<WangJiBoard result={result} />);
    expect(resolveTechniqueSnapshot("huangji")?.content).toContain("运卦：姤");
    board.rerender(<WangJiBoard result={{}} />);
    expect(resolveTechniqueSnapshot("huangji")).toBeNull();
    cleanup();
  });
});

/* ───────────────────────── 5. 四家缺面板如实登记 ───────────────────────── */

describe("四家卜术 · 接线状态登记（task-26 授权后已接入面板侧）", () => {
  const KEYS = ["jingjue", "shenyishu", "wuzhao", "taixuan"] as const;

  it("四键已接入面板侧注册表（panelResultSnapshots），且只在真实结果时写", () => {
    expect([...MANTIC_PANEL_SNAPSHOT_KEYS].sort()).toEqual([...KEYS].sort());
    for (const key of KEYS) {
      expect(typeof MANTIC_PANEL_SNAPSHOT_BUILDERS[key]).toBe("function");
      // 空结果 / 只有元信息 → 不放行（不写键、不出占位文本）
      expect(buildManticPanelResultSnapshot(key, {})).toBe("");
      expect(saveManticPanelResultSnapshot(key, { source: "x", engine: "y" })).toBeNull();
    }
  });

  it("模块能力表：四家已进入原生建盘白名单", () => {
    const caps = readFileSync(path.resolve(process.cwd(), "src/platform/nativeCapabilities.ts"), "utf8");
    for (const key of KEYS) {
      const at = caps.indexOf(`kind: "${key}"`);
      expect(at, `${key} 应出现在 nativeCapabilities 台账`).toBeGreaterThan(-1);
      const slice = caps.slice(at, at + 300);
      expect(slice).toMatch(/nativeBuild:\s*true/);
      expect(slice).toMatch(/nativeEntry:\s*"calculate-chart"/);
    }
  });

  it("xiaoliuren / xiaochentu · 状态登记（并行移植中，只锁不变量）", () => {
    // 现状（task-26 审计时点；两个文件正由其他成员并行改，故此用例**只锁不变量**，不做易碎静态断言）：
    // · xiaoliuren（小六壬）：`ai/original/mantic/xiaoliurenSnapshot.ts` + `mantic/xiaoliuren/*` 已在移植，
    //   但 `src/platform/xiaoliuren` 引擎目录与 renderer 均不存在 → **缺引擎 + 缺面板**，故不接线；
    // · xiaochentu（小成图）：面板 `renderers/XiaoChengTuPanel.tsx` + 本地引擎 `platform/xiaochengtu/adapter.ts`
    //   均已就位，快照接线由对方在该面板内完成 —— 必须用逐字 builder（下方断言），不得自造排版。
    const src = path.resolve(process.cwd(), "src");
    const panelPath = path.join(src, "renderers", "XiaoChengTuPanel.tsx");
    if (existsSync(panelPath)) {
      const panel = stripComments(readFileSync(panelPath, "utf8"));
      if (/saveTechniqueSnapshot\(\s*["'`]xiaochentu["'`]/.test(panel)) {
        expect(panel, "小成图接线必须引用逐字 builder").toContain("buildXiaoChengTuSnapshotText");
      }
    }
    // 干净仓库（未渲染任何面板）下，两键都不应有快照
    expect(loadTechniqueSnapshot("xiaoliuren")).toBeNull();
    expect(loadTechniqueSnapshot("xiaochentu")).toBeNull();
  });

  it("geomancy：通用面板快照通道不代替真实护盾", () => {
    expect(typeof MANTIC_VERBATIM_BUILDERS.geomancy).toBe("function");
    expect([...MANTIC_PANEL_SNAPSHOT_KEYS] as string[]).not.toContain("geomancy");
    expect(loadTechniqueSnapshot("geomancy")).toBeNull();
  });
});

/** 去掉块注释与行注释后再静态扫描（避免把文件头说明文字误判成真实写盘点）。 */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

/** 收集 src 下的 ts/tsx 源文件（跳过测试与 node_modules）。 */
function sourceFilesUnder(root: string): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir)) {
      const full = path.join(dir, name);
      const st = statSync(full);
      if (st.isDirectory()) {
        if (name === "node_modules" || name === "__snapshots__") continue;
        walk(full);
      } else if (/\.(ts|tsx|js|jsx)$/.test(name) && !/\.test\./.test(name)) {
        out.push(full);
      }
    }
  };
  walk(root);
  return out;
}
