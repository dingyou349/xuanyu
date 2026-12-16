import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { CetianWorkbench } from "../src/renderers/cetian/CetianWorkbench";
import { invokeCnyibuNativeResult } from "../src/renderers/cnyibuNativeRpc";
import { cetianXiu } from "../src/renderers/cetian/cetianXiu";

vi.mock("../src/renderers/cnyibuNativeRpc", () => ({ invokeCnyibuNativeResult: vi.fn() }));
vi.mock("../src/components/time/TimePlaceControls", () => ({
  parseCoordinateDegrees: (v: unknown) => typeof v === "number" ? v : undefined,
  TimePlaceControls: ({ value, onChange, onApply }: any) => <div>
    <button onClick={() => onChange({ ...value, date: "1990-01-02" }, "edit")}>修改时间</button>
    <button onClick={() => onApply ? onApply(value) : onChange(value, "confirm")}>确定时地</button>
  </div>,
}));

const names = ["命宮", "財帛宮", "兄弟宮", "田宅宮", "男女宮", "奴僕宮", "妻妾宮", "疾厄宮", "遷移宮", "官祿宮", "福德宮", "相貌宮"];
const monkNames = ["命宮", "衣鉢宮", "徒弟宮", "本師宮", "小師宮", "人刀宮", "僧道宮", "疾厄宮", "遊行宮", "師號宮", "福德宮", "相品宮"];
const branches = "子丑寅卯辰巳午未申酉戌亥";
const palaces = names.map((name, index) => {
  const branch = (2 - index + 12) % 12;
  return { index, name, branch, branch_name: branches[branch], stem_name: "", stars: [index ? `星${index}` : "天祿"], aux_stars: [], brightness: index ? {} : { 天祿: "廟" }, da_xian: `${index * 10 + 1}~${index * 10 + 10}`, da_xian_start: index * 10 + 1, sihua: {}, flying_stars: index ? {} : { 天祿: "戌" }, patterns: [] };
});
const full = { coreChartAvailable: true, completeCetianAvailable: true, lunar_year: 1990, lunar_month: 1, lunar_day: 1, lunar_year_stem: 6, lunar_year_branch: 6, hour_branch: 6, ming_gong_branch: 2, shen_gong_branch: 4, ziwei_branch: 1, yin_yang: "陽", lunar_year_ganzhi: "庚午", lunar_month_name: "正月", lunar_day_name: "初一", hour_branch_name: "午時", solar_term_influence: "立春", sun_longitude_used: 224.654, palaces, star_flight: { 天祿: { from_branch: 2, to_branch: 10, nature: "祿星飛化" } }, active_patterns: [{ name: "刑哭夾命", stars: ["天刑", "天哭"], meaning: "命宮受夾", palace_branch: 2 }], missing_sections: [] };
const chart = { kind: "cetian-yiyu", name: "策天", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" }, result: {} } as any;

async function choose(label: string, option: string) {
  fireEvent.click(screen.getByRole("combobox", { name: label }));
  const item = await screen.findByRole("option", { name: option });
  fireEvent.pointerDown(item, { pointerType: "mouse" });
  fireEvent.click(item);
}

beforeEach(() => {
  localStorage.removeItem("xuanyu.cetian.settings.v1");
  localStorage.removeItem("horosa.sidebar.collapse.v1");
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  vi.mocked(invokeCnyibuNativeResult).mockImplementation(async (endpoint, p: any) => {
    if (endpoint.endsWith("full-chart")) {
      return (p.method === "book" && p.palaceNameMode === "monk"
        ? { ...full, palaces: full.palaces.map((row, idx) => ({ ...row, name: monkNames[idx] || row.name })) }
        : full) as any;
    }
    switch (p.method) {
      case "compute_zayao": return [{ 天羅: p.tianluo_mode === "zhongtian" ? 5 : 2 }, {}] as any;
      case "compute_liunian": return { liunian_year: p.liunian_year, xu_sui: 37, zhuxu: { 紫微: 2 }, qisha: {}, feiku: 5, xiaoku: 6, shiqi: [], qisha_mode: p.qisha_mode } as any;
      case "compute_yunxian": return { daxian: palaces.map(row => ({ ...row, start: row.da_xian_start, range: row.da_xian, palace: row.name, xian_name: "禄限", buwei: "本位" })), tongxian: [], xiongxian: [], jixian: [], shun: true } as any;
      case "compute_nayin": return { ganzhi: "庚午", wuxing: "土" } as any;
      case "compute_huizhao": return { sizheng: [2, 5, 8, 11], sanhe: [2, 6, 10], duizhao: 8, per_palace: { "2": ["命宮本位"] }, note: "四正宮中最要強" } as any;
      case "compute_shensha": return { suiqian: [], suihou: [], niangan_benming: [], niangan_liunian: [], yuesha: [] } as any;
      case "compute_bianyao": return { benming: [], liunian: [] } as any;
      default: return [] as any;
    }
  });
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

describe("策天飞星工作台", () => {
  it("书法典籍按需读取，失败可重试，返回页签沿用已加载的篇目", async () => {
    const rpc = vi.mocked(invokeCnyibuNativeResult);
    const calculate = rpc.getMockImplementation()!;
    let attempts = 0;
    let finish: (value: any) => void = () => {};
    rpc.mockImplementation((endpoint, params, options) => {
      if (endpoint !== "cetian/texts") return calculate(endpoint, params, options);
      if (++attempts === 1) return Promise.reject(new Error("本地服务不可达"));
      return new Promise(resolve => { finish = resolve; });
    });
    render(<CetianWorkbench chart={chart} />);
    const grid = await screen.findByRole("region", { name: "策天十二宫" });
    fireEvent.click(screen.getByRole("tab", { name: "典籍" }));
    const panel = () => screen.getByRole("tabpanel");
    expect(panel()).toHaveTextContent("正命二十八宿移语");
    expect(attempts).toBe(0);
    fireEvent.click(within(panel()).getByRole("button", { name: "加载典籍全文" }));
    expect(await within(panel()).findByRole("alert")).toHaveTextContent("本地服务不可达");
    fireEvent.click(within(panel()).getByRole("button", { name: "重试" }));
    expect(within(panel()).getByRole("button", { name: "加载中…" })).toBeDisabled();
    fireEvent.click(screen.getByRole("tab", { name: "概览" }));
    finish({ texts: { zhaodan: { title: "照胆经叙跋", sections: [{ subtitle: "", body: "立命即知富贵。" }] } } });
    fireEvent.click(screen.getByRole("tab", { name: "典籍" }));
    const chapter = await within(panel()).findByText("照胆经叙跋");
    fireEvent.click(chapter);
    expect(within(panel()).getByText("立命即知富贵。")).toBeInTheDocument();
    expect(attempts).toBe(2);
    expect(grid).toBeVisible();
    expect(rpc).toHaveBeenCalledWith("cetian/texts", {}, expect.anything());
  });

  it("按当前公历时地起十二宫，选项影响请求和盘面", async () => {
    const change = vi.fn();
    render(<CetianWorkbench chart={chart} onRecalculate={vi.fn()} onWorkspaceOptionsChange={change} />);
    const grid = await screen.findByRole("region", { name: "策天十二宫" });
    expect(within(grid).getAllByTestId("cetian-palace")).toHaveLength(12);
    expect(grid).toHaveTextContent("天祿");
    await waitFor(() => expect(grid).toHaveTextContent("天羅"));
    expect(vi.mocked(invokeCnyibuNativeResult)).toHaveBeenCalledWith("mingother/cetian/full-chart", expect.objectContaining({ date: "1990-01-01", time: "12:00:00", latitude: 30, longitude: 120, gender: "男", method: "book" }), expect.anything());
    expect(screen.queryByText("真实农历年")).not.toBeInTheDocument();

    await choose("罗网", "中天太极·月时法");
    await waitFor(() => expect(vi.mocked(invokeCnyibuNativeResult)).toHaveBeenCalledWith("mingother/cetian/yiyu", expect.objectContaining({ method: "compute_zayao", tianluo_mode: "zhongtian" }), expect.anything()));
    expect(change).toHaveBeenLastCalledWith(expect.objectContaining({ cetianTianluoMode: "zhongtian" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "杂曜" }));
    await waitFor(() => expect(grid).not.toHaveTextContent("天羅"));
    await choose("宫名", "僧道起法");
    await waitFor(() => expect(screen.getByRole("region", { name: "策天十二宫" })).toHaveTextContent("衣鉢"));
    fireEvent.click(screen.getByRole("tab", { name: "宫位" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("衣鉢宮");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("太阳躔亢金龍");
  });

  it("时地编辑即时提交最新值，原法显示对应的选项并如实报告未支持的数据", async () => {
    const recalculate = vi.fn();
    render(<CetianWorkbench chart={chart} onRecalculate={recalculate} />);
    await screen.findByRole("region", { name: "策天十二宫" });
    fireEvent.click(screen.getByText("修改时间"));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-02", latitude: 30, longitude: 120 }));
    expect(screen.getByText(/等待盘面更新/)).toBeVisible();
    fireEvent.click(screen.getByText("确定时地"));
    expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({ date: "1990-01-02", latitude: 30, longitude: 120 }));
    await choose("算法", "原法·标准紫微");
    expect(screen.getByRole("combobox", { name: "农历" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "正曜" })).toBeVisible();
    expect(screen.queryByRole("combobox", { name: "罗网" })).not.toBeInTheDocument();
    await waitFor(() => expect(vi.mocked(invokeCnyibuNativeResult)).toHaveBeenCalledWith("mingother/cetian/full-chart", expect.objectContaining({ method: "kentang" }), expect.anything()));
  });
  it("三日宫按源表处理黄经边界，缺黄经不造结果", () => {
    expect(cetianXiu(224.654, 2, 4)).toMatchObject({ current: "亢金龍", front: "氐土貉", back: "亢金龍", frontBranch: 4, backBranch: 0 });
    expect(cetianXiu(0, 2, 4)?.current).toBe("室火豬");
    expect(cetianXiu(undefined, 2, 4)).toBeNull();
  });
  it("原法飞星格局开关控制真实飞化和格局显示", async () => {
    const original = { ...chart, params: { ...chart.params, options: { cetianMethod: "kentang" } } };
    render(<CetianWorkbench chart={original} />);
    const grid = await screen.findByRole("region", { name: "策天十二宫" });
    expect(grid).toHaveTextContent("飞戌");
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("刑哭夾命");
    fireEvent.click(screen.getByRole("checkbox", { name: "飞星格局" }));
    expect(grid).not.toHaveTextContent("飞戌");
    expect(screen.getByRole("tabpanel")).not.toHaveTextContent("刑哭夾命");
  });
  it("书法宫位和运限展示返回的会照信息", async () => {
    render(<CetianWorkbench chart={chart} />);
    await screen.findByRole("region", { name: "策天十二宫" });
    fireEvent.click(screen.getByRole("tab", { name: "宫位" }));
    await waitFor(() => expect(screen.getByRole("tabpanel")).toHaveTextContent("命宮本位"));
    fireEvent.click(screen.getByRole("tab", { name: "运限" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("四正宮中最要強");
  });
  it("手机以十二宫为主，参数和判读抽屉保留当前选择", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: true,
      addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    render(<CetianWorkbench chart={chart} onRecalculate={vi.fn()} />);
    const grid = await screen.findByRole("region", { name: "策天十二宫" });
    expect(grid).toBeVisible();
    expect(screen.queryByRole("complementary", { name: "策天飞星设置" })).toBeNull();
    expect(screen.queryByRole("complementary", { name: "策天其他信息" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "策天参数" }));
    let settings = screen.getByRole("dialog", { name: "策天参数" });
    await choose("宫名", "僧道起法");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    await waitFor(() => expect(screen.getByRole("region", { name: "策天十二宫" })).toHaveTextContent("衣鉢"));
    fireEvent.click(screen.getByRole("button", { name: "策天参数" }));
    settings = screen.getByRole("dialog", { name: "策天参数" });
    expect(within(settings).getByRole("combobox", { name: "宫名" })).toHaveAttribute("data-value", "monk");
    fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "策天判读" }));
    let details = screen.getByRole("dialog", { name: "策天判读" });
    fireEvent.click(within(details).getByRole("tab", { name: "宫位" }));
    expect(within(details).getByRole("tabpanel")).toHaveTextContent("衣鉢宮");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "策天判读" }));
    details = screen.getByRole("dialog", { name: "策天判读" });
    expect(within(details).getByRole("tab", { name: "宫位" })).toHaveAttribute("aria-selected", "true");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "放大盘面" }));
    expect(screen.getByRole("region", { name: "策天十二宫" }).parentElement).toHaveClass("is-zoomed");
  });
});
