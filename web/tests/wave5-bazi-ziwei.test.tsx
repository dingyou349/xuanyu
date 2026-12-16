// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BaZiAncientBoard } from "../src/renderers/bazi/BaZiAncientBoard";
import { BaZiLuckFlowPanel } from "../src/renderers/bazi/BaZiLuckFlowPanel";
import { BaZiSettingsSidebar, DEFAULT_BAZI_OPT } from "../src/renderers/bazi/BaZiSettingsSidebar";
import { BaZiStudio } from "../src/renderers/bazi/BaZiStudio";
import { ZiWeiCustomBrightnessEditor, ZiWeiCustomSihuaEditor } from "../src/renderers/ziwei/ZiWeiCustomTablesPanel";
import { siHuaTableFor } from "../src/renderers/ziwei/ziweiDisplayOverrides";
import { getLayerSihua, emptyLuckSel } from "../src/renderers/ziwei/ziweiLuck";
import { ZiWeiLuckPanel } from "../src/renderers/ziwei/ZiWeiLuckPanel";
import { ZiWeiMobileCards } from "../src/renderers/ziwei/ZiWeiMobileCards";
import { ZiWeiMobilePalaceDrawer } from "../src/renderers/ziwei/ZiWeiMobilePalaceDrawer";
import { buildPlainLuckOverview } from "../src/renderers/ziwei/ziweiPlainGuide";
import { ZiWeiRulePanel } from "../src/renderers/ziwei/ZiWeiRulePanel";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

const SAMPLE_ZIWEI_HOUSES: any[] = [
  {
    name: "命宫",
    ganzi: "庚子",
    isLife: true,
    direction: [5, 14],
    starsMain: [{ name: "太阳", starlight: "陷" }],
    starsAssist: [{ name: "文曲", starlight: "得" }],
    starsEvil: [{ name: "擎羊", starlight: "陷" }],
  },
  { name: "父母宫", ganzi: "辛丑", direction: [15, 24], starsMain: [{ name: "武曲", starlight: "庙" }] },
  { name: "福德宫", ganzi: "壬寅", direction: [25, 34], starsMain: [{ name: "天同", starlight: "平" }] },
  { name: "田宅宫", ganzi: "癸卯", direction: [35, 44], starsMain: [{ name: "太阴", starlight: "旺" }] },
  { name: "官禄宫", ganzi: "甲辰", direction: [45, 54], starsMain: [{ name: "天府", starlight: "庙" }] },
  { name: "交友宫", ganzi: "乙巳", direction: [55, 64], starsMain: [{ name: "天相", starlight: "得" }] },
  { name: "迁移宫", ganzi: "丙午", direction: [65, 74], starsMain: [{ name: "紫微", starlight: "庙" }] },
  { name: "疾厄宫", ganzi: "丁未", direction: [75, 84], starsMain: [{ name: "天机", starlight: "陷" }] },
  { name: "财帛宫", ganzi: "戊申", direction: [85, 94], starsMain: [{ name: "贪狼", starlight: "平" }] },
  { name: "子女宫", ganzi: "己酉", direction: [95, 104], starsMain: [{ name: "巨门", starlight: "旺" }] },
  { name: "夫妻宫", ganzi: "庚戌", direction: [105, 114], starsMain: [{ name: "天梁", starlight: "庙" }] },
  { name: "兄弟宫", ganzi: "辛亥", direction: [115, 124], starsMain: [{ name: "破军", starlight: "得" }] },
];

const SAMPLE_ZIWEI_CHART: any = {
  birth: "1990-01-01 12:00:00",
  gender: "male",
  yearGan: "己",
  yearZi: "巳",
  yearPolar: "阴",
  wuxingJuText: "金四局",
  lifeHouseIndex: 0,
  bodyHouseIndex: 0,
  houses: SAMPLE_ZIWEI_HOUSES,
};

