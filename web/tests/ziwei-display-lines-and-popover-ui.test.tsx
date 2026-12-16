import React, { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, test, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZiWeiStudio } from "../src/renderers/ziwei/ZiWeiStudio";
import { ZiWeiGridMatrix } from "../src/renderers/ziwei/ZiWeiGridMatrix";
import { ZiWeiSettingsSidebar } from "../src/renderers/ziwei/ZiWeiSettingsSidebar";
import { ZiWeiStarPopover } from "../src/renderers/ziwei/ZiWeiStarPopover";
import { buildBrightnessTemplate, validateSihuaDraft } from "../src/renderers/ziwei/ziweiDisplayOverrides";
import { DI_ZI, getPalaceCenterPct, type ZiWeiChartData, type ZiWeiHouseData } from "../src/renderers/ziwei/ziweiConstants";
import { detectPatterns, opToText } from "../src/renderers/ziwei/ziweiPatterns";
import { detectPatterns as detectZeriPatterns } from "../src/platform/zeri/ziweiPatterns.js";
import { getFlowStars } from "../src/renderers/ziwei/ziweiLuck";
import { getFlowStars as getSnapshotFlowStars } from "../src/ai/original/eastern/ziweiVerbatim/ZiWeiHelper";
import { getZiWeiStarInfo } from "../src/renderers/ziwei/ziweiStarInfo";
import { ZIWEI_CONDITION_TYPES, makeZiweiZeriEvalCtx } from "../src/platform/zeri/ziweiZeriConditionTypes.js";
import type { Chart } from "../src/types";
import { chooseSelectOption, chooseSelectValue } from "./helpers/select";

beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });

const mockHouses = [
  { name: "命宫", ganzi: "庚子", isLife: true, phase: "帝旺", direction: [5, 14] as [number, number], smallDirection: [1, 13, 25, 37], starsMain: [{ name: "太阳", starlight: "庙" }] },
  { name: "父母宫", ganzi: "辛丑", phase: "衰", direction: [15, 24] as [number, number], starsMain: [{ name: "太阴", starlight: "陷" }] },
  { name: "福德宫", ganzi: "壬寅", phase: "病", direction: [25, 34] as [number, number], starsMain: [{ name: "贪狼", starlight: "平" }] },
  { name: "田宅宫", ganzi: "癸卯", phase: "死", direction: [35, 44] as [number, number], starsMain: [{ name: "天同", starlight: "旺" }] },
  { name: "官禄宫", ganzi: "庚辰", phase: "墓", direction: [45, 54] as [number, number], starsMain: [{ name: "武曲", starlight: "庙" }] },
  { name: "交友宫", ganzi: "乙巳", phase: "绝", direction: [55, 64] as [number, number], starsMain: [{ name: "天梁", starlight: "庙" }] },
  { name: "迁移宫", ganzi: "甲午", phase: "胎", direction: [65, 74] as [number, number], starsMain: [{ name: "七杀", starlight: "旺" }] },
  { name: "疾厄宫", ganzi: "乙未", phase: "养", direction: [75, 84] as [number, number], starsMain: [{ name: "天相", starlight: "得" }] },
  { name: "财帛宫", ganzi: "丙申", phase: "长生", direction: [85, 94] as [number, number], starsMain: [{ name: "廉贞", starlight: "平" }] },
  { name: "子女宫", ganzi: "丁酉", phase: "沐浴", direction: [95, 104] as [number, number], starsMain: [{ name: "巨门", starlight: "庙" }] },
  { name: "夫妻宫", ganzi: "戊戌", phase: "冠带", direction: [105, 114] as [number, number], starsMain: [{ name: "天机", starlight: "平" }] },
  { name: "兄弟宫", ganzi: "己亥", phase: "临官", isBody: true, direction: [115, 124] as [number, number], starsMain: [{ name: "破军", starlight: "旺" }] },
];

