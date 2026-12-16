import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  saveLocal: vi.fn(),
  invokeCnyibuNativeResult: vi.fn(),
}));

vi.mock("../src/archive/repository", () => ({
  archiveRepository: {
    saveLocal: mocks.saveLocal,
    listLocal: vi.fn().mockResolvedValue([]),
  },
}));

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({
  invokeCnyibuNativeResult: mocks.invokeCnyibuNativeResult,
}));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => false,
  calculateChartNative: vi.fn().mockRejectedValue(new Error("offline")),
  invokeUniversalBackendRpc: vi.fn().mockRejectedValue(new Error("offline")),
}));

import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { buildZeriPlainModel } from "../src/renderers/zeri/zeriPlainInsights";
import { TaiyiZeriWorkspace } from "../src/renderers/zeri/TaiyiZeriWorkspace";
import { ConditionBuilder, conditionNodeTypeLabel } from "../src/renderers/zeri/ConditionBuilder";
import { ZeriScanWorkbench } from "../src/renderers/zeri/ZeriScanWorkbench";
import { ZERI_CONDITION_REGISTRIES, type ZeriUiNode } from "../src/renderers/zeri/zeriRegistries";
import { qimenZeriSchemeStore } from "../src/platform/zeri/schemeStore.js";
import { CetianWorkbench } from "../src/renderers/cetian/CetianWorkbench";
import { YiZhangJingPanel } from "../src/renderers/yizhangjing/YiZhangJingPanel";
import { FenZhiSolarRing } from "../src/renderers/fenzhi/FenZhiSolarRing";
import EastAsiaBoard from "../src/renderers/eastasia/EastAsiaBoard.jsx";
import { buildEastAsiaModel } from "../src/platform/eastasia/model";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const CETIAN_NAMES = ["命宮", "財帛宮", "兄弟宮", "田宅宮", "男女宮", "奴僕宮", "妻妾宮", "疾厄宮", "遷移宮", "官祿宮", "福德宮", "相貌宮"];
const BRANCHES = "子丑寅卯辰巳午未申酉戌亥";
const CETIAN_PALACES = CETIAN_NAMES.map((name, index) => {
  const branch = (2 - index + 12) % 12;
  return {
    index,
    name,
    branch,
    branch_name: BRANCHES[branch],
    stem: 0,
    stem_name: "",
    stars: [index ? `星${index}` : "天祿"],
    aux_stars: [],
    brightness: index ? {} : { 天祿: "廟" },
    da_xian: `${index * 10 + 1}~${index * 10 + 10}`,
    da_xian_start: index * 10 + 1,
    sihua: {},
    flying_stars: {},
    patterns: [],
  };
});
const CETIAN_FULL = {
  coreChartAvailable: true,
  completeCetianAvailable: true,
  lunar_year: 1990,
  lunar_month: 1,
  lunar_day: 1,
  lunar_year_stem: 6,
  lunar_year_branch: 6,
  hour_branch: 6,
  ming_gong_branch: 2,
  shen_gong_branch: 4,
  ziwei_branch: 1,
  yin_yang: "陽",
  lunar_year_ganzhi: "庚午",
  lunar_month_name: "正月",
  lunar_day_name: "初一",
  hour_branch_name: "午時",
  solar_term_influence: "立春",
  sun_longitude_used: 224.654,
  palaces: CETIAN_PALACES,
  star_flight: {},
  active_patterns: [],
  missing_sections: [],
};