const SAMPLE_BAZI_RESULT: any = {
  gender: 1,
  fourColumns: {
    year: { stem: { cell: "甲" }, branch: { cell: "子" }, ganzi: "甲子", naying: "海中金", tenGod: "比肩" },
    month: { stem: { cell: "丙" }, branch: { cell: "寅" }, ganzi: "丙寅", naying: "炉中火", tenGod: "食神" },
    day: { stem: { cell: "甲" }, branch: { cell: "午" }, ganzi: "甲午", naying: "砂中金", tenGod: "日主" },
    time: { stem: { cell: "庚" }, branch: { cell: "申" }, ganzi: "庚申", naying: "石榴木", tenGod: "七杀" },
  },
  gejuYongShen: {
    schools: [
      { school: "扶抑派", verdict: "身强", xi: ["金", "水"], ji: ["木", "火"], note: "" },
      { school: "通关派", verdict: "金木交战", xi: ["水"], ji: ["土"], note: "取水通关" },
    ],
  },
  direction: [
    {
      startYear: 2020,
      age: 10,
      mainDirect: { stem: { cell: "丁" }, branch: { cell: "卯" }, ganzi: "丁卯", naying: "炉中火" },
      subDirect: [
        { year: 2024, age: 14, stem: { cell: "甲" }, branch: { cell: "辰" }, ganzi: "甲辰", naying: "覆灯火" },
        { year: 2025, age: 15, stem: { cell: "壬" }, branch: { cell: "子" }, ganzi: "壬子", naying: "桑柘木" },
      ],
    },
  ],
};

