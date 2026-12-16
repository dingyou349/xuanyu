import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { LiuRenStudio } from "../src/renderers/liuren/LiuRenStudio";
import { buildLiurenWorkbenchPan, DEFAULT_LIUREN_OPTIONS } from "../src/platform/liureng/workbench";
import { liurenSnapshotText, optionsFrom, placeFrom, serializeLiurengFrozenCourse } from "../src/renderers/liuren/liurenSource";
import { calculateChartNative } from "../src/platform/tauriBridge";
import type { Chart } from "../src/types";

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn() }));

const liureng = {
  nongli: { year: "己巳", monthGanZi: "丙子", dayGanZi: "丙寅", time: "甲午", solarTime: "1990-01-01 11:53:54" },
  fourColumns: { year: { ganzi: "己巳" }, month: { ganzi: "丙子" }, day: { ganzi: "丙寅" }, time: { ganzi: "甲午" } },
  xun: { 旬首: "甲子", 旬空: "戌亥" }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
};
// The reference UI sample has its Sun at Sagittarius 27° (寅将).
const astro = { isDiurnal: true, objects: [
  { id: "Sun", sign: "Sagittarius", lon: 267, lonspeed: 1 },
  { id: "Moon", sign: "Taurus", lon: 42, lonspeed: 13 },
  { id: "Mercury", sign: "Sagittarius", lon: 250, lonspeed: -0.2 },
  { id: "Venus", sign: "Scorpio", lon: 231, lonspeed: 1.2 },
  { id: "Mars", sign: "Cancer", lon: 99, lonspeed: 0.5 },
  { id: "Jupiter", sign: "Gemini", lon: 78, lonspeed: -0.1 },
  { id: "Saturn", sign: "Capricorn", lon: 275, lonspeed: 0.1 },
] };
const chart = {
  kind: "liureng-gods", name: "六壬", coreVersion: "test", calculatedAt: "1990-01-01T04:00:00Z", result: null,
  params: {
    date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667, gender: "male",
  },
} satisfies Chart;

function enterProAndPin() {
  const proRadio = screen.queryByRole("radio", { name: "专业研课" }) ?? screen.queryByRole("radio", { name: "专业" });
  if (proRadio) fireEvent.click(proRadio);
  const pinBtn = screen.queryByRole("button", { name: "固定参数栏" });
  if (pinBtn) fireEvent.click(pinBtn);
}

function openSettingsDrawer() {
  const btn = screen.queryByRole("button", { name: "六壬参数设置" });
  if (btn) fireEvent.click(btn);
}

beforeEach(() => {
  window.localStorage.clear();
  vi.mocked(calculateChartNative).mockReset();
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }: any) => kind === "astrology"
    ? { result: { chart: astro } } : { result: { liureng } });
});