beforeEach(() => {
  localStorage.clear();
  resetStudioPreferencesForTest();
  mocks.saveLocal.mockReset().mockResolvedValue({ id: "case-1" });
  mocks.invokeCnyibuNativeResult.mockReset().mockImplementation(async (endpoint: string) => {
    if (endpoint.endsWith("full-chart")) return CETIAN_FULL;
    return {};
  });
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Wave 5 · 择日去重顶栏、扫描工作台与太乙存为事盘", () => {
  it("ZeriBoard 接管内嵌完整工作室（如太乙择日）时只渲染单个控制栏，不重复嵌套 DualPersonaStudioFrame", async () => {
    const host = {
      kind: "zeri",
      params: { date: "2026-10-17", time: "09:20:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "杭州" },
    };
    const { container } = render(
      <ZeriBoard chart={host} dateStr="2026-10-17" timeStr="09:20:00" zone="+08:00" initialTab="taiyizeri" externalTabs />,
    );
    await screen.findByLabelText("太乙择日工作台");
    expect(screen.queryByTestId("zeri-dual-studio")).toBeNull();
    expect(screen.getByTestId("taiyi-dual-studio")).toBeInTheDocument();
    expect(container.querySelectorAll(".xy-dual-frame")).toHaveLength(1);
    expect(container.querySelectorAll(".xy-studio-bar")).toHaveLength(1);
  });

  it("zeriPlainInsights 输出真实实时历象摘要，且不再引用不存在的「参数」或「按左侧择日时钟为准」", () => {
    const { model, summaryText } = buildZeriPlainModel({
      activeKey: "huanglizeri",
      activeLabel: "黄历择日",
      dateStr: "2026-10-17",
      timeStr: "09:20",
      zone: "+08:00",
    });
    const combined = JSON.stringify(model) + summaryText;
    expect(combined).not.toContain("按左侧择日时钟为准");
    expect(combined).not.toContain("展开顶栏「参数」");
    expect(combined).toContain("当日吉凶速览");
    expect(combined).toContain("2026-10-17");
  });

  it("TaiyiZeriWorkspace 补齐「存为事盘」能力并保存 zeri-taiyi-v1 事盘档案", async () => {
    const host = {
      kind: "zeri",
      params: { date: "2026-10-17", time: "09:20:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "杭州" },
    };
    render(<TaiyiZeriWorkspace chart={host} zone="+08:00" />);
    const saveTrigger = screen.getByRole("button", { name: "存为事盘" });
    fireEvent.click(saveTrigger);
    const dialog = await screen.findByRole("dialog", { name: "存为事盘" });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(mocks.saveLocal).toHaveBeenCalledTimes(1));
    const [chartPayload, meta] = mocks.saveLocal.mock.calls[0];
    expect(chartPayload.kind).toBe("zeri");
    expect(chartPayload.coreVersion).toBe("zeri-taiyi-v1");
    expect(meta.settings).toMatchObject({ schema: "zeri-taiyi-v1", module: "taiyizeri" });
  });

  it("ConditionBuilder 展示中文条件名称而非裸内部键 node.type", () => {
    const registry = ZERI_CONDITION_REGISTRIES.bazi;
    const tree: ZeriUiNode = {
      ...registry.newGroup("all"),
      children: [registry.newLeaf("zhi_relation")],
    };
    const { container } = render(<ConditionBuilder registry={registry} tree={tree} onChange={() => {}} />);
    const badge = screen.getByTestId("condition-type-badge");
    expect(badge.textContent).toBe(registry.types.zhi_relation.label);
    expect(container.textContent).not.toContain("zhi_relation");
    expect(conditionNodeTypeLabel(registry, "all")).toBe("且");
    expect(conditionNodeTypeLabel(registry, "any")).toBe("或");
    expect(conditionNodeTypeLabel(registry, "not")).toBe("非");
  });

  it("ZeriScanWorkbench 扫描过程中渲染进度条", async () => {
    let resolveScan!: (v: any) => void;
    const runScan = vi.fn(({ onProgress }: any) => {
      onProgress?.({ done: 4, total: 10, hits: 1, partial: [] });
      return new Promise((resolve) => { resolveScan = resolve; });
    });
    const registry = ZERI_CONDITION_REGISTRIES.qimen;
    const tree: ZeriUiNode = { ...registry.newGroup("all"), children: [registry.newLeaf("pattern_ji")] };
    render(
      <ZeriScanWorkbench
        label="奇门择日"
        registry={registry}
        uiTree={tree}
        options={{}}
        zone="+08:00"
        seedDate="2026-10-17"
        runScan={runScan}
        schemeStore={qimenZeriSchemeStore as any}
        schemeFileLabel="奇门择日方案"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "找局" }));
    const progressbar = await screen.findByRole("progressbar", { name: "择日扫描进度" });
    expect(progressbar).toHaveAttribute("aria-valuenow", "40");
    resolveScan({ intervals: [], truncated: false });
    await waitFor(() => expect(screen.queryByRole("progressbar", { name: "择日扫描进度" })).toBeNull());
  });
});

describe("Wave 5 · 策天与一掌经交互十二宫盘与文案清洁", () => {
  it("CetianWorkbench 支持点击宫位选中并高亮三方四正且联动右侧宫位详情", async () => {
    const chart = {
      kind: "cetian-yiyu",
      name: "策天",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
      result: {},
    } as any;
    render(<CetianWorkbench chart={chart} />);
    const grid = await screen.findByRole("region", { name: "策天十二宫" });
    const palaces = within(grid).getAllByTestId("cetian-palace");
    expect(palaces).toHaveLength(12);
    const mingPalace = palaces.find((el) => el.getAttribute("data-branch") === "2")!;
    fireEvent.click(mingPalace);
    expect(mingPalace).toHaveAttribute("aria-pressed", "true");
    expect(mingPalace).toHaveAttribute("data-palace-state", "selected");
    const opposite = palaces.find((el) => el.getAttribute("data-branch") === "8")!;
    expect(opposite).toHaveAttribute("data-palace-state", "opposite");
    const trineA = palaces.find((el) => el.getAttribute("data-branch") === "6")!;
    const trineB = palaces.find((el) => el.getAttribute("data-branch") === "10")!;
    expect(trineA).toHaveAttribute("data-palace-state", "trine");
    expect(trineB).toHaveAttribute("data-palace-state", "trine");
    expect(screen.getByTestId("cetian-selected-palace").textContent).toContain("对宫 申");
  });

  it("YiZhangJingPanel 支持点击宫位选中联动十二宫页签，且空态文案无 dateStr/timeStr/chart.bazi 泄露", () => {
    const emptyView = render(<YiZhangJingPanel />);
    const emptyText = emptyView.container.textContent || "";
    expect(emptyText).not.toContain("dateStr");
    expect(emptyText).not.toContain("timeStr");
    expect(emptyText).not.toContain("chart.bazi");
    expect(emptyText).toContain("请先填写出生日期与时间");
    emptyView.unmount();

    render(<YiZhangJingPanel dateStr="1985-06-20" timeStr="09:30:00" />);
    const board = screen.getByRole("region", { name: "一掌经十二宫盘" });
    const palaces = Array.from(board.querySelectorAll<HTMLElement>("[data-board-branch]"));
    expect(palaces).toHaveLength(12);
    const ziPalace = palaces.find((el) => el.getAttribute("data-board-branch") === "子")!;
    fireEvent.click(ziPalace);
    expect(ziPalace).toHaveAttribute("aria-pressed", "true");
    expect(ziPalace).toHaveAttribute("data-palace-state", "selected");
    const wuPalace = palaces.find((el) => el.getAttribute("data-board-branch") === "午")!;
    expect(wuPalace).toHaveAttribute("data-palace-state", "opposite");
    expect(screen.getByTestId("yizhangjing-selected-palace").textContent).toContain("子鼠");
    expect(screen.getByTestId("yizhangjing-tab-renshi")).toHaveAttribute("aria-selected", "true");
  });
});

