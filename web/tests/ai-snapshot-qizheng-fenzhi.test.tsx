import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {collectAiSnapshots,collectMountedAiSnapshots,registerAiSnapshot,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
import {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";
import {clearJieqiYearCache} from "../src/platform/jieqiYear";
import referenceYear from "./fixtures/fenzhi-reference-year-fuzhou.json";
import {extractChartTechniqueContext} from "../src/aiTechniqueContext";
import {sourceSignature} from "../src/ai/sourceIdentity";
import {QiZhengMoiraPanel} from "../src/renderers/qizheng/QiZhengMoiraPanel";
import {FenZhiJieQiBoard} from "../src/renderers/fenzhi/FenZhiJieQiBoard";
import {mansionAtLongitude,stellarTableOf} from "../src/renderers/qizheng/qizhengMoiraTables";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

/**
 * AI 快照：七政四余（Moira 甲板）与分至（二十四节气 + 四季盘）。
 * 快照只能来自面板真实计算结果；无结果不注册、字段缺失写「未取数」。
 */

vi.mock("../src/platform/tauriBridge",()=>({invokeUniversalBackendRpc:vi.fn(),isTauri:vi.fn()}));
vi.mock("../src/renderers/astro/AstroWheel",()=>({AstroWheel:()=> <div data-testid="real-astro-wheel">real-astro-wheel</div>}));
vi.mock("../src/SpaceChart",()=>({SpaceChart:()=> <div data-testid="real-3d-wheel">real-3d-wheel</div>}));

beforeEach(()=>{__resetAiSnapshots();__resetTechniqueSnapshots();localStorage.clear();vi.resetAllMocks();});

/* ---------------- 七政四余 ---------------- */
const richObjects = [
  { id: "Sun", label: "日", lon: 195.4, speed: 0.985 },
  { id: "Moon", label: "月", lon: 48.6, speed: 12.4 },
  { id: "Mars", label: "火", lon: 34.2, speed: 0.52 },
  { id: "Mercury", label: "水", lon: 212.8, speed: 1.12 },
  { id: "Jupiter", label: "木", lon: 92.5, speed: 0.08 },
  { id: "Venus", label: "金", lon: 172.1, speed: 1.15 },
  { id: "Saturn", label: "土", lon: 310.6, speed: 0.04 },
];
const richResult = {
  baziText: "庚辰 戊子 丙午 戊子",
  qizheng: {
    chart: {
      mingDuMansion: "胃土",
      mingDuDegree: 7,
      lifeMaster: "火星",
      objects: richObjects,
      shensha: { list: ["禄勋", "文昌"] },
    },
  },
};
const richParams = { date: "2000-01-01", time: "12:00:00", longitude: 116.4, latitude: 39.9 };

describe("七政四余 Moira 甲板 AI 快照",()=>{
  it("注册星曜黄经/落宫/宿度与生年化曜/神煞真实字段；格局写实算命中",()=>{
    const source={kind:"qizheng",name:"七政四余",params:{...richParams},result:richResult};
    const view=render(<QiZhengMoiraPanel rootValue={richResult} value={richResult} params={richParams} snapshotSourceSignature={sourceSignature(source)}/>);
    const snaps=collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    expect(snap.id).toBe("qizheng.chart");
    expect(snap.title).toContain("七政");
    expect(snap.text).toContain("2000-01-01 12:00:00");
    expect(snap.text).toContain("庚辰 戊子 丙午 戊子");
    // 原版黄道宫支：白羊为戌，天秤为辰；太阳黄经 195.40° 落辰宫。
    expect(snap.text).toContain("太阳（日）：黄经 195.40°；落宫 辰宫");
    const at=mansionAtLongitude(195.4,stellarTableOf(richResult.qizheng.chart));
    expect(at).toBeTruthy();
    expect(snap.text).toContain(at!.name);
    // 2000 年为庚辰，A诀庚→水；水星黄经 212.8° 位于天蝎，即卯宫。
    expect(snap.text).toContain("生年干化曜：庚干 → 水星（落 卯宫）");
    expect(snap.text).toContain("禄勋");
    expect(snap.text).toContain("文昌");
    // 本盘格局走 Moira 规则实算：快照必须写真实命中，不得列条文名单冒充命中
    expect(snap.text).toContain("格局（Moira 政余规则实算）");
    expect(snap.text).toMatch(/镇星居垣|阴阳得地|日东月西/);
    expect(snap.text).not.toMatch(/格局：未(取数|接线)/);
    expect(snap.text).not.toContain("日月同明");
    // 快照经 aiTechniqueContext 注入 AI 上下文（并列入技法清单）
    const ctx=extractChartTechniqueContext(source,["qizheng"]);
    expect(ctx.fullText).toContain("195.40");
    expect(ctx.techniquesUsed).toContain("七政四余果老星宗（盘面实算）");
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("空盘面（无真实黄经/神煞/四柱）时不注册",()=>{
    const view=render(<QiZhengMoiraPanel rootValue={{}} value={{}} params={{}}/>);
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });

  it("同时存在两个面板快照时只挂载各自选中的盘",()=>{
    const source = {kind:'astrology',name:'合成盘',params:{...richParams},result:{}};
    const signature = sourceSignature(source);
    registerAiSnapshot('qizheng.chart', () => ({ id: 'qizheng.chart', title: '果老', text: '果老专用盘面', sourceSignature: signature }));
    registerAiSnapshot('qizhengkin.chart', () => ({ id: 'qizhengkin.chart', title: '坚七政', text: '坚七政专用盘面', sourceSignature: signature }));
    const guolao = extractChartTechniqueContext(source, ['qizheng']);
    const kin = extractChartTechniqueContext(source, ['qizhengkin']);
    expect(guolao.fullText).toContain('果老专用盘面');
    expect(guolao.fullText).not.toContain('坚七政专用盘面');
    expect(kin.fullText).toContain('坚七政专用盘面');
    expect(kin.fullText).not.toContain('果老专用盘面');
  });
});

/* ---------------- 分至 ---------------- */
const SEASON_OBJECTS=[
  {id:"Sun",name:"Sun",lon:180.5},
  {id:"Moon",name:"Moon",lon:95.25},
  {id:"Jupiter",name:"Jupiter",lon:42.1},
];
const SEASON_HOUSES=[{id:"House1",lon:0},{id:"House4",lon:90},{id:"House7",lon:180}];

beforeEach(()=>{
  clearJieqiYearCache();
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(cmd,parameters)=>{
    const p=parameters as Record<string,any>;
    if(cmd==="jieqi/year"){
      return {ResultCode:0,Result:{jieqi24:referenceYear.rows}}as any;
    }
    if(cmd==="jieqi/season-real-swiss"){
      return {ResultCode:0,Result:{nativeSwiss:true,
        result:{chart:{objects:SEASON_OBJECTS,houses:SEASON_HOUSES},aspects:{normalAsp:{}}},
        params:{hsys:p.hsys===1?"Alcabitus":p.hsys,zodiacal:p.zodiacal}},completeOriginalJieqiAvailable:false}as any;
    }
    throw Error("unexpected live Rust op "+cmd);
  });
});

describe("分至面板 AI 快照",()=>{
  it("注册 24 节气真实时刻/太阳黄经，并在四季盘算成后补真实行星与分宫",async()=>{
    const view=render(<FenZhiJieQiBoard/>);
    // 本面板自身的挂载快照（fenzhi.jieqi）；持久化 jieqi 快照为另一条路径，按 id 精确取用。
    await waitFor(()=>expect(collectMountedAiSnapshots().filter((s)=>s.id==="fenzhi.jieqi").length).toBe(1));
    let snap=collectAiSnapshots().find((s)=>s.id==="fenzhi.jieqi")!;
    expect(snap.id).toBe("fenzhi.jieqi");
    expect(snap.title).toContain("分至");
    expect(snap.text).toContain("2026");
    expect(snap.text).toContain("春分");
    expect(snap.text).toContain("2026-03-20 22:45:57");
    expect(snap.text).toContain("（太阳黄经 0°）");
    expect(snap.text).toContain("四柱 丙午 辛卯 癸巳 癸亥；纳音 天河水 松柏木 长流水 大海水");
    expect(snap.text).toContain("冬至");
    // 未选四季页签前没有四季盘结果：不得凭空写盘
    expect(snap.text).toContain("四季盘：暂无数据");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year", referenceYear.input);

    fireEvent.click(screen.getByRole("tab",{name:"星盘"}));
    await waitFor(()=>expect(collectAiSnapshots().find((s)=>s.id==="fenzhi.jieqi")!.text).toContain("180.50"));
    snap=collectAiSnapshots().find((s)=>s.id==="fenzhi.jieqi")!;
    expect(snap.text).toContain("春分盘");
    expect(snap.text).toContain("Alcabitus");
    expect(snap.text).toContain("Sun");
    expect(snap.text).toContain("House1");
    view.unmount();
    // 卸载只注销挂载注册表；持久化 jieqi 快照（ saveModuleAISnapshot 语义）按设计留存。
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("网页环境经白名单代理取得 24 节气真实结果后注册快照；四季盘仍不预生成",async()=>{
    vi.mocked(isTauri).mockReturnValue(false);
    const view=render(<FenZhiJieQiBoard/>);
    await waitFor(()=>expect(collectMountedAiSnapshots().some((s)=>s.id==="fenzhi.jieqi")).toBe(true));
    const snap=collectMountedAiSnapshots().find((s)=>s.id==="fenzhi.jieqi")!;
    expect(snap.text).toContain("春分");
    expect(snap.text).toContain("2026-03-20 22:45:57");
    expect(snap.text).toContain("四季盘：暂无数据");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("jieqi/year", referenceYear.input);
    expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.some(([c])=>c==="jieqi/season-real-swiss")).toBe(false);
    view.unmount();
  });
});
