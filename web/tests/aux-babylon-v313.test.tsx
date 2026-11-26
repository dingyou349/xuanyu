import { chooseSelectValue } from "./helpers/select";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BabylonPanel, babylonJdnOf } from "../src/renderers/babylon/BabylonPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";
import { julianDayIndex, MULAPIN } from "../src/platform/babylon";
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
import {loadTechniqueSnapshot,__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';
import {buildAuxiliaryExportDocument} from '../src/platform/aiExport';
const skyFixture=JSON.parse(readFileSync(resolve(process.cwd(),'../rust/horosa-western/test-data/babylon-tables-v314.json'),'utf8')).cases[0].result;

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@tauri-apps/api/core", () => ({ invoke }));

const input = { dateStr: "1989-12-31", timeStr: "12:00:00", zone: "+08:00", lat: 26.08, lon: 119.3 };
const planetLons: Record<string, number> = { Moon: 304.17, Sun: 255.85, Jupiter: 70.57, Venus: 281.64, Mercury: 271.14, Saturn: 261, Mars: 225.14 };
function result(sun = 255.85) {
  return { params: { date: "1989/12/31", siderealAyanamsa: "aldebaran_15tau" }, chart: { zodiacal: "Sidereal", houses: [], objects: Object.entries({ ...planetLons, Sun: sun }).map(([id, lon]) => ({ id, lon })) } };
}
function tropical() { return { result: { params: { date: "1989/12/31" }, chart: { zodiacal: "Tropical", houses: [], objects: [{ id: "Sun", lon: 0 }] } } }; }
function deferred<T>() { let resolve!: (value: T) => void; const promise = new Promise<T>((r) => { resolve = r; }); return { promise, resolve }; }

beforeEach(() => {
  localStorage.removeItem("horosa.babylon.settings.v1");
  sessionStorage.removeItem("horosa.babylon.tab.v1");
  (window as any).__TAURI_INTERNALS__ = {};
  invoke.mockReset();
  clearBabylonSkyCache();
  invoke.mockImplementation(async (cmd: string,args:any) => cmd === "calculate_chart" ? { result: result() } : args?.endpoint==='astroextra/babylontables'?{ResultCode:0,Result:skyFixture}:{ ResultCode: 1 });
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
});
afterEach(() => {
  cleanup(); delete (window as any).__TAURI_INTERNALS__; localStorage.removeItem("horosa.babylon.settings.v1"); sessionStorage.removeItem("horosa.babylon.tab.v1"); __resetAiSnapshots();
});

describe("巴比伦辅盘参考端行为", () => {
  it('binds exports to the original host identity when a separate natal chart is used for drawing',async()=>{
    const params={date:'1989/12/31',time:'12:00:00',zone:'+08:00',lat:26.08,lon:119.3,hsys:0};
    const original={kind:'germany',name:'原始宿主',params,coreVersion:'synthetic',result:{}};
    const natal={...original,kind:'astrology',coreVersion:'natal-synthetic',result:tropical().result};
    render(<BabylonPanel {...input} {...{chart:natal,sourceChart:original} as any} referenceLayout/>);
    await waitFor(()=>expect(loadTechniqueSnapshot('babylon')?.content).toContain('[天象实算]'));
    expect(buildAuxiliaryExportDocument({subtab:{id:'babylon',label:'巴比伦'},chart:original as any})?.hasSnapshot).toBe(true);
  });
  it('uses the complete source clock and classical options when props contain only a saved chart',async()=>{
    const params={date:'1989/12/31',time:'09:37:12',zone:'+05:30',lat:'26n04',lon:'119e18',hsys:3,topocentricMoon:1};
    render(<BabylonPanel chart={{params,result:tropical().result}} referenceLayout/>);
    await waitFor(()=>expect(invoke.mock.calls.find(([cmd])=>cmd==='calculate_chart')?.[1].params).toMatchObject({...params,zodiacal:1,siderealAyanamsa:'aldebaran_15tau'}));
    await waitFor(()=>expect(loadTechniqueSnapshot('babylon')?.content).toContain('实算历象'));
    expect(loadTechniqueSnapshot('babylon')?.content).toContain('未取数');
    __resetTechniqueSnapshots();
  });
  it('does not manufacture a noon chart from an incomplete birth input',async()=>{
    render(<BabylonPanel dateStr="1989-12-31" referenceLayout/>);
    await screen.findByText(/缺少有效时间或时区/);
    expect(invoke.mock.calls.filter(([cmd])=>cmd==='calculate_chart')).toHaveLength(0);
  });
  it("进入时自动排毕宿锚盘，取代宿主回归黄道数据，并将真实结果用于轮盘和 AI 快照", async () => {
    render(<BabylonPanel {...input} chart={tropical()} referenceLayout />);
    await waitFor(() => expect(screen.getByLabelText("巴比伦个人星盘")).toHaveTextContent("射手 15°"));
    const calls = invoke.mock.calls.filter(([cmd]) => cmd === "calculate_chart");
    expect(calls).toHaveLength(1);
    expect(calls[0][1].params).toMatchObject({ date: "1989/12/31", time: "12:00:00", zone: "+08:00", lat: 26.08, lon: 119.3, zodiacal: 1, siderealAyanamsa: "aldebaran_15tau" });
    expect(screen.getByLabelText("巴比伦个人星盘")).toHaveTextContent("射手 15°");
    await waitFor(() => expect(collectAiSnapshots().find(s => s.id === "babylon.chart")?.text).toContain("射手"));
    expect(screen.getByRole("img", { name: /恒星黄道星盘/ })).toBeInTheDocument();
  });

  it("更换出生数据时丢弃迟到的旧排盘结果", async () => {
    const old = deferred<any>(); const next = deferred<any>();
    invoke.mockImplementation((cmd: string) => cmd === "calculate_chart" ? (invoke.mock.calls.filter(([c]) => c === "calculate_chart").length === 1 ? old.promise : next.promise) : Promise.resolve({ ResultCode: 1 }));
    const view = render(<BabylonPanel {...input} chart={tropical()} referenceLayout />);
    await waitFor(() => expect(invoke.mock.calls.filter(([cmd]) => cmd === "calculate_chart")).toHaveLength(1));
    view.rerender(<BabylonPanel {...input} dateStr="1990-01-01" chart={tropical()} referenceLayout />);
    await waitFor(() => expect(invoke.mock.calls.filter(([cmd]) => cmd === "calculate_chart")).toHaveLength(2));
    await act(async () => next.resolve({ result: result(100) }));
    await waitFor(() => expect(screen.getByLabelText("巴比伦个人星盘")).toHaveTextContent("巨蟹 10°"));
    await act(async () => old.resolve({ result: result(255.85) }));
    expect(screen.getByLabelText("巴比伦个人星盘")).toHaveTextContent("巨蟹 10°");
    expect(screen.getByLabelText("巴比伦个人星盘")).not.toHaveTextContent("射手 15°");
  });

  it("实算历象完整显示月相和邻近食，并位于七曜之后", async () => {
    invoke.mockImplementation(async (cmd: string, args: any) => {
      if (cmd !== "universal_backend_rpc") return { ResultCode: 1 };
      if (args.payload.date !== args.payload.endDate) return { ResultCode: 0, Result: {
        lunarPhases: [
          { phase: "Full Moon", jd: 2447873, date: "1989-12-13", sign: "Gemini" },
          { phase: "New Moon", jd: 2447888, date: "1989-12-28" },
        ],
        eclipses: [{ date: "1990-01-27", jd: 2447919, type: "solar_eclipse", eclipseType: "annular", digit: 11.8 }],
      } };
      return { ResultCode: 0, Result: { riseSet: [
        { body: "Sun", rise: { jd: 2447873.25 } },
        { body: "Moon", set: { jd: 2447873.27 }, rise: { jd: 2447873.23 } },
      ] } };
    });
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    const card = await screen.findByText("Lunar Three 与邻近食（实算）");
    const text = card.parentElement!;
    expect(text).toHaveTextContent("前月长");
    expect(text).toHaveTextContent("1989-12-13");
    expect(text).toHaveTextContent("1989-12-28");
    expect(text).toHaveTextContent("1990-01-27");
    expect(text).toHaveTextContent("NA（日出→月落）");
    expect(text).toHaveTextContent("KUR（月出→日出）");
    const readout = screen.getByLabelText("巴比伦个人星盘");
    expect(readout.textContent!.indexOf("七曜按宫")).toBeLessThan(readout.textContent!.indexOf("Lunar Three"));
    expect(readout.textContent!.indexOf("Lunar Three")).toBeLessThan(readout.textContent!.indexOf("该年分至"));
  });

  it("逐项设置可作用于对应文类并跨重开保留，切派系清除覆盖", () => {
    const view = render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    chooseSelectValue("分至规范", "B8");
    chooseSelectValue("纪元显示", "arsacid");
    expect(screen.getByLabelText("巴比伦个人星盘")).toHaveTextContent("安息纪元");
    fireEvent.click(screen.getByRole("tab", { name: "微黄道" }));
    chooseSelectValue("十二分变体", "A");
    expect(screen.getByLabelText("巴比伦微黄道")).toHaveTextContent("三算法读出（变体 A）");
    view.unmount();
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    expect(screen.getByRole("tab", { name: "微黄道" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("十二分变体")).toHaveAttribute("data-value", "A");
    fireEvent.click(screen.getByRole("tab", { name: "个人星盘" }));
    expect(screen.getByLabelText("分至规范")).toHaveAttribute("data-value", "B8");
    expect(screen.getByLabelText("纪元显示")).toHaveAttribute("data-value", "arsacid");
    chooseSelectValue("巴比伦派系", "systemA");
    expect(screen.getByLabelText("分至规范")).toHaveAttribute("data-value", "A10");
    expect(screen.getByLabelText("纪元显示")).toHaveAttribute("data-value", "seleucid");
  });

  it("密集行星在盘面分开显示，宫名保留楔文，公元前按历史纪年计算历日", () => {
    const close = result(100);
    close.chart.objects.find(p => p.id === "Moon")!.lon = 100.25;
    render(<BabylonPanel chart={{ result: close }} referenceLayout />);
    const wheel = screen.getByRole("img", { name: /恒星黄道星盘/ });
    expect(wheel).toHaveTextContent("LÚ.ḪUN.GÁ");
    expect(wheel).toHaveTextContent("日之屋");
    expect(wheel.querySelector("title")?.textContent).toContain("雇工头之前星");
    const [, , width, height] = (wheel.getAttribute("viewBox") || "0 0 420 420").split(/\s+/).map(Number);
    const position = (planet: string) => {
      const text = wheel.querySelector(`[data-planet="${planet}"] text`)!;
      return [Number(text.getAttribute("x")) - width / 2, Number(text.getAttribute("y")) - (height === 600 ? 7.5 : 5) - height / 2];
    };
    const [sx, sy] = position("sun"); const [mx, my] = position("moon");
    const gap = Math.acos((sx * mx + sy * my) / (Math.hypot(sx, sy) * Math.hypot(mx, my))) * 180 / Math.PI;
    expect(gap).toBeGreaterThanOrEqual(7.99);
    expect(babylonJdnOf({ params: { date: "0300/04/09", ad: -1 } })).toBe(julianDayIndex(-300, 4, 9));
  });

  it("数理星历按选中行星和派系展示对应的阶梯、锯齿及月亮图", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "数理星历" }));
    expect(screen.getByRole("img", { name: "会合弧阶梯函数" })).toHaveTextContent("36;0");
    expect(screen.getByText("日期常数")).toBeInTheDocument();
    chooseSelectValue("巴比伦派系", "systemB");
    expect(screen.getByRole("img", { name: "木星锯齿函数" }).querySelector("polyline")?.getAttribute("points")?.split(" ")).toHaveLength(30);
    fireEvent.click(screen.getByRole("button", { name: "月亮" }));
    expect(screen.getByRole("img", { name: "月亮 Φ 锯齿函数" }).querySelector("polyline")?.getAttribute("points")?.split(" ")).toHaveLength(40);
  });

  it("数理星历按行星显示对应的参考说明，食周期仅在月亮页展示", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "数理星历" }));
    expect(screen.queryByText(/Saros 食可能格局/)).not.toBeInTheDocument();
    expect(screen.getByText(/现象序列（自本盘位置推演 24 步）/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "水星" }));
    expect(screen.getByText("水星四相位分带（逐带核得）")).toBeInTheDocument();
    expect(screen.getByText(/14 个振幅/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "土星" }));
    expect(screen.getByText("锯齿（System B）参数")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "金星" }));
    expect(screen.getByText("金星说明")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "月亮" }));
    expect(screen.getByText(/Saros 食可能格局/)).toBeInTheDocument();
  });

  it("水星和金星相位通过统一下拉框切换并更新序列", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "数理星历" }));
    fireEvent.click(screen.getByRole("button", { name: "水星" }));
    const mercuryRows = screen.getByLabelText("巴比伦数理星历").querySelector("tbody")!.textContent;
    chooseSelectValue("水星相位", "ef");
    expect(screen.getByRole("combobox", { name: "水星相位" })).toHaveAttribute("data-value", "ef");
    expect(screen.getByLabelText("巴比伦数理星历").querySelector("tbody")!.textContent).not.toBe(mercuryRows);
    fireEvent.click(screen.getByRole("button", { name: "金星" }));
    chooseSelectValue("金星相位", "mf");
    expect(screen.getByRole("combobox", { name: "金星相位" })).toHaveAttribute("data-value", "mf");
    expect(screen.getByRole("img", { name: "会合弧阶梯函数" })).toBeInTheDocument();
  });

  it("图式天文显示三道星空，并可切换中天环", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "图式天文" }));
    const paths = screen.getByRole("img", { name: "三道星空" });
    expect(paths.querySelectorAll("circle")).toHaveLength(MULAPIN.paths.enlil.stars.length + MULAPIN.paths.anu.stars.length + MULAPIN.paths.ea.stars.length);
    expect(paths).toHaveTextContent(MULAPIN.paths.enlil.cn);
    fireEvent.click(screen.getByRole("button", { name: "ziqpu 中天环" }));
    const ring = screen.getByRole("img", { name: "ziqpu 中天环" });
    expect(ring).toHaveTextContent("借以夜间报时");
    expect(ring.querySelector("title")?.textContent).toContain("距前星");
    expect(screen.getByText("ziqpu 距表出处")).toBeInTheDocument();
  });

  it("微黄道可选择本盘月亮、太阳、经典算例和网格，迟到的月亮不会覆盖手选", () => {
    const view = render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "微黄道" }));
    const source = screen.getByLabelText("微黄道来源");
    expect(source).toHaveAttribute("data-value", "moon");
    chooseSelectValue("微黄道来源", "sun");
    expect(screen.getByText(/^当前位置：/)).toHaveTextContent("射手");
    chooseSelectValue("微黄道来源", "classic");
    expect(screen.getByText(/^当前位置：/)).toHaveTextContent("摩羯");
    const updated = result(); updated.chart.objects.find(p => p.id === "Moon")!.lon = 10;
    view.rerender(<BabylonPanel chart={{ result: updated }} referenceLayout />);
    expect(source).toHaveAttribute("data-value", "classic");
    expect(screen.getByText(/^当前位置：/)).toHaveTextContent("摩羯");
    fireEvent.click(screen.getByTitle(/白羊第 1 段/));
    expect(source).toHaveAttribute("data-value", "custom");
    expect(screen.getByText(/^当前位置：/)).toHaveTextContent("白羊");
  });

  it("医疗占星按本盘月亮选中宫位，可切换并查看全部身体对应", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "医疗占星" }));
    expect(screen.getByLabelText("星医对应")).toHaveTextContent("水瓶 · 星医对应");
    const table = screen.getByRole("table", { name: "宫位与身体对应" });
    expect(table.querySelectorAll("tbody tr")).toHaveLength(12);
    expect(table).toHaveTextContent("GU.DU (qinnatu)");
    fireEvent.click(screen.getByRole("button", { name: /天秤.*臀/ }));
    expect(screen.getByLabelText("星医对应")).toHaveTextContent("天秤 · 星医对应");
    expect(screen.getByLabelText("星医对应")).toHaveTextContent("GU.DU (qinnatu)");
  });

  it("天象预兆按出生月标出四方所属，并展示预兆分段", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "天象预兆" }));
    const compass = screen.getByRole("img", { name: "四国月食地理" });
    expect(compass).toHaveTextContent("本盘生月（10 月）所主：Elam");
    for (const land of ["Akkad", "Subartu", "Elam", "Amurru"]) expect(compass).toHaveTextContent(land);
    expect(screen.getByText("大预兆系列 · 四神分段")).toBeInTheDocument();
  });

  it("年历预测展示本盘目标年与各行星取数周期", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "年历预测" }));
    const diagram = screen.getByRole("img", { name: "目标年取数图" });
    expect(diagram).toHaveTextContent("目标年 2300");
    expect(diagram).toHaveTextContent("木星 −71");
    expect(diagram).toHaveTextContent("月 −18");
    expect(diagram.querySelectorAll("path")).toHaveLength(8);
    expect(screen.getByText("本盘目标年取数（S.E.2300）")).toBeInTheDocument();
  });

  it("吉日历保留出生日期、满月标记及医疗吉日链", () => {
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "吉日历" }));
    const calendar = screen.getByLabelText("出生月历");
    expect(calendar.children).toHaveLength(30);
    expect(calendar.children[1]).toHaveTextContent("出生日");
    expect(calendar.children[13]).toHaveTextContent("理想满月");
    expect(calendar.children[12]).toHaveTextContent("满月落此凶");
    expect(screen.getByText("医疗吉日链")).toBeInTheDocument();
  });

  it("热更新或刷新重建巴比伦面板时恢复当前子页签", () => {
    const view = render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    fireEvent.click(screen.getByRole("tab", { name: "医疗占星" }));
    view.unmount();
    render(<BabylonPanel chart={{ result: result() }} referenceLayout />);
    expect(screen.getByRole("tab", { name: "医疗占星" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("巴比伦医疗占星")).toBeInTheDocument();
  });

  it("恢复医疗占星后，迟到的月亮用于初始化宫位", async () => {
    sessionStorage.setItem("horosa.babylon.tab.v1", "melothesia");
    const pending = deferred<any>();
    invoke.mockImplementation((cmd: string) => cmd === "calculate_chart" ? pending.promise : Promise.resolve({ ResultCode: 1 }));
    render(<BabylonPanel {...input} chart={tropical()} referenceLayout />);
    await act(async () => pending.resolve({ result: result() }));
    expect(screen.getByLabelText("星医对应")).toHaveTextContent("水瓶 · 星医对应");
  });

  it("医疗占星中迟到的月亮不覆盖用户手选", async () => {
    sessionStorage.setItem("horosa.babylon.tab.v1", "melothesia");
    const pending = deferred<any>();
    invoke.mockImplementation((cmd: string) => cmd === "calculate_chart" ? pending.promise : Promise.resolve({ ResultCode: 1 }));
    render(<BabylonPanel {...input} chart={tropical()} referenceLayout />);
    fireEvent.click(screen.getByRole("button", { name: /天秤.*臀/ }));
    await act(async () => pending.resolve({ result: result() }));
    expect(screen.getByLabelText("星医对应")).toHaveTextContent("天秤 · 星医对应");
  });
});
