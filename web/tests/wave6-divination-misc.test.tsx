import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CalendarSourceRecord } from "../src/renderers/calendar/CalendarSourceRecord";
import { ShuSuanBoard } from "../src/renderers/shusuan/ShuSuanBoard";
import { GuaSymBoard } from "../src/renderers/auxiliary/GuaSymBoard";
import { BaziPithyBoard } from "../src/renderers/auxiliary/BaziPithyBoard";
import { FeiGongBoard } from "../src/renderers/divination/FeiGongBoard";
import { XianQinWorkbench } from "../src/renderers/xianqin/XianQinWorkbench";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const ROOT = path.resolve(__dirname, "..");
const readSrc = (rel: string) => readFileSync(path.join(ROOT, "src", rel), "utf8");
const PUBLIC_AUX = path.join(ROOT, "public", "data", "auxiliary");

const rpcMocks = vi.hoisted(() => ({
  invokeUniversalBackendRpc: vi.fn(),
  calculateChartNative: vi.fn(),
  invokeCnyibuNativeResult: vi.fn(),
}));

vi.mock("../src/platform/tauriBridge", async (orig) => {
  const actual = await orig<typeof import("../src/platform/tauriBridge")>();
  return {
    ...actual,
    invokeUniversalBackendRpc: rpcMocks.invokeUniversalBackendRpc,
    calculateChartNative: rpcMocks.calculateChartNative,
    triggerHaptic: vi.fn(),
  };
});

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({
  invokeCnyibuNativeResult: rpcMocks.invokeCnyibuNativeResult,
}));

