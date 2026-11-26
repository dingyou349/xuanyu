import React from "react";
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { LiuRenWorkbench } from "../src/renderers/liureng/LiuRenWorkbench";
import { buildLiurenWorkbenchPan, DEFAULT_LIUREN_OPTIONS } from "../src/platform/liureng/workbench";
import { optionsFrom, serializeLiurengFrozenCourse } from "../src/renderers/liureng/liurenSource";
import { calculateChartNative } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn() }));

const liureng = {
  nongli: { year: "己巳", monthGanZi: "丙子", dayGanZi: "丙寅", time: "甲午", solarTime: "1990-01-01 11:53:54" },
  fourColumns: { year: { ganzi: "己巳" }, month: { ganzi: "丙子" }, day: { ganzi: "丙寅" }, time: { ganzi: "甲午" } },
  xun: { 旬首: "甲子", 旬空: "戌亥" }, gods: {}, godsYear: { taisui1: {} }, godsMonth: {}, godsGan: {}, godsZi: {},
};
// The reference UI sample has its Sun at Sagittarius 27° (寅将).
const astro = { isDiurnal: true, objects: [{ id: "Sun", sign: "Sagittarius", lon: 267 }] };
const chart = { kind: "liureng-gods", name: "六壬", params: {
  date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667, gender: "male",
} };

beforeEach(() => {
  vi.mocked(calculateChartNative).mockReset();
  vi.mocked(calculateChartNative).mockImplementation(async ({ kind }: any) => kind === "astrology"
    ? { result: { chart: astro } } : { result: { liureng } });
});

