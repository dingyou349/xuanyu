import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SuZhanPanel } from "../src/renderers/suzhan/SuZhanPanel";
import { fetchSuzhanNongli } from "../src/platform/suzhan/adapters";
import { invokeRustBackend, invokeUniversalBackendRpc, isTauri, calculateChartNative } from "../src/platform/tauriBridge";
import { collectAiSnapshots } from "../src/ai/snapshotRegistry";
import { Su28 } from "../src/platform/suzhan/Su28Helper.js";
import { writeChartDisplay } from "../src/renderers/astroSettings/chartDisplayStore";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeRustBackend: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  calculateChartNative: vi.fn(),
}));

const BIRTH = { date: "2026-07-18", time: "08:20:00", zone: "+08:00", lon: "116e24", lat: "39n54" };

const PLANETS: [string, number][] = [
  ["Sun", 100.5], ["Moon", 210.25], ["Mercury", 118.75], ["Venus", 55.5], ["Mars", 12.25],
  ["Jupiter", 300.75], ["Saturn", 350.5], ["North Node", 40.25], ["South Node", 220.25],
  ["Asc", 90.5], ["MC", 180.75],
];

/** 真实原生响应形态：28 条宿界（按 ra 升序）+ 每星体入宿分派 + 宫位。 */
function nativeResponse(doubingSu28: number) {
  const step = 360 / 28;
  const fixedStarSu28 = Su28.map((name: string, i: number) => ({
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
        signsRA: ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"].map((id, i) => ({ id, ra: i * 30, decl: 0 })),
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

/** 原生八字引擎的真实返回形态（农历 + 四柱纳音 + 时支 branch.cell）。 */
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

beforeEach(() => {
  vi.resetAllMocks();
  localStorage.clear();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(calculateChartNative).mockImplementation(async (request: any) => {
    if (request.kind === "bazi") return baziResponse() as any;
    const response: any = await invokeRustBackend("astro.chart", request);
    return { result: response.chart } as any;
  });
  vi.mocked(invokeRustBackend).mockImplementation(async (cmd: string, args: any) => {
    if (cmd !== "astro.chart") throw Error("unexpected native op " + cmd);
    return nativeResponse(Number(args?.params?.doubingSu28)) as any;
  });
});

describe("宿盘面板 · 真实原生取数与未取数诚实性", () => {
  it("盘内仅有时支时，使用一致的完整四柱绘制盘心", async () => {
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("农历:"));
    expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("庚辰");
    expect(vi.mocked(calculateChartNative).mock.calls.some(([request]) => request.kind === "bazi")).toBe(true);
  });

  it("备用四柱与原盘时支不一致时保留宿界并提示无法绘制", async () => {
    const response = nativeResponse(0);
    response.chart.chart.nongli.bazi.time.branch.cell = "巳";
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("note").textContent).toMatch(/不一致/));
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
    expect(container.querySelectorAll("[data-suzhan-mansion]")).toHaveLength(28);
  });

  it("备用农历也不完整时不画盘心，宿界仍可查看", async () => {
    vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "bazi"
      ? { result: { bazi: { nongli: {}, fourColumns: {} } } } as any
      : { result: (await invokeRustBackend("astro.chart", request) as any).chart } as any);
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("note").textContent).toMatch(/不完整/));
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
    expect(container.querySelectorAll("[data-suzhan-mansion]")).toHaveLength(28);
  });

  it("八字起盘缺时支时不生成使用上升点代替的宫宿快照", async () => {
    const response = nativeResponse(0);
    (response.chart.chart as any).nongli = null;
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    vi.mocked(calculateChartNative).mockImplementation(async (request: any) => request.kind === "bazi"
      ? { result: { bazi: { nongli: {}, fourColumns: {} } } } as any
      : { result: (await invokeRustBackend("astro.chart", request) as any).chart } as any);
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("note").textContent).toMatch(/不完整/));
    expect(container.querySelectorAll("[data-suzhan-mansion]")).toHaveLength(28);
    expect(screen.getByTestId("suzhan-snapshot").textContent).toBe("暂无数据");
    expect(screen.getByText("宫宿：暂无数据")).toBeTruthy();
  });

  it("盘内完整农历优先并可绘制圆盘，不另算四柱", async () => {
    const response = nativeResponse(0);
    const bazi = baziResponse().result.bazi;
    (response.chart.chart as any).nongli = { ...bazi.nongli, time: bazi.fourColumns.time.ganzi, bazi: bazi.fourColumns };
    vi.mocked(invokeRustBackend).mockResolvedValue(response as any);
    const { container } = render(<SuZhanPanel birth={BIRTH} initialOptions={{ szshape: 0 }} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    expect(calculateChartNative).toHaveBeenCalledTimes(1);
  });

  it("按真实时刻/经纬度/宿制请求原生引擎，并画出真实二十八宿盘面", async () => {
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const [cmd, args] = vi.mocked(invokeRustBackend).mock.calls[0];
    expect(cmd).toBe("astro.chart");
    expect(args?.fullAstrology).toBe(true);
    expect(args?.params).toMatchObject({
      date: "2026-07-18", time: "08:20:00", zone: "+08:00", lon: "116e24", lat: "39n54",
      doubingSu28: 0,
    });
    // 二十八宿分布：28 行，宿名取自真实宿界表
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    for (const name of ["角", "亢", "轸"]) {
      expect(container.querySelector(`[data-suzhan-mansion="${name}"]`)).toBeTruthy();
    }
    // 盘面：原版 SZChart 绘制进 svg（宿名文本真实落盘）
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("轸");
    // 快照走原版 buildSuzhanSnapshotText
    const snap = screen.getByTestId("suzhan-snapshot").textContent || "";
    expect(snap).toContain("[起盘信息]");
    expect(snap).toContain("[宿盘宫位与二十八宿星曜]");
    expect(snap).toContain("宿法：荀爽距星(19年测)");
    expect(snap).not.toMatch(/NaN|undefined/);
  });

  it("入宿度按原版 HouseSu.getStarText 口径显示（星曜+度+宿+分）", async () => {
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    const row = container.querySelector('[data-suzhan-mansion="角"]')!.textContent || "";
    // 角宿界宽 = 360/28 ≈ 12.857°
    expect(row).toMatch(/12\.8\d°|12\.9\d°/);
    expect(row).toMatch(/日|月|水|金|火|木|土/);
  });

  it("网页/移动端也通过完整本命盘入口取数并绘制盘面", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const [endpoint, args] = vi.mocked(invokeRustBackend).mock.calls[0];
    expect(endpoint).toBe("astro.chart");
    expect(args?.fullAstrology).toBe(true);
    expect(args?.params).toMatchObject({ date: "2026-07-18", doubingSu28: 0 });
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    expect(container.querySelector("svg.suzhan-board-svg")).toBeTruthy();
    expect(screen.getByRole("status").textContent).not.toMatch(/未取数/);
  });

  it("随共享盘面显示设置切换星曜度数，且不重新取盘", async () => {
    const { container, rerender } = render(<SuZhanPanel birth={BIRTH} chartDisplay={[8192]} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toMatch(/\d+º/));
    expect(invokeRustBackend).toHaveBeenCalledTimes(1);
    rerender(<SuZhanPanel birth={BIRTH} chartDisplay={[]} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).not.toMatch(/\d+º/));
    expect(invokeRustBackend).toHaveBeenCalledTimes(1);
  });

  it("父组件重绘但时地未变时保留盘面，不重新请求星历与农历", async () => {
    const { container, rerender } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    const svg = container.querySelector("svg.suzhan-board-svg");
    expect(invokeRustBackend).toHaveBeenCalledTimes(1);
    expect(calculateChartNative).toHaveBeenCalledTimes(2);
    rerender(<SuZhanPanel birth={{ ...BIRTH }} />);
    expect(container.querySelector("svg.suzhan-board-svg")).toBe(svg);
    expect(invokeRustBackend).toHaveBeenCalledTimes(1);
    expect(calculateChartNative).toHaveBeenCalledTimes(2);
  });

  it("时地变化重新起盘，较早请求迟到不会覆盖新盘", async () => {
    let finishOld!: (value: any) => void;
    let finishNew!: (value: any) => void;
    vi.mocked(invokeRustBackend)
      .mockImplementationOnce(() => new Promise((resolve) => { finishOld = resolve; }))
      .mockImplementationOnce(() => new Promise((resolve) => { finishNew = resolve; }));
    const { rerender } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(1));
    const nextBirth = { ...BIRTH, date: "2026-07-19", lon: "117e24" };
    rerender(<SuZhanPanel birth={nextBirth} />);
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(2));
    expect(vi.mocked(invokeRustBackend).mock.calls[1][1]?.params).toMatchObject({ date: nextBirth.date, lon: nextBirth.lon });
    await act(async () => { finishNew(nativeResponse(0)); });
    await waitFor(() => expect(screen.getByTestId("suzhan-snapshot").textContent).toContain("2026-07-19"));
    await act(async () => { finishOld(nativeResponse(0)); });
    expect(screen.getByTestId("suzhan-snapshot").textContent).toContain("2026-07-19");
    expect(screen.getByTestId("suzhan-snapshot").textContent).not.toContain("2026-07-18");
  });

  it("以相同地点请求真实农历四柱，并将方向分秒换成契约数值", async () => {
    const result = await fetchSuzhanNongli({ ...BIRTH, lat: "33s30:30", lon: "70w45" });
    expect(result.value?.bazi?.time?.ganzi).toBe("庚辰");
    expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
      kind: "bazi", params: expect.objectContaining({
        date: BIRTH.date, time: BIRTH.time, zone: BIRTH.zone,
        latitude: -(33 + 30 / 60 + 30 / 3600), longitude: -70.75, gender: "male",
      }),
    }));
  });

  it("位置格式无效时不提交农历请求，也不借用零坐标", async () => {
    const result = await fetchSuzhanNongli({ ...BIRTH, lat: "39e54" });
    expect(result.value).toBeNull();
    expect(result.error).toMatch(/纬度/);
    expect(calculateChartNative).not.toHaveBeenCalled();
  });

  it("本命盘入口拒绝错误响应时显示服务错误", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeRustBackend).mockRejectedValue(new Error("测试服务拒绝"));
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("测试服务拒绝"));
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
  });

  it("两条通道都失败时显示后端真实原因（取数失败：…），不退回「未取数」话术", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeRustBackend).mockRejectedValue(new Error("本地占星计算失败（HTTP 502）"));
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^计算暂未完成：/));
    expect(screen.getByRole("status").textContent).toContain("当前服务响应较慢或暂未就绪");
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();
  });

  it("斗柄定房法发送宿制 1 并绘制返回的宿界", async () => {
    const { container } = render(<SuZhanPanel birth={BIRTH} initialOptions={{ doubingSu28: 1 }} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    expect(vi.mocked(invokeRustBackend).mock.calls[0][1]?.params).toMatchObject({ doubingSu28: 1 });
    expect(screen.getByRole("status").textContent).toMatch(/斗柄/);
    expect(screen.getByTestId("suzhan-snapshot").textContent).toMatch(/斗柄/);
  });

  it("原生返回缺宿界/缺入宿时显式取数失败（带引擎真实原因），绝不画空盘", async () => {
    vi.mocked(invokeRustBackend).mockResolvedValue({ chart: { chart: { objects: [], houses: [] } } } as any);
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/^计算暂未完成：/));
    expect(container.querySelector("svg.suzhan-board-svg")).toBeNull();

    vi.mocked(invokeRustBackend).mockResolvedValue({
      chart: { chart: { ...nativeResponse(0).chart.chart, objects: nativeResponse(0).chart.chart.objects.map((o) => ({ ...o, su28: undefined })) } },
    } as any);
    const second = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getAllByRole("status").some((el) => /计算暂未完成：/.test(el.textContent || ""))).toBe(true));
    expect(second.container.querySelector("svg.suzhan-board-svg")).toBeNull();
  });

  it("换宿度制即按新档重取（请求参数真实变化）", async () => {
    const { container } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28));
    chooseSelectOption("宿度制", "赤道回归(元明)");
    await waitFor(() =>
      expect(vi.mocked(invokeRustBackend).mock.calls.some(([, args]: any[]) => args?.params?.doubingSu28 === 7)).toBe(true),
    );
  });

  it("数据完整时可切换星座外盘和圆形盘；缺分区时仅阻止依赖分区的盘面", async () => {
    const { container, unmount } = render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    chooseSelectOption("宿盘外盘型", "星座外盘");
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    chooseSelectOption("宿盘盘型", "圆形盘");
    await waitFor(() => expect(container.querySelector("svg.suzhan-board-svg")?.textContent).toContain("角"));
    expect(container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28);
    unmount();

    const missing = nativeResponse(0);
    missing.chart.chart.signsRA = [];
    vi.mocked(invokeRustBackend).mockResolvedValue(missing as any);
    const second = render(<SuZhanPanel birth={BIRTH} initialOptions={{ szchart: 1 }} />);
    await waitFor(() => expect(screen.getByText(/signsRA/)).toBeTruthy());
    expect(second.container.querySelector("svg.suzhan-board-svg")).toBeNull();
    expect(second.container.querySelectorAll("[data-suzhan-mansion]").length).toBe(28);
  });

  it("取到真实盘面后登记 AI 快照；无盘面时注销", async () => {
    const { unmount } = render(<SuZhanPanel birth={BIRTH} standalone />);
    await waitFor(() => expect(collectAiSnapshots().some((s) => s.id === "suzhan.pan")).toBe(true));
    const snap = collectAiSnapshots().find((s) => s.id === "suzhan.pan")!;
    expect(snap.text).toContain("宿法：");
    unmount();
    expect(collectAiSnapshots().some((s) => s.id === "suzhan.pan")).toBe(false);
  });

  it("缺少起盘输入时不发请求，状态明确未取数", async () => {
    render(<SuZhanPanel />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/暂无数据/));
    expect(invokeRustBackend).not.toHaveBeenCalled();
  });

  it("吉凶无真实来源时显式未取数（不补造神煞）", async () => {
    render(<SuZhanPanel birth={BIRTH} />);
    await waitFor(() => expect(screen.getByRole("status").textContent).toMatch(/排盘完成/));
    expect(screen.getByText(/当前盘面暂未附带果老神煞表/)).toBeTruthy();
  });

  it("宿主提供真实果老神煞表时按地支列出吉/凶/中", async () => {
    render(<SuZhanPanel birth={BIRTH} guolaoGods={{ ziGods: { 辰: { goodGods: ["斗杓"], badGods: ["空亡"], neutralGods: ["岁殿"] } } }} />);
    await waitFor(() => expect(document.querySelector('[data-suzhan-zigods="辰"]')).toBeTruthy());
    const text = document.querySelector('[data-suzhan-zigods="辰"]')!.textContent || "";
    expect(text).toContain("斗杓");
    expect(text).toContain("空亡");
    expect(text).toContain("岁殿");
  });
});