vi.mock("../src/renderers/xianqin/XianQinCaseArchive", () => ({
  XianQinCaseArchive: () => <div>事盘存档</div>,
}));

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  resetStudioPreferencesForTest({
    shusuan: { mode: "pro", pinned: true },
    cntradition: { mode: "pro", pinned: true },
    mingother: { mode: "pro", pinned: true },
    cnyibu: { mode: "pro", pinned: true },
    calendar: { mode: "pro", pinned: true },
  });
  rpcMocks.invokeUniversalBackendRpc.mockReset();
  rpcMocks.calculateChartNative.mockReset();
  rpcMocks.invokeCnyibuNativeResult.mockReset();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Wave 6 · 全局表样式隔离、Shared Deck 与 Cosmic Essence", () => {
  it("metaphysics.css 无裸全局 table / th, td / tr:hover 规则，且 .data-list 在移动端自适应", () => {
    const css = readSrc("styles/modules/metaphysics/metaphysics.css");
    expect(css).not.toMatch(/^\s*table(?::not|\s*\{)/m);
    expect(css).not.toMatch(/^\s*th\s*,\s*td\s*\{/m);
    expect(css).not.toMatch(/^\s*th\s*\{/m);
    expect(css).not.toMatch(/^\s*td\s*\{/m);
    expect(css).not.toMatch(/^\s*tr:hover\s+td/m);
    expect(css).toContain(":is(.xy-result-block, .result-block, .xy-legacy-table)");
    expect(css).toContain("@media (max-width: 767px)");
    expect(css).toContain("@media (hover: hover) and (pointer: fine)");
  });

  it("cosmic-essence.css 消除浅色低对比硬编码并声明 prefers-reduced-motion", () => {
    const css = readSrc("styles/modules/result/cosmic-essence.css");
    expect(css).not.toContain("#ffb300");
    expect(css).not.toContain("#93c5fd");
    expect(css).not.toContain("rgba(0, 0, 0, 0.25)");
    expect(css).toContain("var(--xy-gold)");
    expect(css).toContain("var(--xy-info)");
    expect(css).toContain("var(--xy-shadow-floating)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("deck-tab-bar.css 与 astro-natal-deck.css 清除 z-index:10000 与 transition:none 并满足 44px 触控", () => {
    const tabCss = readSrc("renderers/deck/deck-tab-bar.css");
    const natalCss = readSrc("renderers/deck/astro-natal-deck.css");
    expect(tabCss).not.toContain("10000");
    expect(tabCss).toContain("var(--xy-z-modal-menu)");
    expect(tabCss).toContain("var(--xy-touch, 44px)");
    expect(tabCss).toContain("@media (prefers-reduced-motion: reduce)");
    const natalBeforeReduced = natalCss.split("@media (prefers-reduced-motion: reduce)")[0];
    expect(natalBeforeReduced).not.toContain("transition: none");
    expect(natalCss).toContain("@media (prefers-reduced-motion: reduce)");
  });
});

describe("Wave 6 · 数算去嵌套与断点修复", () => {
  it("ShuSuanBoard 在顶栏路由传入 variant 时隐藏重复 .shusuan-school-bar，仅保留正传子派条", () => {
    const baseChart = {
      kind: "shaozi",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male" },
      result: {},
    };
    const { rerender } = render(<ShuSuanBoard chart={baseChart} variant="shaozi" />);
    expect(screen.queryByRole("navigation", { name: "数算技法导航" })).toBeNull();

    rerender(<ShuSuanBoard chart={{ ...baseChart, kind: "zhengchuan" }} variant="zhengchuan" />);
    expect(screen.queryByRole("navigation", { name: "数算技法导航" })).toBeNull();
    expect(screen.getByRole("group", { name: "神数正传流派切换" })).toBeTruthy();
  });

  it("shusuan.css 无冲突 1023px 三列覆盖并含 reduced-motion，TiebanFrameworkPanel 无 rgba(0,0,0,0.08)", () => {
    const css = readSrc("styles/modules/metaphysics/shusuan.css");
    const tieban = readSrc("renderers/shusuan/TiebanFrameworkPanel.tsx");
    expect(css).not.toContain("grid-template-columns: 250px minmax(0, 1fr) 250px");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("min-height: var(--xy-touch, 44px)");
    expect(tieban).not.toContain("rgba(0,0,0,0.08)");
  });
});

describe("Wave 6 · 黄历原始记录默认折叠与样式体检", () => {
  it("CalendarSourceRecord 默认折叠，点击「查看历表原始记录」后展开儒略日与月历明细", () => {
    render(
      <CalendarSourceRecord
        chart={{ kind: "calendar", name: "黄历", params: { date: "2026-04-12" } } as any}
        result={{
          yearNaying: "涧下水",
          jdn: 2461142.5,
          days: [{ date: "2026-04-12", day: "廿五", dayGanZi: "甲子", dayOfWeek: 0 }],
        }}
      />,
    );
    const trigger = screen.getByRole("button", { name: /查看历表原始记录/ });
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    const facts = screen.getByTestId("calendar-backend-facts");
    expect(facts.closest("[data-slot='collapsible-content']")).toHaveAttribute("hidden");
    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(facts.closest("[data-slot='collapsible-content']")).not.toHaveAttribute("hidden");
    expect(facts.textContent).toContain("儒略日：2461142.5");
  });

  it("calendar-p4.css 移除 0×0 隐藏技巧与 9.5px 字号，增加 44px 触控与 reduced-motion", () => {
    const css = readSrc("renderers/calendar/calendar-p4.css");
    const mobileCss = readSrc("renderers/calendar/calendar-p4-mobile.css");
    expect(css).not.toMatch(/width:\s*0;\s*height:\s*0;/);
    expect(css).not.toContain("9.5px");
    expect(mobileCss).toContain("var(--xy-touch, 44px)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});

describe("Wave 6 · 传统辅助（八卦 8×8 速选网格 + 八字规则速搜）", () => {
  it("GuaSymBoard 默认展示 8×8 六十四卦可视化网格与搜索框，点选一卦即显正反取象与外链图标", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const rel = String(url).split("/data/auxiliary/")[1];
        return {
          ok: true,
          status: 200,
          json: async () => JSON.parse(readFileSync(path.join(PUBLIC_AUX, decodeURIComponent(rel)), "utf8")),
        } as unknown as Response;
      }),
    );

    render(<GuaSymBoard chart={{ params: {} }} />);
    const grid = await screen.findByRole("grid", { name: "六十四卦矩阵" });
    expect(within(grid).getAllByRole("button")).toHaveLength(64);

    const search = screen.getByRole("searchbox", { name: "搜索六十四卦" });
    fireEvent.change(search, { target: { value: "泰" } });
    const searchGroup = screen.getByRole("group", { name: "六十四卦搜索结果" });
    expect(within(searchGroup).getByRole("button", { name: /泰/ })).toBeTruthy();

    fireEvent.click(screen.getByTestId("gua-matrix-乾-坤"));
    const selectedRegion = await screen.findByRole("region", { name: "所选卦取象" });
    const link = within(selectedRegion).getByRole("link", { name: /天地否/ });
    expect(link.querySelector("svg")).not.toBeNull();
  });

  it("BaziPithyBoard 不再引入完整 bazi-styles，支持关键词与分类即时筛选", async () => {
    const src = readSrc("renderers/auxiliary/BaziPithyBoard.tsx");
    expect(src).not.toContain("@/styles/modules/bazi/bazi-styles");

    const table = JSON.parse(readFileSync(path.join(PUBLIC_AUX, "bazipithy.json"), "utf8"));
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, status: 200, json: async () => table }) as unknown as Response),
    );

    render(<BaziPithyBoard chart={{ params: {} }} />);
    await screen.findByRole("heading", { name: "天干三字诀" });

    const input = screen.getByRole("searchbox", { name: "搜索八字规则" });
    expect(input.className).toContain("text-base");
    fireEvent.change(input, { target: { value: "五行颠倒" } });
    expect(screen.getByRole("region", { name: "五行颠倒" })).toBeTruthy();
    expect(screen.queryByRole("region", { name: "天干三字诀" })).toBeNull();

    fireEvent.change(input, { target: { value: "不存在的断语xyz999" } });
    expect(screen.getByText(/未找到匹配/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "重置筛选" }));
    expect(screen.getByRole("region", { name: "天干三字诀" })).toBeTruthy();
  });
});