describe("六壬参考工作台", () => {
  it("从同课星历显示完整七政，AI 快照使用同一组度数、逆行与月将", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    await screen.findByRole("region", { name: "六壬方盘" });
    enterProAndPin();
    fireEvent.click(await screen.findByRole("tab", { name: "详参·七政" }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("日寅木 27°月将");
    expect(panel).toHaveTextContent("月酉金 12°");
    expect(panel).toHaveTextContent("水℞寅木 10°月将");
    expect(panel).toHaveTextContent("金卯木 21°");
    expect(panel).toHaveTextContent("火未土 9°");
    expect(panel).toHaveTextContent("木℞申金 18°");
    expect(panel).toHaveTextContent("土丑土 5°");
    expect(panel).not.toHaveTextContent("星历未取数");
    const course = buildLiurenWorkbenchPan(liureng, astro, DEFAULT_LIUREN_OPTIONS, { date: chart.params.date }, null);
    const text = liurenSnapshotText(course, placeFrom(chart.params), DEFAULT_LIUREN_OPTIONS, 1);
    expect(text).toContain("| 日 | 寅 | 木 | 27° | — | 月将(太阳过宫) |");
    expect(text).toContain("| 水 | 寅 | 木 | 10° | 逆 | 月将(太阳过宫) |");
  });

  it("未确认的时间编辑只保留草稿，外行步进和弹层确认提交最新时刻", async () => {
    const recalculate = vi.fn();
    render(<LiuRenStudio chart={chart as any} onRecalculate={recalculate} />);
    openSettingsDrawer();
    fireEvent.click(screen.getByRole("button", { name: "六壬时间向后" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:04:00" }));

    recalculate.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "六壬时间" }));
    chooseSelectValue("分钟", "5");
    expect(recalculate).not.toHaveBeenCalled();
    const editor = screen.getByLabelText("六壬时间编辑器");
    fireEvent.click(within(editor).getByRole("button", { name: "确定" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ date: "1990-01-01", time: "12:05:00" }));
  });

  it("日躔和手动月将改变排盘月将，七政显示与快照仍以太阳过宫标注", async () => {
    render(<LiuRenStudio chart={{ ...chart, params: { ...chart.params,
      options: { yuejiangMethod: "manual", yuejiang: "子" } } }} />);
    await screen.findByRole("region", { name: "六壬方盘" });
    enterProAndPin();
    openSettingsDrawer();
    expect(screen.getByRole("combobox", { name: "换将" })).toHaveTextContent("手动指定月将");
    expect(screen.getByRole("combobox", { name: "月将" })).toHaveTextContent("子");
    fireEvent.click(await screen.findByRole("tab", { name: "详参·七政" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("日寅木 27°月将");
    const archive = { ...chart.params, options: { yuejiangMethod: "richan" } };
    const options = optionsFrom(archive, true);
    expect(options.yueMode).toBe("richan");
    expect(optionsFrom({ options: { yueJiangMethod: "jieqi" } }, true).yueMode).toBe("jieqi");
    expect(optionsFrom({ options: { yueMode: "manual", yueJiangMethod: "jieqi" } }, true).yueMode).toBe("manual");
    const changedAstro = { ...astro, objects: [{ ...astro.objects[0], sign: "Capricorn", lon: 272 }, ...astro.objects.slice(1)] };
    const course = buildLiurenWorkbenchPan(liureng, changedAstro, options, { date: archive.date }, null);
    expect(course.meta.yue).toBe("寅");
    expect(liurenSnapshotText(course, placeFrom(archive), options, 1)).toContain("| 日 | 丑 | 土 | 2° | — | 月将(太阳过宫) |");
  });

  it("快捷输入提交完整时地，不能读取上一次的草稿", () => {
    const recalculate = vi.fn();
    render(<LiuRenStudio chart={chart as any} onRecalculate={recalculate} />);
    openSettingsDrawer();
    fireEvent.doubleClick(screen.getByRole("button", { name: "六壬时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "六壬快捷时间" }), { target: { value: "20010203131415" } });
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2001-02-03", time: "13:14:15", zone: "+08:00" }));
  });

  it("手机自然长卷直接显示清晰盘面与传课，点击宫位直出精判卡，参数走独立抽屉", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onOptions = vi.fn();
    const view = render(<LiuRenStudio chart={chart as any} onWorkspaceOptionsChange={onOptions} />);
    try {
      const board = await screen.findByRole("region", { name: "六壬方盘" });
      expect(board).toBeVisible();
      expect(screen.getByLabelText("三传")).toBeVisible();
      expect(screen.getByLabelText("四课")).toBeVisible();
      // 无需先开启取象，盘面默认即可点击并弹出底部精判抽屉
      fireEvent.click(within(board).getByRole("button", { name: /地盘午，天盘寅/ }));
      const inspector = await screen.findByTestId("liuren-inspector-card");
      expect(inspector).toHaveTextContent("天盘 寅");
      fireEvent.click(within(inspector).getByRole("button", { name: "关闭宫神精判卡" }));

      // 点击参数打开独立设置抽屉并可切换占事类型
      openSettingsDrawer();
      chooseSelectValue("占事类型", "caiyun");
      expect(onOptions).toHaveBeenLastCalledWith(expect.objectContaining({ zhanCategory: "caiyun" }));
    } finally {
      view.unmount();
      vi.unstubAllGlobals();
    }
  });

  it("以同一份四柱和星历计算方盘与右栏，并支持非正时起课", () => {
    const basic = buildLiurenWorkbenchPan(liureng, astro, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" }, null);
    expect(basic.meta).toMatchObject({ dayGanZi: "丙寅", hourZhi: "午", yue: "寅" });
    expect(basic.sanChuan.name).toContain("重审");
    expect(basic.sanChuan.cuang).toEqual(["空戌", "庚午", "丙寅"]);
    const alternate = buildLiurenWorkbenchPan(liureng, astro, { ...DEFAULT_LIUREN_OPTIONS, castMethod: "bake3" }, { date: "1990-01-01" }, null);
    expect(alternate.layout.upZi).not.toEqual(basic.layout.upZi);
    expect(alternate.panels.context.layout?.upZi).toEqual(alternate.layout.upZi);
  });

  it("打开带冻结课盘的存档时直接恢复方盘与右栏，不重复请求同课数据", async () => {
    const options = optionsFrom(chart.params);
    const storedAstro = { ...astro, objects: [{ ...astro.objects[0], lon: 265 }, astro.objects[1]] };
    const course = buildLiurenWorkbenchPan(liureng, storedAstro, options, { date: chart.params.date }, null);
    course.panels.qizheng = [{ key: "Sun", name: "日", branch: "寅", deg: 15 }];
    const saved = { ...chart, params: { ...chart.params, options: { ...((chart.params as any).options || {}), liurengFrozenCourse: serializeLiurengFrozenCourse(chart.params, options, course) } } };
    vi.mocked(calculateChartNative).mockReset();
    render(<LiuRenStudio chart={saved as any} />);
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(screen.getByLabelText("三传")).toBeInTheDocument();
    enterProAndPin();
    fireEvent.click(screen.getByRole("tab", { name: "详参·七政" }));
    const panel = screen.getByRole("tabpanel");
    expect(panel).toHaveTextContent("日寅木 25°月将");
    expect(panel).toHaveTextContent("月酉金 12°");
    expect(panel).toHaveTextContent("星历暂无数据（水、金、火、木、土）");
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("首次完成后写入的冻结课盘在刷新工作台时仍能通过同一签名恢复", async () => {
    let currentChart: any = chart;
    const onOptions = vi.fn((next: any) => {
      currentChart = { ...currentChart, params: { ...currentChart.params, options: { ...(currentChart.params.options || {}), ...next } } };
    });
    const view = render(<LiuRenStudio chart={currentChart} onWorkspaceOptionsChange={onOptions} />);
    await screen.findByRole("region", { name: "六壬方盘" });
    const frozen = onOptions.mock.lastCall?.[0]?.liurengFrozenCourse;
    expect(typeof frozen).toBe("string");
    vi.mocked(calculateChartNative).mockClear();
    view.rerender(<LiuRenStudio chart={currentChart} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("按星阙六壬公历生年取本命，行年仍使用出生年柱", () => {
    const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0667, longitude: 119.3167,
      cityName: "", gender: "male" as const, after23NewDay: true, lateZiHourUseNextDay: true };
    const result = buildLiurenWorkbenchPan(liureng, astro, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" }, birth, "己巳");
    expect(result.meta.benmingZhi).toBe("午");
    expect(result.meta.xingnianZhi).toBe("寅");
    const historical = buildLiurenWorkbenchPan(liureng, astro, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" },
      { ...birth, date: "-0001-06-01" }, "己巳");
    expect(historical.meta.benmingZhi).toBe("未");
  });

  it("默认月将使用星历返回的太阳星座", () => {
    const differentSign = { ...astro, objects: [{ id: "Sun", sign: "Sagittarius", lon: 280.474432 }] };
    const result = buildLiurenWorkbenchPan(liureng, differentSign, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" }, null);
    expect(result.meta.yue).toBe("寅");
  });

  it("手输坐标后不沿用旧地点名称", async () => {
    const moved = { ...chart, params: { ...chart.params, cityName: "", place: "杭州" } };
    const onRecalculate = vi.fn();
    render(<LiuRenStudio chart={moved as any} onRecalculate={onRecalculate} />);
    expect(await screen.findByText(/己巳年.*丙子月/)).toBeInTheDocument();
    openSettingsDrawer();
    expect(screen.getByRole("button", { name: "六壬选择地点" }).textContent).toContain("未命名地点");
    const castButtons = screen.getAllByRole("button", { name: /^起课$/ });
    fireEvent.click(castButtons[0]);
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ cityName: "未命名地点", place: "未命名地点" }));
  });

  it("同课星历继承命盘黄道设置", async () => {
    const sidereal = { ...chart, params: { ...chart.params, zodiacal: 1, siderealAyanamsa: "lahiri" } };
    render(<LiuRenStudio chart={sidereal as any} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: "lahiri" }),
    })));
  });

  it("同课星历读取选项中的自定义岁差制参数", async () => {
    const custom = { ...chart, params: { ...chart.params, options: {
      hsys: 0, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    } } };
    render(<LiuRenStudio chart={custom as any} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", params: expect.objectContaining({ hsys: 0, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }),
    })));
  });

  it("提供专业研课设置，改变起课法，并保存本次选项", async () => {
    const onOptions = vi.fn();
    const onSave = vi.fn();
    render(<LiuRenStudio chart={chart as any} onSave={onSave} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByText(/己巳年.*丙子月/)).toBeInTheDocument();
    expect(screen.getByText(/课式：重审/)).toBeInTheDocument();
    expect(screen.getByText(/月将：寅/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "六壬方盘" })).toBeInTheDocument();

    enterProAndPin();
    expect(screen.getByRole("tablist", { name: "六壬右栏面板" })).toBeInTheDocument();
    const transmissions = screen.getByLabelText("三传");
    expect(transmissions.textContent).toContain("空戌");
    expect(transmissions.textContent).not.toContain("空空戌");
    expect(transmissions.textContent).toContain("庚午");
    const initial = within(screen.getByRole("region", { name: "六壬方盘" })).getByLabelText(/地盘子/).textContent;
    chooseSelectValue("起课法", "bake3");
    await waitFor(() => expect(within(screen.getByRole("region", { name: "六壬方盘" })).getByLabelText(/地盘子/).textContent).not.toBe(initial));
    expect(onOptions).toHaveBeenLastCalledWith(expect.objectContaining({ castMethod: "bake3" }));
    const saveButtons = screen.getAllByRole("button", { name: "保存" });
    fireEvent.click(saveButtons[0]);
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("方盘以旬空圆符显示空亡，同时向读屏用户说明遁干", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    const board = await screen.findByRole("region", { name: "六壬方盘" });
    const emptyHouse = within(board).getByLabelText(/天盘戌/);
    expect(emptyHouse).toHaveTextContent("◎");
    expect(emptyHouse).toHaveAccessibleName(/遁干旬空/);
    expect(within(board).getAllByText("◎")).toHaveLength(2);
  });

  it("栻圆盘保留地盘方位、真实时支/月将高亮，并同屏保留四课三传", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    await screen.findByText(/己巳年.*丙子月/);
    fireEvent.click(screen.getByRole("radio", { name: /栻圆盘/ }));
    const circle = screen.getByRole("group", { name: "六壬圆形盘" });
    const bottom = circle.querySelector('[data-ring="地盘"][data-branch="子"] text');
    const top = circle.querySelector('[data-ring="地盘"][data-branch="午"] text');
    expect(bottom?.textContent).toBe("子");
    expect(top?.textContent).toBe("午");
    expect(Number(top?.getAttribute("y"))).toBeLessThan(Number(bottom?.getAttribute("y")));
    expect(circle.querySelector('[data-ring="地盘"][data-branch="午"]')).toHaveAttribute("data-highlight", "true");
    expect(circle.querySelector('[data-ring="天盘"][data-branch="寅"]')).toHaveAttribute("data-highlight", "true");
    expect(circle.textContent).toContain("青龙");
    expect(circle.textContent).toContain("逆三合式");
    // 切换圆盘后四课与三传仍然常驻同屏
    expect(screen.getByLabelText("四课")).toBeInTheDocument();
    expect(screen.getByLabelText("三传")).toBeInTheDocument();
  });

  it("圆盘每个方位只占一个键盘焦点，回车即出精判并可联动取象页签", async () => {
    render(<LiuRenStudio chart={chart as any} />);
    await screen.findByText(/己巳年.*丙子月/);
    fireEvent.click(screen.getByRole("radio", { name: /栻圆盘/ }));
    const circle = screen.getByRole("group", { name: "六壬圆形盘" });
    expect(within(circle).getAllByRole("button")).toHaveLength(12);
    fireEvent.keyDown(within(circle).getByRole("button", { name: /地盘午，天盘寅/ }), { key: "Enter" });
    const inspector = screen.getByTestId("liuren-inspector-card");
    expect(inspector).toHaveTextContent("天盘 寅");
    fireEvent.click(within(inspector).getByRole("button", { name: "在取象中定位" }));
    expect(screen.getByRole("tab", { name: "神将取象" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel").textContent).toContain("寅");
  });

  it("在冻结恢复的课盘上切换占事类型或口径时平滑重算，且损坏冻结课盘点重新起课可恢复", async () => {
    const options = optionsFrom(chart.params);
    const course = buildLiurenWorkbenchPan(liureng, astro, options, { date: chart.params.date }, null);
    const frozen = serializeLiurengFrozenCourse(chart.params, options, course);

    // 1) 有效冻结课盘恢复后切换占事类型（财运）应直接平滑更新，不触发冻结签名错误
    const saved = {
      ...chart,
      params: { ...chart.params, options: { liurengFrozenCourse: frozen } },
    };
    const onOptions = vi.fn();
    const view = render(<LiuRenStudio chart={saved as any} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "财运" }));
    await waitFor(() => expect(screen.getByRole("tabpanel")).toHaveTextContent("财运 · 断事要点"));
    expect(screen.queryByText(/保存的六壬冻结课盘与当前起课参数不一致/)).not.toBeInTheDocument();

    // 2) 若打开的存档携带与当前起课参数不一致的冻结课盘，点「按当前参数重新起课」应可恢复
    const mismatched = {
      ...chart,
      params: { ...chart.params, date: "1990-01-02", options: { liurengFrozenCourse: frozen } },
    };
    view.rerender(<LiuRenStudio chart={mismatched as any} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByText(/保存的六壬冻结课盘与当前起课参数不一致/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "按当前参数重新起课" }));
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(screen.queryByText(/保存的六壬冻结课盘与当前起课参数不一致/)).not.toBeInTheDocument();
  });

  it("切换时间算法时等待新结果，较早的响应不能覆盖当前盘", async () => {
    const pending: Array<{ timeAlg: number; resolve: (value: any) => void }> = [];
    vi.mocked(calculateChartNative).mockImplementation(({ kind, name, params }: any) => {
      if (kind === "astrology") return Promise.resolve({ result: { chart: astro } });
      if (name === "六壬卜卦人") return Promise.resolve({ result: { liureng } });
      return new Promise(resolve => pending.push({ timeAlg: params.options.timeAlg, resolve }));
    });
    render(<LiuRenStudio chart={chart as any} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    enterProAndPin();
    chooseSelectValue("时间算法", "1");
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1].resolve({ result: { liureng: { ...liureng, nongli: { ...liureng.nongli, solarTime: "1990-01-01 12:00:00" } } } });
    expect(await screen.findByText(/直接时间.*12:00:00/)).toBeInTheDocument();
    pending[0].resolve({ result: { liureng } });
    await waitFor(() => expect(screen.queryByText(/真太阳时.*11:53:54/)).not.toBeInTheDocument());
  });
});