describe("Wave 5 · 紫微运限四化流派一致与视觉网格/移动端交互", () => {
  it("getLayerSihua、buildPlainLuckOverview 与 ZiWeiLuckPanel 均遵循 activeSiHuaMap（流派/自定义四化）", () => {
    const zhongzhou = siHuaTableFor("zhongzhou");
    const beipai = siHuaTableFor("beipai");

    // 庚干：通用(beipai)为 太阳禄/武曲权/太阴科/天同忌；中州派(zhongzhou)为 太阳禄/武曲权/天府科/天同忌
    const defaultGeng = getLayerSihua(SAMPLE_ZIWEI_CHART, "庚", beipai);
    const zhongzhouGeng = getLayerSihua(SAMPLE_ZIWEI_CHART, "庚", zhongzhou);
    expect(defaultGeng.find((x) => x.hua === "科")?.star).toBe("太阴");
    expect(zhongzhouGeng.find((x) => x.hua === "科")?.star).toBe("天府");

    // 自定义四化表同样生效
    const customMap = { ...beipai, 庚: ["紫微", "天机", "天梁", "破军"] as [string, string, string, string] };
    const customGeng = getLayerSihua(SAMPLE_ZIWEI_CHART, "庚", customMap);
    expect(customGeng.map((x) => `${x.star}${x.hua}`)).toEqual(["紫微禄", "天机权", "天梁科", "破军忌"]);

    // 简明运势 buildPlainLuckOverview 同步读取自定义/流派四化表
    const luckSel = {
      ...emptyLuckSel(),
      liunian: {
        id: "ln-2030",
        level: "liunian" as const,
        mingIndex: 0,
        ganzi: "庚戌",
        gan: "庚",
        zhi: "戌",
        top: "2030",
        sub: "庚戌",
        year: 2030,
        age: 41,
      },
    };
    const plainZhongzhou = buildPlainLuckOverview(SAMPLE_ZIWEI_CHART, luckSel, zhongzhou);
    expect(plainZhongzhou.highlights.find((h) => h.hua === "科")?.star).toBe("天府");

    // 专业运限面板 ZiWeiLuckPanel 同步展示流派四化（中州派 庚干化科为天府）
    const { container } = render(
      <ZiWeiLuckPanel
        chart={SAMPLE_ZIWEI_CHART}
        value={luckSel}
        onChange={vi.fn()}
        sihuaMap={zhongzhou}
      />,
    );
    const huaChips = Array.from(container.querySelectorAll(".hua-chip")).map((el) => el.textContent || "");
    expect(huaChips.some((txt) => txt.includes("科") && txt.includes("天府"))).toBe(true);
  });

  it("ZiWeiMobilePalaceDrawer 与 ZiWeiMobileCards 展示吉辅星四化并支持点击星曜打开读星卡", () => {
    const houseByZi = new Map<number, any>(SAMPLE_ZIWEI_HOUSES.map((h, i) => [i, h]));
    const getStarHuaBadges = (starName: string) =>
      starName === "文曲"
        ? [{ type: "忌" }]
        : starName === "太阳"
          ? [{ type: "禄" }]
          : [];
    const onSelectStar = vi.fn();

    render(
      <ZiWeiMobilePalaceDrawer
        open
        onClose={vi.fn()}
        currentHouse={SAMPLE_ZIWEI_HOUSES[0]}
        selectedZi={0}
        onSelectZi={vi.fn()}
        houseByZi={houseByZi}
        sangheDuiGong={{ dui: 6, san1: 4, san2: 8 }}
        getStarHuaBadges={getStarHuaBadges}
        onSelectStar={onSelectStar}
      />,
    );

    const assistBtn = screen.getByRole("button", { name: /文曲.*忌/ });
    expect(assistBtn).toBeInTheDocument();
    fireEvent.click(assistBtn);
    expect(onSelectStar).toHaveBeenCalledWith(
      expect.objectContaining({ starName: "文曲", sihuaBadges: [{ type: "忌" }] }),
    );
    expect(screen.getByTestId("ziwei-star-inspector-card")).toBeInTheDocument();

    cleanup();

    const onCardSelectStar = vi.fn();
    render(
      <ZiWeiMobileCards
        chartData={SAMPLE_ZIWEI_CHART}
        selectedZi={0}
        onSelectZi={vi.fn()}
        mobileView="cards"
        getStarHuaBadges={getStarHuaBadges}
        onSelectStar={onCardSelectStar}
      />,
    );
    const cardAssistBtn = screen.getByRole("button", { name: /文曲.*忌/ });
    expect(cardAssistBtn.closest("button")).toBe(cardAssistBtn);
    fireEvent.click(cardAssistBtn);
    expect(onCardSelectStar).toHaveBeenCalledWith(
      expect.objectContaining({ starName: "文曲", sihuaBadges: [{ type: "忌" }] }),
    );
  });

  it("ZiWeiCustomBrightnessEditor 提供星曜×地支可视化亮度网格，且零 JSON / 本地存储术语泄漏", () => {
    const onSave = vi.fn(() => false);
    const { container } = render(
      <ZiWeiCustomBrightnessEditor
        initialTable={null}
        chartStars={[{ name: "太阳", branch: "子", starlight: "陷" }, { name: "太阴", branch: "丑", starlight: "庙" }]}
        onSave={onSave}
        onCancel={vi.fn()}
      />,
    );

    expect(screen.getByRole("region", { name: "星曜与地支亮度网格选择器" })).toBeInTheDocument();
    // 选中「旺」画笔并点选「太阴 × 丑」
    fireEvent.click(screen.getByRole("button", { name: "旺" }));
    fireEvent.click(screen.getByRole("button", { name: "太阴在丑宫亮度：默认" }));
    expect(screen.getByRole("button", { name: "太阴在丑宫亮度：旺" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "保存自定义亮度" }));
    expect(onSave).toHaveBeenCalledWith({ 太阴: { 丑: "旺" } });

    // 即使持久化返回 false 或展开导入/导出，也无任何 JSON / 本地存储术语
    fireEvent.click(screen.getByRole("button", { name: "导入/导出配置" }));
    expect(container.textContent).not.toMatch(/JSON|本地存储/i);

    cleanup();
    const { container: sihuaContainer } = render(
      <ZiWeiCustomSihuaEditor
        initialTable={siHuaTableFor("beipai")}
        presetTable={siHuaTableFor("beipai")}
        onSave={() => false}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    expect(sihuaContainer.textContent).not.toMatch(/JSON|本地存储/i);
  });

  it("ZiWeiStudio 设置抽屉不出现双标题/双关闭按钮，且资料参考无「直跳左盘」文案", () => {
    render(
      <ZiWeiStudio
        chart={{
          id: "zw-w5",
          kind: "ziwei",
          name: "抽屉验证",
          coreVersion: "test",
          calculatedAt: "",
          params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" },
          result: { chart: SAMPLE_ZIWEI_CHART },
        } as any}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "紫微参数设置" }));
    const drawer = screen.getByRole("dialog", { name: "紫微参数设置抽屉" });
    expect(drawer.querySelector('[data-workbench-settings="sheet"]')).not.toBeNull();
    expect(drawer.querySelector(".ziwei-set-header")).toBeNull();
    expect(within(drawer).getAllByRole("button", { name: /关闭/ })).toHaveLength(1);

    cleanup();
    const { container } = render(
      <ZiWeiRulePanel sihuaMap={siHuaTableFor("beipai")} birthYearGan="己" />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "十二宫论" }));
    expect(container.textContent).not.toContain("直跳左盘");
    expect(container.textContent).toContain("定位命盘宫位");
    fireEvent.click(screen.getByRole("radio", { name: "主辅星情" }));
    expect(container.textContent).not.toContain("直跳左盘");
    expect(container.textContent).toContain("定位命盘宫位");
  });
});