describe("Wave 5 · 分至、东亚、九宫巴瓦与统摄法三主题令牌", () => {
  it("FenZhiSolarRing 未选中二十四节气圆点使用三主题 --xy-term-dot-* 令牌而非硬编码浅色 hex", () => {
    const { container } = render(
      <FenZhiSolarRing
        rows={[]}
        selectedTerm="春分"
        yearLabel="2026年"
        placeLabel="北京"
        onSelectTerm={() => {}}
        onOpenView={() => {}}
      />,
    );
    const dots = Array.from(container.querySelectorAll<SVGCircleElement>(".fenzhi-ring-dot"));
    expect(dots).toHaveLength(24);
    const unselectedDots = dots.filter((dot) => !dot.closest(".is-selected"));
    expect(unselectedDots).toHaveLength(23);
    for (const dot of unselectedDots) {
      expect(dot.style.fill).toMatch(/^var\(--xy-term-dot-(spring|summer|autumn|winter)\)$/);
    }
  });

  it("arts-workbench.css 继承 v2/tokens.css 三主题 --xy-mewa-* 令牌且零裸 hex 覆盖；EastAsiaBoard 交互提示与大字号生效", () => {
    const artsCss = readFileSync(path.resolve(process.cwd(), "src/renderers/arts/arts-workbench.css"), "utf8");
    expect(artsCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(artsCss).toContain("--xy-mewa-*");

    const tokensCss = readFileSync(path.resolve(process.cwd(), "src/styles/v2/tokens.css"), "utf8");
    for (const token of ["--xy-mewa-white", "--xy-mewa-black", "--xy-mewa-blue", "--xy-mewa-green", "--xy-mewa-yellow", "--xy-mewa-red", "--xy-mewa-cyan", "--xy-mewa-purple"]) {
      expect(tokensCss.split(token).length - 1, `${token} 应覆盖 ink/paper/snow 三主题`).toBeGreaterThanOrEqual(3);
    }

    const pure = JSON.parse(readFileSync(path.resolve(process.cwd(), "tests/fixtures/eastasia-zhufang-v314.json"), "utf8")).eastasia[0];
    const modelNoNatal = buildEastAsiaModel(pure.params, null, { fenyeVersion: "common", ichingMerge: "horizon", flowYear: 2026 }, Date.parse("2026-11-14T10:30:00Z"));
    const { rerender, container } = render(<EastAsiaBoard model={modelNoNatal} tab="iching" label="易卦星盘" />);
    expect(container.textContent).not.toContain("先在「占星」页");
    expect(container.textContent).not.toContain(",");

    const modelWithNatal = buildEastAsiaModel(pure.params, { chart: pure.chart }, { fenyeVersion: "common", ichingMerge: "horizon", flowYear: 2026 }, Date.parse("2026-11-14T10:30:00Z"));
    rerender(<EastAsiaBoard model={modelWithNatal} tab="iching" label="易卦星盘" />);
    const ichingTexts = Array.from(container.querySelectorAll("svg text"));
    expect(ichingTexts.length).toBeGreaterThan(0);
    for (const el of ichingTexts) {
      expect(Number(el.getAttribute("font-size"))).toBeGreaterThanOrEqual(17);
    }
    const sunNode = container.querySelector('[role="button"][aria-label*="太阳"]')!;
    fireEvent.click(sunNode);
    expect(screen.getByTestId("eastasia-selection-tip").textContent).toContain("太阳");
  });

  it("tongshefa-panel.css 声明动效过渡与 prefers-reduced-motion / hover 守卫", () => {
    const css = readFileSync(path.resolve(process.cwd(), "src/renderers/tongshefa/tongshefa-panel.css"), "utf8");
    expect(css).toContain("transition:");
    expect(css).toContain("@media (hover: hover)");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
  });
});