const mockChart: Chart = {
  id: "test-ziwei-custom-display", name: "自定义显示测试盘", kind: "ziwei", coreVersion: "1.0", calculatedAt: "2026-10-20T00:00:00Z",
  params: { date: "1990-05-15", time: "14:30:00", zone: "+08:00", latitude: 39.9042, longitude: 116.4074, gender: "male" },
  result: {
    chart: {
      birth: "1990-05-15 14:30:00", yearGan: "庚", yearZi: "午", gender: "male", yearPolar: "阳", wuxingJuText: "金四局",
      lifeMaster: "太阳", bodyMaster: "火星", zidou: "寅", doujun: "申",
      nongli: { year: "庚午", month: "四月", day: "廿一", time: "未" }, fourPillars: { year: "庚午", month: "辛巳", day: "己未", time: "辛未" }, houses: mockHouses,
    },
  },
};

const SIHUA_STORAGE_KEY = "ziweiSihuaCustom";
const BRIGHTNESS_STORAGE_KEY = "ziweiBrightnessCustom";
const houseCell = (name: string, branch: string) => screen.getByRole("button", { name: new RegExp(`${name}，地支${branch}`) });
const bornBadgeHouses = (huaType: string) =>
  Array.from(document.querySelectorAll(`[data-hua-kind="born"][data-hua-type="${huaType}"]`))
    .map((node) => node.closest('[role="button"]')?.getAttribute("aria-label") || "");

const openSettingsDrawer = () => {
  const trigger = screen.queryByRole("button", { name: "紫微参数设置" });
  if (trigger && !screen.queryByTestId("ziwei-settings-sidebar")) fireEvent.click(trigger);
  const expandPro = screen.queryByRole("button", { name: /展开专业流派与传本算法/ });
  if (expandPro) fireEvent.click(expandPro);
  const schoolTab = screen.queryByRole("tab", { name: "流派" });
  if (schoolTab && schoolTab.getAttribute("aria-selected") !== "true") fireEvent.click(schoolTab);
};
const closeSettingsDrawer = () => {
  const dialog = screen.queryByRole("dialog", { name: "紫微参数设置抽屉" });
  const closeBtn = dialog?.querySelector<HTMLButtonElement>('button[aria-label*="关闭"]');
  if (closeBtn) fireEvent.click(closeBtn);
};
const openSihuaCustomEditor = () => { openSettingsDrawer(); chooseSelectValue("十干四化流派", "custom"); return screen.getByTestId("ziwei-custom-sihua-editor"); };
const openBrightnessCustomEditor = () => { openSettingsDrawer(); chooseSelectValue("星曜庙旺体系", "custom"); return screen.getByTestId("ziwei-custom-brightness-editor"); };