describe("六壬参考工作台", () => {
  it("未确认的时间编辑只保留草稿，外行步进和弹层确认提交最新时刻", async () => {
    const recalculate = vi.fn();
    render(<LiuRenWorkbench chart={chart as any} onRecalculate={recalculate} />);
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

  it("快捷输入提交完整时地，不能读取上一次的草稿", () => {
    const recalculate = vi.fn();
    render(<LiuRenWorkbench chart={chart as any} onRecalculate={recalculate} />);
    fireEvent.doubleClick(screen.getByRole("button", { name: "六壬时间" }));
    fireEvent.change(screen.getByRole("textbox", { name: "六壬快捷时间" }), { target: { value: "20010203131415" } });
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "2001-02-03", time: "13:14:15", zone: "+08:00" }));
  });

  it("手机先显示六壬盘面，参数与取象从底部打开并保留当前选择", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)",
      addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    const onOptions = vi.fn();
    const view = render(<LiuRenWorkbench chart={chart as any} onWorkspaceOptionsChange={onOptions} />);
    try {
      const board = await screen.findByRole("region", { name: "六壬方盘" });
      expect(board).toBeVisible();
      expect(screen.queryByRole("combobox", { name: "取象" })).toBeNull();
      fireEvent.click(screen.getByRole("button", { name: "六壬参数" }));
      expect(screen.getByRole("dialog", { name: "六壬参数" })).toBeVisible();
      chooseSelectValue("取象", "1");
      expect(onOptions).toHaveBeenLastCalledWith(expect.objectContaining({ xiangOn: true }));
      fireEvent.click(within(screen.getByRole("dialog", { name: "六壬参数" })).getByRole("button", { name: "关闭" }));
      chooseSelectValue("选择取象宫位", "丑");
      expect(within(board).getByRole("button", { name: /天盘丑/ })).toHaveAttribute("aria-pressed", "true");
      fireEvent.click(within(board).getByRole("button", { name: /地盘午，天盘寅/ }));
      fireEvent.click(screen.getByRole("button", { name: "六壬判读" }));
      const details = screen.getByRole("dialog", { name: "六壬判读" });
      expect(within(details).getByRole("tab", { name: "取象" })).toHaveAttribute("aria-selected", "true");
      expect(within(details).getByRole("tabpanel").textContent).toContain("寅");
      fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
      fireEvent.click(screen.getByRole("button", { name: "六壬参数" }));
      expect(screen.getByRole("combobox", { name: "取象" })).toHaveTextContent("开启");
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
    expect(alternate.panels.context.layout.upZi).toEqual(alternate.layout.upZi);
  });

  it("打开带冻结课盘的存档时直接恢复方盘与右栏，不重复请求同课数据", async () => {
    const options = optionsFrom(chart.params);
    const course = buildLiurenWorkbenchPan(liureng, astro, options, { date: chart.params.date }, null);
    const saved = { ...chart, params: { ...chart.params, options: { ...((chart.params as any).options || {}), liurengFrozenCourse: serializeLiurengFrozenCourse(chart.params, options, course) } } };
    vi.mocked(calculateChartNative).mockReset();
    render(<LiuRenWorkbench chart={saved as any} />);
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(screen.getByLabelText("三传")).toBeInTheDocument();
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("首次完成后写入的冻结课盘在刷新工作台时仍能通过同一签名恢复", async () => {
    let currentChart: any = chart;
    const onOptions = vi.fn((next: any) => {
      currentChart = { ...currentChart, params: { ...currentChart.params, options: { ...(currentChart.params.options || {}), ...next } } };
    });
    const view = render(<LiuRenWorkbench chart={currentChart} onWorkspaceOptionsChange={onOptions} />);
    await screen.findByRole("region", { name: "六壬方盘" });
    const frozen = onOptions.mock.lastCall?.[0]?.liurengFrozenCourse;
    expect(typeof frozen).toBe("string");
    vi.mocked(calculateChartNative).mockClear();
    view.rerender(<LiuRenWorkbench chart={currentChart} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("以实际出生年柱确定本命，而不是按公历年份猜测", () => {
    const birth = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0667, longitude: 119.3167,
      cityName: "", gender: "male" as const, after23NewDay: true, lateZiHourUseNextDay: true };
    const result = buildLiurenWorkbenchPan(liureng, astro, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" }, birth, "己巳");
    expect(result.meta.benmingZhi).toBe("巳");
    expect(result.meta.xingnianZhi).toBe("寅");
  });

  it("默认月将使用星历返回的太阳星座", () => {
    const differentSign = { ...astro, objects: [{ id: "Sun", sign: "Sagittarius", lon: 280.474432 }] };
    const result = buildLiurenWorkbenchPan(liureng, differentSign, DEFAULT_LIUREN_OPTIONS, { date: "1990-01-01" }, null);
    expect(result.meta.yue).toBe("寅");
  });

  it("手输坐标后不沿用旧地点名称", async () => {
    const moved = { ...chart, params: { ...chart.params, cityName: "", place: "杭州" } };
    const onRecalculate = vi.fn();
    render(<LiuRenWorkbench chart={moved as any} onRecalculate={onRecalculate} />);
    expect(screen.getByRole("button", { name: "六壬选择地点" }).textContent).toContain("未命名地点");
    expect(await screen.findByText(/己巳年.*丙子月/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^起课$/ }));
    expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({ cityName: "未命名地点", place: "未命名地点" }));
  });

  it("同课星历继承命盘黄道设置", async () => {
    const sidereal = { ...chart, params: { ...chart.params, zodiacal: 1, siderealAyanamsa: "lahiri" } };
    render(<LiuRenWorkbench chart={sidereal as any} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", params: expect.objectContaining({ zodiacal: 1, siderealAyanamsa: "lahiri" }),
    })));
  });

  it("同课星历读取选项中的自定义岁差制参数", async () => {
    const custom = { ...chart, params: { ...chart.params, options: {
      hsys: 0, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5,
    } } };
    render(<LiuRenWorkbench chart={custom as any} />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "astrology", params: expect.objectContaining({ hsys: 0, zodiacal: 1, siderealAyanamsa: "user", userAyanT0: 2451545, userAyanDeg: 23.5 }),
    })));
  });

  it("提供参考页设置，改变起课法，并保存本次选项", async () => {
    const onOptions = vi.fn();
    const onSave = vi.fn();
    render(<LiuRenWorkbench chart={chart as any} onSave={onSave} onWorkspaceOptionsChange={onOptions} />);
    expect(await screen.findByText(/己巳年.*丙子月.*丙寅日.*甲午时/)).toBeInTheDocument();
    expect(screen.getByText(/课式：重审.*月将：寅.*昼占/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "六壬方盘" })).toBeInTheDocument();
    expect(screen.getByRole("tablist", { name: "六壬右栏面板" })).toBeInTheDocument();
    const transmissions = screen.getByLabelText("三传");
    expect(transmissions.textContent).toContain("空戌");
    expect(transmissions.textContent).not.toContain("空空戌");
    expect(transmissions.textContent).toContain("庚午");
    const initial = within(screen.getByRole("region", { name: "六壬方盘" })).getByLabelText(/地盘子/).textContent;
    chooseSelectValue("起课法", "bake3");
    await waitFor(() => expect(within(screen.getByRole("region", { name: "六壬方盘" })).getByLabelText(/地盘子/).textContent).not.toBe(initial));
    expect(onOptions).toHaveBeenLastCalledWith(expect.objectContaining({ castMethod: "bake3" }));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    expect(onSave).toHaveBeenCalledOnce();
  });

  it("方盘以旬空圆符显示空亡，同时向读屏用户说明遁干", async () => {
    render(<LiuRenWorkbench chart={chart as any} />);
    const board = await screen.findByRole("region", { name: "六壬方盘" });
    const emptyHouse = within(board).getByLabelText(/天盘戌/);
    expect(emptyHouse).toHaveTextContent("◎");
    expect(emptyHouse).toHaveAccessibleName(/遁干旬空/);
    expect(within(board).getAllByText("◎")).toHaveLength(2);
  });

  it("圆形盘保留地盘方位并标出真实时支和月将", async () => {
    render(<LiuRenWorkbench chart={chart as any} />);
    await screen.findByText(/己巳年.*丙子月/);
    fireEvent.click(screen.getByRole("button", { name: "圆形盘" }));
    const circle = screen.getByRole("img", { name: "六壬圆形盘" });
    const bottom = circle.querySelector('[data-ring="地盘"][data-branch="子"] text');
    const top = circle.querySelector('[data-ring="地盘"][data-branch="午"] text');
    expect(bottom?.textContent).toBe("子");
    expect(top?.textContent).toBe("午");
    expect(Number(top?.getAttribute("y"))).toBeLessThan(Number(bottom?.getAttribute("y")));
    expect(circle.querySelector('[data-ring="地盘"][data-branch="午"]')).toHaveAttribute("data-highlight", "true");
    expect(circle.querySelector('[data-ring="天盘"][data-branch="寅"]')).toHaveAttribute("data-highlight", "true");
    expect(circle.textContent).toContain("青龙");
    expect(circle.textContent).toContain("逆三合式");
  });

  it("圆盘取象每个方位只占一个键盘焦点，并联动右栏", async () => {
    render(<LiuRenWorkbench chart={chart as any} />);
    await screen.findByText(/己巳年.*丙子月/);
    chooseSelectValue("取象", "1");
    chooseSelectValue("盘式", "circle");
    const circle = screen.getByRole("group", { name: "六壬圆形盘" });
    expect(within(circle).getAllByRole("button")).toHaveLength(12);
    fireEvent.keyDown(within(circle).getByRole("button", { name: /地盘午，天盘寅/ }), { key: "Enter" });
    expect(screen.getByRole("tab", { name: "取象" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel").textContent).toContain("寅");
  });

  it("切换时间算法时等待新结果，较早的响应不能覆盖当前盘", async () => {
    const pending: Array<{ timeAlg: number; resolve: (value: any) => void }> = [];
    vi.mocked(calculateChartNative).mockImplementation(({ kind, name, params }: any) => {
      if (kind === "astrology") return Promise.resolve({ result: { chart: astro } });
      if (name === "六壬卜卦人") return Promise.resolve({ result: { liureng } });
      return new Promise(resolve => pending.push({ timeAlg: params.options.timeAlg, resolve }));
    });
    render(<LiuRenWorkbench chart={chart as any} />);
    await waitFor(() => expect(pending).toHaveLength(1));
    chooseSelectValue("时间算法", "1");
    await waitFor(() => expect(pending).toHaveLength(2));
    pending[1].resolve({ result: { liureng: { ...liureng, nongli: { ...liureng.nongli, solarTime: "1990-01-01 12:00:00" } } } });
    expect(await screen.findByText(/直接时间.*12:00:00/)).toBeInTheDocument();
    pending[0].resolve({ result: { liureng } });
    await waitFor(() => expect(screen.queryByText(/真太阳时.*11:53:54/)).not.toBeInTheDocument());
  });
});