describe("Wave 5 · 八字样式令牌、古法通关、流年喜忌响应与设置一致性", () => {
  it("bazi-legacy-original.css 彻底清除未定义变量与裸色值，bazi-studio.css 回归 --xy-wuxing-* 语义令牌", () => {
    const legacyCss = readFileSync(
      resolve(process.cwd(), "src/styles/modules/bazi/bazi-legacy-original.css"),
      "utf8",
    );
    expect(legacyCss).not.toContain("--bg-secondary");
    expect(legacyCss).not.toContain("--border-color");
    expect(legacyCss).not.toContain("--panel-bg");
    expect(legacyCss).not.toMatch(/#202530|#1c2430|#ddd\b/i);

    const studioCss = readFileSync(
      resolve(process.cwd(), "src/styles/modules/bazi/bazi-studio.css"),
      "utf8",
    );
    expect(studioCss).toContain("--horosa-bazi-earth: var(--xy-wuxing-earth)");
    expect(studioCss).toContain("--horosa-bazi-metal: var(--xy-wuxing-metal)");
    expect(studioCss).not.toContain(".xy-main:has(.bazi-studio-card)");
    expect(studioCss).not.toContain("--xy-z-raised");
  });

  it("BaZiAncientBoard 选择 tongguan 时正确展示「通关取用」及喜忌", () => {
    render(<BaZiAncientBoard baziResult={SAMPLE_BAZI_RESULT} school="tongguan" showSchoolMarks />);
    expect(screen.getByText(/通关取用/)).toBeInTheDocument();
    expect(screen.getByText("喜 水")).toBeInTheDocument();
    expect(screen.getByText("忌 土")).toBeInTheDocument();
  });

  it("BaZiLuckFlowPanel 在切换流派喜忌五行后立即刷新流年喜/忌圆点", () => {
    const { container, rerender } = render(
      <BaZiLuckFlowPanel
        baziResult={SAMPLE_BAZI_RESULT}
        selectedLuckIdx={0}
        onSelectLuckIdx={vi.fn()}
        selectedYearIdx={0}
        onSelectYearIdx={vi.fn()}
        xiElements={["水"]}
        jiElements={["木"]}
      />,
    );
    const liunianStrip = container.querySelector(".level-liunian") as HTMLElement;
    // 2024 甲辰（木土 -> 偏忌）, 2025 壬子（水水 -> 偏喜）
    expect(liunianStrip.querySelectorAll(".flow-card-tone-dot.is-ji")).toHaveLength(1);
    expect(liunianStrip.querySelectorAll(".flow-card-tone-dot.is-xi")).toHaveLength(1);

    // 切换主用流派：改喜木、忌水，流年喜忌圆点应立即翻转
    rerender(
      <BaZiLuckFlowPanel
        baziResult={SAMPLE_BAZI_RESULT}
        selectedLuckIdx={0}
        onSelectLuckIdx={vi.fn()}
        selectedYearIdx={0}
        onSelectYearIdx={vi.fn()}
        xiElements={["木"]}
        jiElements={["水"]}
      />,
    );
    const cards = Array.from(liunianStrip.querySelectorAll(".flow-card-item"));
    expect(cards[0].querySelector(".flow-card-tone-dot.is-xi")).not.toBeNull();
    expect(cards[1].querySelector(".flow-card-tone-dot.is-ji")).not.toBeNull();
  });

  it("BaZiStudio 盘面高频开关持久化至 baziopt，古法盘隐藏干支合冲，设置页使用 Switch 开关", () => {
    const onSetStyle = vi.fn();
    const { rerender } = render(
      <BaZiStudio
        baziResult={SAMPLE_BAZI_RESULT}
        columns={SAMPLE_BAZI_RESULT.fourColumns}
        chartName="测试八字"
        chartParams={{ gender: 1 }}
        baziChartStyle="fine"
        setBaziChartStyle={onSetStyle}
      />,
    );
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    const relBtn = screen.getByRole("button", { name: "干支合冲" });
    fireEvent.click(relBtn);
    expect(JSON.parse(localStorage.getItem("baziopt") || "{}")).toMatchObject({ showRelations: false });

    rerender(
      <BaZiStudio
        baziResult={SAMPLE_BAZI_RESULT}
        columns={SAMPLE_BAZI_RESULT.fourColumns}
        chartName="测试八字"
        chartParams={{ gender: 1 }}
        baziChartStyle="ancient"
        setBaziChartStyle={onSetStyle}
      />,
    );
    expect(screen.queryByRole("button", { name: "干支合冲" })).toBeNull();

    cleanup();
    const onUpdate = vi.fn();
    render(
      <BaZiSettingsSidebar
        chartData={{ params: {} }}
        baziOpt={DEFAULT_BAZI_OPT}
        onUpdateBaziOpt={onUpdate}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "显示" }));
    for (const label of ["刑冲破害", "神煞", "流派标记", "小运"]) {
      expect(screen.getByRole("switch", { name: label })).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("switch", { name: "神煞" }));
    expect(onUpdate).toHaveBeenLastCalledWith(expect.objectContaining({ showShenSha: false }));
  });
});