describe("自定义十干四化（显示层）", () => {
  test("保存后生年四化徽标立即按自定义表渲染、写入原版 localStorage 键且不重排盘", () => {
    const onRecalculate = vi.fn();
    const originalChartJson = JSON.stringify((mockChart.result as any).chart);
    const { unmount } = render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);
    const editor = openSihuaCustomEditor();
    expect(editor).toBeInTheDocument();
    expect(editor.closest(".xuanyu-field-block")?.className).toContain("ziwei-field-wide");
    expect((screen.getByLabelText("庚-禄") as HTMLInputElement).value).toBe("太阳");
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("太阴");
    fireEvent.change(screen.getByLabelText("庚-科"), { target: { value: "天机" } });
    fireEvent.change(screen.getByLabelText("庚-忌"), { target: { value: "太阴" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    const stored = JSON.parse(localStorage.getItem(SIHUA_STORAGE_KEY) || "null");
    expect(stored["庚"]).toEqual(["太阳", "武曲", "天机", "太阴"]);
    expect(Object.keys(stored)).toHaveLength(10);
    expect(screen.getByText(/盘面四化徽标已即时更新/)).toBeInTheDocument();
    expect(bornBadgeHouses("科").some((n) => n.includes("夫妻宫"))).toBe(true);
    expect(bornBadgeHouses("科").some((n) => n.includes("父母宫"))).toBe(false);
    expect(bornBadgeHouses("忌").some((n) => n.includes("父母宫"))).toBe(true);
    expect(onRecalculate).not.toHaveBeenCalled();
    expect(JSON.stringify((mockChart.result as any).chart)).toBe(originalChartJson);
    unmount();
    render(<ZiWeiStudio chart={mockChart} />);
    expect(bornBadgeHouses("科").some((n) => n.includes("父母宫"))).toBe(true);
    openSihuaCustomEditor();
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("天机");
    expect(bornBadgeHouses("科").some((n) => n.includes("夫妻宫"))).toBe(true);
  });

  test("非法表拒绝保存并明确提示（空星名 / 同行重复），徽标不受影响", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);
    openSihuaCustomEditor();
    fireEvent.change(screen.getByLabelText("甲-禄"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    expect(screen.getByRole("alert").textContent).toContain("「甲」行存在空星名");
    expect(localStorage.getItem(SIHUA_STORAGE_KEY)).toBeNull();
    expect(bornBadgeHouses("科").some((n) => n.includes("父母宫"))).toBe(true);
    fireEvent.change(screen.getByLabelText("甲-禄"), { target: { value: "廉贞" } });
    fireEvent.change(screen.getByLabelText("庚-科"), { target: { value: "太阳" } });
    fireEvent.click(screen.getByRole("button", { name: "保存自定义四化" }));
    expect(screen.getByRole("alert").textContent).toContain("「庚」行的四化星名不可重复");
    expect(localStorage.getItem(SIHUA_STORAGE_KEY)).toBeNull();
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("坏 localStorage 回退通用表并在侧栏提示", () => {
    localStorage.setItem(SIHUA_STORAGE_KEY, "{not-json");
    render(<ZiWeiStudio chart={mockChart} />);
    openSettingsDrawer();
    expect(screen.getByText(/本地自定义四化表数据损坏，已回退通用飞星派表/)).toBeInTheDocument();
    expect(bornBadgeHouses("科").some((n) => n.includes("父母宫"))).toBe(true);
    openSihuaCustomEditor();
    expect((screen.getByLabelText("庚-科") as HTMLInputElement).value).toBe("太阴");
  });

  test("纯校验：缺少任一天干即拒绝（10 干齐全）", () => {
    const result = validateSihuaDraft({ 甲: ["廉贞", "破军", "武曲", "太阳"] });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.errors.join("\n")).toContain("「乙」行缺失");
      expect(result.errors.length).toBe(9);
    }
  });
});

describe("自定义庙旺亮度（显示层）", () => {
  test("部分覆盖：命中格用自定义亮度，未覆盖星曜回退「经典通用」内置表，且不重排盘", () => {
    const onRecalculate = vi.fn();
    render(<ZiWeiStudio chart={mockChart} onRecalculate={onRecalculate} />);
    const brightnessEditor = openBrightnessCustomEditor();
    expect(brightnessEditor.closest(".xuanyu-field-block")?.className).toContain("ziwei-field-wide");
    expect(within(brightnessEditor).getAllByText(/未覆盖的星曜\/地支回退「经典通用」内置表/).length).toBeGreaterThan(0);
    fireEvent.click(within(brightnessEditor).getByRole("button", { name: "旺" }));
    fireEvent.click(within(brightnessEditor).getByRole("button", { name: "太阴在丑宫亮度：默认" }));
    expect(within(brightnessEditor).getByRole("button", { name: "太阴在丑宫亮度：旺" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "保存自定义亮度" }));
    expect(JSON.parse(localStorage.getItem(BRIGHTNESS_STORAGE_KEY) || "null")).toEqual({ 太阴: { 丑: "旺" } });
    expect(screen.getByText(/已覆盖 1 颗星、1 个星\/支格/)).toBeInTheDocument();
    closeSettingsDrawer();
    expect(houseCell("父母宫", "丑").querySelector(".star-light")?.textContent).toBe("旺");
    expect(houseCell("命宫", "子").querySelector(".star-light")?.textContent).toBe("陷");
    expect(onRecalculate).not.toHaveBeenCalled();
  });

  test("非法亮度配置 / 非法档位拒绝保存并明确提示", () => {
    render(<ZiWeiStudio chart={mockChart} />);
    const brightnessEditor = openBrightnessCustomEditor();
    fireEvent.click(within(brightnessEditor).getByRole("button", { name: "导入/导出配置" }));
    const textarea = within(brightnessEditor).getByLabelText("自定义亮度配置文本") as HTMLTextAreaElement;
    fireEvent.change(textarea, { target: { value: "{broken" } });
    fireEvent.click(within(brightnessEditor).getByRole("button", { name: "应用导入配置" }));
    expect(screen.getByRole("alert").textContent).toContain("配置格式有误");
    fireEvent.change(textarea, { target: { value: JSON.stringify({ 太阳: { 子: "超亮" } }) } });
    fireEvent.click(within(brightnessEditor).getByRole("button", { name: "应用导入配置" }));
    expect(screen.getByRole("alert").textContent).toContain("亮度「超亮」不合法");
    expect(localStorage.getItem(BRIGHTNESS_STORAGE_KEY)).toBeNull();
  });

  test("模板只收录本盘真实亮度，缺失/非法亮度不补「平」", () => {
    expect(buildBrightnessTemplate([
      { name: "太阳", branch: "子", starlight: "庙" },
      { name: "太阴", branch: "丑", starlight: "" },
      { name: "贪狼", branch: "寅" },
      { name: "天同", branch: "卯", starlight: "超亮" },
    ])).toEqual({ 太阳: { 子: "庙" } });
  });

  test("坏 localStorage 回退内置表并在侧栏提示", () => {
    localStorage.setItem(BRIGHTNESS_STORAGE_KEY, "{not-json");
    render(<ZiWeiStudio chart={mockChart} />);
    openSettingsDrawer();
    expect(screen.getByText(/本地自定义亮度表数据损坏，已回退内置庙旺表/)).toBeInTheDocument();
    openBrightnessCustomEditor();
    closeSettingsDrawer();
    expect(houseCell("命宫", "子").querySelector(".star-light")?.textContent).toBe("陷");
    expect(localStorage.getItem(BRIGHTNESS_STORAGE_KEY)).toBe("{not-json");
  });
});

describe("紫微盘会照和对宫飞化连线", () => {
  const names = ["命宫", "父母宫", "福德宫", "田宅宫", "官禄宫", "交友宫", "迁移宫", "疾厄宫", "财帛宫", "子女宫", "夫妻宫", "兄弟宫"];
  const houses: ZiWeiHouseData[] = DI_ZI.map((zi, i) => ({
    name: names[i], ganzi: `${i === 0 ? "甲" : i === 6 ? "庚" : "乙"}${zi}`, isLife: i === 0, direction: [i * 10 + 1, i * 10 + 10],
    starsMain: i === 0 ? [{ name: "太阴" }, { name: "天同" }] : i === 6 ? [{ name: "廉贞" }, { name: "破军" }] : [], starsAssist: [],
  }));
  function Matrix({ mode = 1, showOpposite = true }: { mode?: 0 | 1; showOpposite?: boolean }) {
    const [selected, setSelected] = useState(0);
    const relations = { dui: (selected + 6) % 12, san1: (selected + 4) % 12, san2: (selected + 8) % 12 };
    return <ZiWeiGridMatrix
      chartData={{ houses }} houseByZi={new Map(houses.map((house, i) => [i, house]))} selectedZi={selected} onSelectZi={setSelected}
      selectedLimitIdx={null} sangheDuiGong={relations} centerPos={getPalaceCenterPct(selected)} duiPos={getPalaceCenterPct(relations.dui)}
      san1Pos={getPalaceCenterPct(relations.san1)} san2Pos={getPalaceCenterPct(relations.san2)} birthYearGan="甲" getStarHuaBadges={() => []}
      chartType={mode} showSfszLine={showOpposite}
    />;
  }
  const arrows = () => Array.from(document.querySelectorAll<SVGLineElement>("[data-ziwei-opposite-hua]"));
  const arrowFor = (from: string, to: string, hua: string) => arrows().find((a) => a.dataset.from === from && a.dataset.to === to && a.dataset.hua === hua);

  test("四化盘选宫后显示对应的三合线，换宫时更新", () => {
    render(<Matrix />);
    const initial = screen.getByRole("img", { name: "三合会照：命宫、官禄宫、财帛宫" }).querySelector("polygon")?.getAttribute("points");
    fireEvent.click(screen.getByRole("button", { name: "田宅宫，地支卯" }));
    expect(screen.getByRole("img", { name: "三合会照：田宅宫、疾厄宫、兄弟宫" }).querySelector("polygon")?.getAttribute("points")).not.toBe(initial);
  });

  test("只把宫干所化的对宫主辅星画为有方向的箭头，双向多星各自保留", () => {
    render(<Matrix mode={0} showOpposite={false} />);
    expect(arrows()).toHaveLength(4);
    expect(arrowFor("子", "午", "禄")).toHaveAttribute("data-star", "廉贞");
    expect(arrowFor("子", "午", "权")).toHaveAttribute("data-star", "破军");
    expect(arrowFor("午", "子", "科")).toHaveAttribute("data-star", "太阴");
    expect(arrowFor("午", "子", "忌")).toHaveAttribute("data-star", "天同");
    expect(arrowFor("子", "午", "禄")?.getAttribute("x1")).not.toBe(arrowFor("子", "午", "权")?.getAttribute("x1"));
    expect(document.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
    expect(screen.getByRole("img", { name: "三合会照：命宫、官禄宫、财帛宫" })).toBeInTheDocument();
  });

  test("工作台切换四化流派时，对宫箭头随选中表更新", () => {
    const schoolHouses = houses.map((h, i) => i === 0 ? { ...h, ganzi: "庚子", starsMain: [] } : i === 6 ? { ...h, starsMain: [{ name: "太阴" }, { name: "天同" }] } : h);
    const chart: any = { id: "opposite-hua", kind: "ziwei", name: "测试", params: { longitude: 116 }, result: { chart: { houses: schoolHouses, yearGan: "庚" } } };
    render(<ZiWeiStudio chart={chart} />);
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    expect(arrowFor("子", "午", "科")).toHaveAttribute("data-star", "太阴");
    expect(arrowFor("子", "午", "忌")).toHaveAttribute("data-star", "天同");
    fireEvent.click(screen.getByRole("button", { name: "紫微参数设置" }));
    fireEvent.click(screen.getByRole("tab", { name: "流派" }));
    chooseSelectOption("十干四化流派", /全书系/);
    expect(arrowFor("子", "午", "科")).toHaveAttribute("data-star", "天同");
    expect(arrowFor("子", "午", "忌")).toHaveAttribute("data-star", "太阴");
  });
});

describe("ZiWei Star Information & Hover Popover Tests", () => {
  test("getZiWeiStarInfo 正确提取十四正曜元数据与落宫赋解", () => {
    const info = getZiWeiStarInfo("紫微", "命宫", "庙", [{ type: "权", isSelf: false }]);
    expect(info.name).toBe("紫微");
    expect(info.category).toBe("main");
    expect(info.wuxing).toContain("己土");
    expect(info.huaqi).toContain("尊");
    expect(info.zhu).toContain("官禄主");
    expect(info.currentStarlight).toBe("庙");
    expect(info.brightnessDesc).toContain("帝星当阳");
    expect(info.palaceNote).toContain("领袖气质");
    expect(info.sihuaList).toHaveLength(1);
    expect(info.sihuaList[0].label).toContain("生年化权");
  });

  test("getZiWeiStarInfo 正确识别宫干自化与运限四化联动", () => {
    const info = getZiWeiStarInfo("天机", "财帛宫", "陷", [{ type: "忌", isSelf: true }], { hua: "禄" });
    expect(info.name).toBe("天机");
    expect(info.currentStarlight).toBe("陷");
    expect(info.sihuaList).toHaveLength(2);
    expect(info.sihuaList.find((s) => s.isSelf)?.label).toContain("自化忌 ↷");
    expect(info.sihuaList.find((s) => s.isLuck)?.label).toBe("运限化禄");
  });

  test("getZiWeiStarInfo 正确解析辅曜、煞曜及神煞星", () => {
    const wChang = getZiWeiStarInfo("文昌", "官禄宫");
    expect(wChang.category).toBe("assist");
    expect(wChang.wuxing).toContain("辛金");
    const qYang = getZiWeiStarInfo("擎羊", "疾厄宫");
    expect(qYang.category).toBe("evil");
    expect(qYang.huaqi).toContain("刑");
    const cSheng = getZiWeiStarInfo("长生", "命宫");
    expect(cSheng.category).toBe("god");
    expect(cSheng.nature).toContain("生机");
  });

  test("ZiWeiStarPopover 正确渲染星曜悬浮窗 DOM", () => {
    render(<ZiWeiStarPopover starName="太阳" starlight="庙" houseName="官禄宫" houseGanzi="丙午" houseBranch="午" sihuaBadges={[{ type: "禄", isSelf: false }]} pos={{ x: 300, y: 200 }} />);
    expect(screen.getByRole("tooltip", { name: "太阳星曜详细信息" })).toBeInTheDocument();
    expect(screen.getByText("太阳")).toBeInTheDocument();
    expect(screen.getByText("落 官禄宫 · 丙午 (午)")).toBeInTheDocument();
    expect(screen.getByText("中天星主 · 光明贵曜")).toBeInTheDocument();
    expect(screen.getByText("丙火 (阳火)")).toBeInTheDocument();
  });

  test("ZiWeiGridMatrix 在鼠标悬浮星曜时弹出视窗，移入释义后可阅读再关闭", async () => {
    const mockHouse: ZiWeiHouseData = {
      name: "命宫", ganzi: "甲寅", phase: "长生", isLife: true, isBody: false, direction: [2, 11], smallDirection: [1],
      starsMain: [{ name: "紫微", starlight: "庙" }], starsAssist: [{ name: "左辅" }],
      starsEvil: [], starsOthersGood: [], starsOthersBad: [], starsSmall: [],
    };
    const houseByZi = new Map<number, ZiWeiHouseData>();
    for (let i = 0; i < 12; i++) houseByZi.set(i, { ...mockHouse });
    const chartData: ZiWeiChartData = { birth: "1990-05-15 12:00:00", houses: Array.from(houseByZi.values()) };
    render(<ZiWeiGridMatrix chartData={chartData} houseByZi={houseByZi} selectedZi={2} onSelectZi={() => {}} selectedLimitIdx={null} sangheDuiGong={{ dui: 8, san1: 6, san2: 10 }} centerPos={{ x: 50, y: 50 }} duiPos={{ x: 80, y: 80 }} san1Pos={{ x: 20, y: 80 }} san2Pos={{ x: 80, y: 20 }} birthYearGan="甲" getStarHuaBadges={() => []} showTips={true} />);
    const starElement = screen.getAllByText("紫微")[0].closest(".star-col")!;
    expect(starElement).toBeInTheDocument();
    fireEvent.mouseEnter(starElement, { clientX: 250, clientY: 180 });
    expect(screen.getByRole("tooltip", { name: "紫微星曜详细信息" })).toBeInTheDocument();
    fireEvent.mouseLeave(starElement);
    const popup = screen.getByRole("tooltip", { name: "紫微星曜详细信息" });
    fireEvent.mouseEnter(popup);
    await new Promise((resolve) => setTimeout(resolve, 180));
    expect(popup).toBeInTheDocument();
    fireEvent.mouseLeave(popup);
    await waitFor(() => expect(screen.queryByRole("tooltip", { name: "紫微星曜详细信息" })).not.toBeInTheDocument());
    fireEvent.mouseEnter(starElement, { clientX: 250, clientY: 180 });
    expect(screen.getByRole("tooltip", { name: "紫微星曜详细信息" })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("tooltip", { name: "紫微星曜详细信息" })).not.toBeInTheDocument();
  });
});

describe("星阙 3.13.1 紫微修正", () => {
  const branches = [..."子丑寅卯辰巳午未申酉戌亥"];
  function regChart(ming: string, yearGan: string, gender?: string, male?: boolean) {
    const lifeHouseIndex = branches.indexOf(ming);
    const houses = branches.map((zhi) => ({ ganzi: `甲${zhi}`, starsMain: [] as { name: string }[], starsAssist: [], starsEvil: [], starsOthersGood: [], starsOthersBad: [], starsSmall: [] }));
    houses[lifeHouseIndex].starsMain = [{ name: "天机" }, { name: "巨门" }];
    return { lifeHouseIndex, yearGan, gender, male, houses };
  }

  it.each([["庚", "卯"], ["辛", "寅"], ["壬", "子"]])("%s 干的流曲在 %s，页面与快照一致", (gan, zhi) => {
    expect(getFlowStars(gan).find((star) => star.name === "流曲")?.zhi).toBe(zhi);
    expect(getSnapshotFlowStars(gan, "子", undefined).find((star: any) => star.name === "流曲")?.zhi).toBe(zhi);
  });

  it.each([detectPatterns, detectZeriPatterns])("巨机按命宫、年干和性别分别判格", (detect) => {
    const names = (c: any) => detect(c).map((p: any) => p.name);
    for (const gan of ["乙", "辛", "己", "丙"]) {
      expect(names(regChart("卯", gan, "Male"))).toContain("巨机同临");
      expect(names(regChart("卯", gan, "Male"))).not.toContain("巨机破荡(女命)");
    }
    expect(names(regChart("卯", "甲", "Male"))).not.toContain("巨机同临");
    expect(names(regChart("卯", "乙", "Male"))).not.toContain("巨机居酉");
    expect(names(regChart("酉", "乙", "Male"))).toContain("巨机居酉");
    for (const zhi of ["卯", "酉"]) {
      expect(names(regChart(zhi, "乙", "Female"))).toContain("巨机破荡(女命)");
      expect(names(regChart(zhi, "乙", undefined, false))).toContain("巨机破荡(女命)");
    }
    expect(opToText({ op: "yearGan", gans: ["乙", "辛"] } as any)).toContain("乙");
    expect(opToText({ op: "female" })).toBe("女命");
  });

  it("四化盘禁用对宫线；三合盘保留开关并按选择画线", () => {
    const c = regChart("卯", "乙", "Male");
    const display: any = { showTips: true, showOthers: true, showSmall: true, showStarLight: true, showLaiyin: true, showBodyPalace: true, showSfszLine: true, zihuaAlways: true, sixEvilBlack: false, showMingSihua: true, showDaySihua: false, showYearAges: true, showXiaoxianAges: true, centerContent: "clean" };
    const school: any = { timeAlg: 1, chartType: 1, sihuaSchool: "common", brightnessSource: "zi_jian", yearBoundary: "lunar_1_1", lateZi: "zi_zheng", leapMonth: "mid_split", tianmaBasis: "month" };
    const props: any = { chartData: c, houseByZi: new Map(c.houses.map((h, i) => [i, h])), selectedZi: 3, onSelectZi: vi.fn(), selectedLimitIdx: null, sangheDuiGong: { dui: 9, san1: 7, san2: 11 }, centerPos: { x: 10, y: 10 }, duiPos: { x: 20, y: 20 }, san1Pos: { x: 30, y: 30 }, san2Pos: { x: 40, y: 40 }, birthYearGan: "乙", getStarHuaBadges: () => [] };
    const view = (mode: number, enabled: boolean) => <><ZiWeiSettingsSidebar displayOptions={{ ...display, showSfszLine: enabled }} onUpdateDisplayOptions={vi.fn()} schoolOptions={{ ...school, chartType: mode }} onUpdateSchoolOptions={vi.fn()} /><ZiWeiGridMatrix {...props} chartType={mode} showSfszLine={enabled} /></>;
    const { container, rerender } = render(view(1, true));
    fireEvent.click(screen.getByRole("tab", { name: "盘面" }));
    expect(screen.getByRole("checkbox", { name: /三合盘对宫虚线/ })).toHaveAttribute("aria-disabled", "true");
    expect(container.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
    rerender(view(0, true));
    expect(screen.getByRole("checkbox", { name: "三合盘对宫虚线" })).not.toHaveAttribute("aria-disabled", "true");
    expect(container.querySelector(".ziwei-aspect-lines-svg")).not.toBeNull();
    rerender(view(0, false));
    expect(container.querySelector(".ziwei-aspect-lines-svg")).toBeNull();
  });

  it("紫微择日旧方案的巨机卯酉按拆分后的两类破格判定", () => {
    const check = (c: any, mode: string) => ZIWEI_CONDITION_TYPES.geju_hit.evaluate(c, { values: ["巨机卯酉"], mode, broken: "any" }, makeZiweiZeriEvalCtx(c, null)).pass;
    expect(check(regChart("酉", "乙", "Male"), "with")).toBe(true);
    expect(check(regChart("卯", "乙", "Female"), "with")).toBe(true);
    expect(check(regChart("卯", "乙", "Male"), "with")).toBe(false);
    expect(check(regChart("卯", "乙", "Male"), "without")).toBe(true);
    expect(check(regChart("酉", "乙", "Male"), "without")).toBe(false);
    expect(ZIWEI_CONDITION_TYPES.geju_hit.label).toBe("格局命中(53 格)");
  });
});

describe("紫微移动端自然长卷", () => {
  it("手机自然长卷以盘面为主，支持方阵/焦点卡切换、非空白参数抽屉与停靠读星卡", () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const names = ["命宫", "父母宫", "福德宫", "田宅宫", "官禄宫", "交友宫", "迁移宫", "疾厄宫", "财帛宫", "子女宫", "夫妻宫", "兄弟宫"];
    const ganzi = ["甲子", "乙丑", "丙寅", "丁卯", "戊辰", "己巳", "庚午", "辛未", "壬申", "癸酉", "甲戌", "乙亥"];
    const chart = {
      kind: "ziwei", name: "测试命盘", coreVersion: "test", calculatedAt: "",
      params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", longitude: 120, latitude: 30, gender: "male" },
      result: { chart: { gender: "male", yearGan: "己", yearZi: "巳", wuxingJuText: "金四局", houses: names.map((name, i) => ({ name, ganzi: ganzi[i], isLife: i === 0, direction: [5 + i * 10, 14 + i * 10], starsMain: [{ name: i === 0 ? "紫微" : "天机", starlight: "庙" }] })) } },
    } as Chart;
    render(<ZiWeiStudio chart={chart} />);
    expect(screen.getByRole("button", { name: "命宫，地支子" })).toBeVisible();
    expect(screen.getByTestId("ziwei-plain-deck")).toBeInTheDocument();
    expect(screen.getByTestId("ziwei-luck-strip")).toBeInTheDocument();
    fireEvent.click(within(screen.getByRole("button", { name: "命宫，地支子" })).getByText("紫微"));
    expect(screen.getByTestId("ziwei-star-inspector-card")).toBeInTheDocument();
    expect(screen.queryByRole("tooltip", { name: /星曜详细信息/ })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "关闭星曜释义卡" }));
    expect(screen.queryByTestId("ziwei-star-inspector-card")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "紫微参数设置" }));
    const drawer = screen.getByRole("dialog", { name: "紫微参数设置抽屉" });
    const others = within(drawer).getByRole("checkbox", { name: "显示杂曜" });
    const initial = others.getAttribute("aria-checked") ?? String((others as HTMLInputElement).checked);
    fireEvent.click(others);
    const changed = others.getAttribute("aria-checked") ?? String((others as HTMLInputElement).checked);
    expect(changed).not.toBe(initial);
    fireEvent.click(within(drawer).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("button", { name: "紫微参数设置" }));
    const drawer2 = screen.getByRole("dialog", { name: "紫微参数设置抽屉" });
    expect(within(drawer2).getByRole("checkbox", { name: "显示杂曜" })).toHaveAttribute("aria-checked", changed);
    fireEvent.click(within(drawer2).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("radio", { name: /卡片/ }));
    expect(screen.getByRole("button", { name: /父母宫/ })).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: /方阵/ }));
    fireEvent.click(screen.getByRole("radio", { name: "专业研盘" }));
    fireEvent.click(screen.getByRole("button", { name: "父母宫，地支丑" }));
    expect(screen.getByRole("heading", { name: "父母宫" })).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "下一宫" }));
    expect(screen.getByRole("heading", { name: "福德宫" })).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "运限" }));
    expect(screen.getByRole("tab", { name: "运限" })).toHaveAttribute("aria-selected", "true");
  });
});