describe("Wave 6 · 术数杂占交互、文案洁净与玄学史移动搜索", () => {
  it("小六壬 / 飞宫 / 地占 / 河洛 / 玄学史无「快照」「接口」「AI 暂不使用」等终端用户禁用词", () => {
    const xlr = readSrc("renderers/divination/XiaoLiuRenBoard.tsx");
    const fg = readSrc("renderers/divination/FeiGongBoard.tsx");
    const geo = readSrc("renderers/geomancy/GeomancyBoard.tsx");
    const heluo = readSrc("renderers/shusuan/HeluoNativePeriodPanel.tsx");
    const wasm = readSrc("xuanshi/xuanshiSqliteWasm.ts");

    expect(xlr).not.toContain("所占何事（入快照）");
    expect(fg).not.toContain("所占何事（入快照）");
    expect(fg).not.toContain("#4d9c79");
    expect(fg).not.toContain("#cf5060");
    expect(geo).not.toContain("AI 暂不使用");
    expect(heluo).not.toContain("按既有快照格式生成");
    expect(wasm).not.toContain("接口");
  });

  it("小六壬、地占、速占、小成图、玄学史样式符合移动防缩放、触控与无横向滚动陷阱约束", () => {
    const xlrCss = readSrc("renderers/divination/xiao-liu-ren-board.css");
    const geoCss = readSrc("renderers/geomancy/geomancy-shield.css");
    const suzhanCss = readSrc("renderers/suzhan/suzhan-panel.css");
    const xctCss = readSrc("renderers/divination/xiao-cheng-tu-board.css");
    const xsCss = readSrc("styles/modules/xuanshi/xuanshi.css");

    expect(xlrCss).not.toContain("max(100%, 480px)");
    expect(xlrCss).not.toMatch(/#(?:609584|d86678|b99d71)/i);
    expect(xlrCss).toContain("@media (prefers-reduced-motion: reduce)");

    expect(geoCss).toContain("@media (prefers-reduced-motion: reduce)");
    expect(geoCss).toContain("xyGeoDotPulse");
    expect(geoCss).toContain("xyGeoCascade");
    expect(geoCss).not.toMatch(/(?<!max-)width:\s*640px/);
    expect(geoCss).toContain(".xy-geomancy-square-grid.is-mobile-cards");

    expect(suzhanCss).toContain("var(--xy-touch, 44px)");
    expect(suzhanCss).toContain("@media (prefers-reduced-motion: reduce)");

    expect(xctCss).not.toContain("font-size: 9px");

    expect(xsCss).not.toContain("银灰");
    expect(xsCss).toMatch(/\.xuanshi-topbar\s+input\s*\{[^}]*font-size:\s*max\(16px,\s*1em\)/);
    expect(xsCss).toMatch(/\.xuanshi-topbar\s+input\s*\{[^}]*min-height:\s*var\(--xy-touch,\s*44px\)/);
  });

  it("XianQinWorkbench 支持点击十二宫高亮选中并展示宫位详览，缩放按钮为标准 Button", async () => {
    const branches = "子丑寅卯辰巳午未申酉戌亥";
    rpcMocks.invokeUniversalBackendRpc.mockResolvedValue({
      ResultCode: 0,
      Result: {
        dateStr: "1990-01-01",
        timeStr: "12:00:00",
        lunar: { year: 1989, month: 12, day: 5 },
        palaceCards: Array.from(branches, (branch, index) => ({
          name: `第${index + 1}宫`,
          branch,
          stars: [`禽星：角木蛟${index}`],
        })),
        xianqin: {
          stars: { ming_xing: "角木蛟", shen_xing: "亢金龙", tai_xing: "氐土貉" },
          basic_info: { san_yuan: "上元", gender: "男" },
          palaces: { tai_gong: { branch: "寅" }, shen_gong: { branch: "辰" } },
        },
        sections: [{ title: "起盘", rows: [{ label: "性别", value: "男" }] }],
      },
    });

    render(
      <XianQinWorkbench
        chart={{
          kind: "xianqin",
          name: "演禽测试",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", gender: "male", latitude: 39.9, longitude: 116.4, options: {} },
          result: {},
        } as any}
      />,
    );

    const palaces = await screen.findAllByTestId("xianqin-palace");
    expect(palaces).toHaveLength(12);
    expect(palaces[0]).toHaveAttribute("role", "button");
    fireEvent.click(palaces[0]);
    expect(palaces[0]).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status", { name: "已选演禽宫位详览" })).toBeTruthy();

    const zoomBtn = screen.getByRole("button", { name: "放大盘面" });
    expect(zoomBtn.getAttribute("data-slot")).toBe("button");
  });

  it("FeiGongBoard 支持点击同心盘宫位查看宫位详览", async () => {
    const zhis = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
    const yuanShen = Object.fromEntries(zhis.map((z) => [z, "青龙"]));
    const tianXing = Object.fromEntries(zhis.map((z) => [z, "建"]));
    rpcMocks.calculateChartNative.mockResolvedValue({
      result: { liureng: { nongli: { dayGanZi: "甲子" }, fourColumns: { day: { ganzi: "甲子" }, time: { ganzi: "丙午" } } } },
    });
    rpcMocks.invokeCnyibuNativeResult
      .mockResolvedValueOnce("午")
      .mockResolvedValueOnce({
        qiZhi: "午",
        jianZhi: "午",
        longGong: 1,
        dayGan: "甲",
        dayZhi: "子",
        tianGan: { zhongGong: ["戊"], gongGan: { 1: ["甲"], 2: ["乙"], 3: ["丙"], 4: ["丁"], 6: ["己"], 7: ["庚"], 8: ["辛"], 9: ["壬"] } },
        baMen: { gongMen: { 1: "休", 2: "死", 3: "伤", 4: "杜", 6: "开", 7: "惊", 8: "生", 9: "景" } },
        yuanShen,
        tianXing,
      })
      .mockResolvedValue("飞宫文本");

    render(
      <FeiGongBoard
        chart={{
          kind: "feigong",
          name: "飞宫测试",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
          result: {},
        } as any}
      />,
    );

    const castBtn = screen.getAllByRole("button", { name: "定局" })[0];
    await waitFor(() => expect(castBtn).toBeEnabled());
    fireEvent.click(castBtn);

    const palaceHit = await screen.findByRole("button", { name: "1宫 坎 查宫" });
    fireEvent.click(palaceHit);
    expect(palaceHit).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("status", { name: "已选宫位详览" })).toHaveTextContent("1 坎宫");
  });
});
