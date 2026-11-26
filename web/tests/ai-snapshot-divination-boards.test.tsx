import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import * as api from "../src/api";
import {render,waitFor} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {gunzipSync} from "node:zlib";
import {resolve} from "node:path";
import {collectAiSnapshots,collectMountedAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
// [task-17] collectAiSnapshots() 会并入 techniqueSnapshots 的**持久化模块快照**（原版 moduleAiSnapshot 语义：
// 出盘即存、跨页可挂载），故测试隔离必须同时清空它，否则同一文件内前一个用例落库的 qimen/liureng/taiyi/sixyao
// 会漏到后一个用例的断言里（这不是被测行为变化，是新增全局状态的测试隔离要求）。
import {__resetTechniqueSnapshots,listTechniqueSnapshots} from "../src/ai/techniqueSnapshots";
import {extractChartTechniqueContext} from "../src/aiTechniqueContext";
import {QiMenNinePalaceBoard} from "../src/renderers/QiMenNinePalaceBoard";
import {LiuYaoNativeBoard} from "../src/renderers/liuyao/LiuYaoNativeBoard";
import {LiuRenNativeBoard} from "../src/renderers/liureng/LiuRenNativeBoard";
import {TaiYiNativeBoard} from "../src/renderers/taiyi/TaiYiNativeBoard";
import {computeLiuyaoCase} from "../src/platform/liuyao/compute";
import {applyPreset} from "../src/platform/liuyao/liuyaoSchools.js";
import {computeLiurenCase} from "../src/platform/liureng/compute";
import {computeTaiyiPan} from "../src/platform/taiyi/compute";

/**
 * AI 快照：奇门/六爻/六壬/太乙四块术数面板。
 * 快照只能来自面板真实计算结果；无结果不注册、字段缺失写「未取数」。
 */

beforeEach(()=>{__resetAiSnapshots();__resetTechniqueSnapshots();});
afterEach(()=>vi.restoreAllMocks());

/* ---------------- 奇门九宫 ---------------- */
// 与 qimen-matrix.test.tsx 同源的最小真实盘面（原生 selected 结构）
const QIMEN_SELECTED={
  "排局":"阳遁一局","節氣":"冬至上元","旬首":"甲子戊",
  "值符值使":{"值符星宮":["天蓬","坎"],"值使門宮":["休门","坎"]},
  "旬空":{"时空":"戌亥"},"馬星":{"时马":"寅"},
  "神":{"坎":"值符","坤":"腾蛇","震":"太阴","巽":"六合","中":"白虎","乾":"玄武","兌":"九地","艮":"九天","離":"天蓬"},
  "星":{"坎":"天蓬","坤":"天芮","震":"天冲","巽":"天辅","中":"天禽","乾":"天心","兌":"天柱","艮":"天任","離":"天英"},
  "門":{"坎":"休门","坤":"死门","震":"伤门","巽":"杜门","中":"中门","乾":"开门","兌":"惊门","艮":"生门","離":"景门"},
  "天盤":{"坎":"戊","坤":"己","震":"庚","巽":"辛","中":"壬","乾":"癸","兌":"丁","艮":"丙","離":"乙"},
  "地盤":{"坎":"戊","坤":"丙","震":"乙","巽":"辛","中":"庚","乾":"癸","兌":"壬","艮":"丁","離":"己"},
};
const qimenChart={kind:"qimen",
  params:{date:"2026-10-17",time:"12:00:00",zone:"+08:00",options:{qijuMethod:"maoshan"}},
  result:{qijuMethod:"zhirun",selected:QIMEN_SELECTED}};

describe("奇门面板 AI 快照",()=>{
  it("注册局法/值符值使/旬空马星与九宫四盘真实字段",()=>{
    const view=render(<QiMenNinePalaceBoard chart={qimenChart}/>);
    const snaps=collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    expect(snap.id).toBe("qimen.pan");
    expect(snap.title).toContain("奇门");
    expect(snap.text).toContain("阳遁一局");
    expect(snap.text).toContain("冬至上元");
    expect(snap.text).toContain("甲子戊");
    expect(snap.text).toContain("天蓬");
    expect(snap.text).toContain("休门");
    expect(snap.text).toContain("戌亥");
    expect(snap.text).toContain("寅");
    expect(snap.text).toContain("坎宫");
    expect(snap.text).toContain("· 坎宫：神 值符；星 天蓬；门 休门；天盘 戊；地盘 戊");
    expect(snap.text).toContain("· 离宫：神 天蓬；星 天英；门 景门；天盘 乙；地盘 己");
    expect(snap.text).toContain("2026-10-17");
    view.unmount();
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("原生 pan.cells 九宫（无 selected 五盘映射）同样注册真实盘面",()=>{
    const raw=readFileSync(resolve(process.cwd(),"../rust/horosa-qimen/test-data/qimen-all-families-original-module-oracle.json.gz"));
    const c=JSON.parse(gunzipSync(raw).toString("utf8")).cases.find((x:any)=>x.inputs.options.paiPanType===3);
    const chart:any={kind:"qimen",params:{date:c.inputs.date,time:c.inputs.time,zone:"+08:00",options:c.inputs.options},
      result:{nativeOriginalSource:true,pan:c.expected,qijuMethod:c.inputs.options.qijuMethod,
        ninePalaces:c.expected.cells,ju:c.expected.juText,selected:{干支:"源四柱"}}};
    const view=render(<QiMenNinePalaceBoard chart={chart}/>);
    const snap=collectAiSnapshots()[0];
    expect(snap).toBeTruthy();
    expect(snap.id).toBe("qimen.pan");
    for(const cell of c.expected.cells){
      expect(snap.text).toContain(cell.palaceName);
    }
    // selected.干支 为盘面携带的真实四柱（源盘未逐柱提供 ganzhi 时以 selected 为准）
    expect(snap.text).toContain("源四柱");
    view.unmount();
  });

  it("result 为空对象时不注册（绝不注册示例盘）",()=>{
    const view=render(<QiMenNinePalaceBoard chart={{kind:"qimen",params:{},result:{}} as any}/>);
    expect(collectMountedAiSnapshots()).toEqual([]);
    view.unmount();
  });
});

/* ---------------- 六爻 ---------------- */
const LIUYAO_PARAMS={date:"2026-10-17",time:"12:00:00"};
function expectedLiuyao(){
  return computeLiuyaoCase({...LIUYAO_PARAMS,castMode:"time",numberValue:"",coinFaces:"",
    yarrowRolls:"",lines:"",moving:"",upTrigram:0,downTrigram:7,movingLine:0,
    liuyaoSettings:applyPreset("default",null)});
}
describe("六爻面板 AI 快照",()=>{
  it("注册本卦/世应/装卦六爻/动变/用神等真实引擎结果",()=>{
    const view=render(<LiuYaoNativeBoard chart={{kind:"guazhan",params:{...LIUYAO_PARAMS}}}/>);
    const snaps=collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    const expected:any=expectedLiuyao();
    expect(expected.ok).toBe(true);
    const a=expected.analysis;
    expect(snap.id).toBe("liuyao.hexagram");
    expect(snap.title).toContain("六爻");
    expect(snap.text).toContain(a.gua.name);
    expect(snap.text).toContain(`${a.palaceType.palace}宫·${a.palaceType.type}`);
    expect(snap.text).toContain(`世${a.palaceType.shi}`);
    expect(snap.text).toContain(`应${a.palaceType.ying}`);
    expect(snap.text).toContain(a.kongPair);
    expect(snap.text).toContain(`· 1爻`);
    const yao1=(a.yaos as any[]).find(y=>y.pos===1);
    expect(snap.text).toContain(yao1.liuqin);
    const gan=(a.gans||[])[0];
    expect(snap.text).toContain(`${gan}${yao1.zhi}`);
    expect(snap.text).toContain(a.yongShen.label);
    expect(snap.text).toContain("2026-10-17 12:00:00");
    // 快照经 aiTechniqueContext 注入 AI 上下文（含技法清单）
    const ctx=extractChartTechniqueContext(
      {kind:"guazhan",name:"六爻",params:{...LIUYAO_PARAMS},result:{}},["sixyao"]);
    expect(ctx.fullText).toContain(a.gua.name);
    expect(ctx.techniquesUsed).toContain("六爻纳甲装卦（原版引擎实算）");
    view.unmount();
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("缺少起课时间（引擎拒绝）时不注册",()=>{
    const view=render(<LiuYaoNativeBoard chart={{kind:"guazhan",params:{}}}/>);
    expect(collectMountedAiSnapshots()).toEqual([]);
    view.unmount();
  });
});

/* ---------------- 大六壬 ---------------- */
describe("大六壬面板 AI 快照",()=>{
  it("注册四柱/月将/贵人/三传/四课等真实引擎结果",()=>{
    const view=render(<LiuRenNativeBoard chart={{kind:"liureng-gods",params:{...LIUYAO_PARAMS}}}/>);
    const snaps=collectMountedAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    const expected:any=computeLiurenCase({...LIUYAO_PARAMS,guirengType:2,diurnal:"auto",
      yuejiangMethod:"zhongqi",yuejiang:"子",yinyangSystem:"default"});
    expect(expected.ok).toBe(true);
    expect(snap.id).toBe("liureng.course");
    expect(snap.title).toContain("六壬");
    expect(snap.text).toContain(expected.meta.dayGanZi);
    expect(snap.text).toContain(expected.meta.monthGanZi);
    expect(snap.text).toContain(expected.layout.guizi);
    expect(snap.text).toContain(expected.sanChuan.name);
    expect(snap.text).toContain(expected.sanChuan.cuang.join(" / "));
    expect(snap.text).toContain("2026-10-17 12:00:00");
    view.unmount();
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("缺少起课时间（引擎拒绝）时不注册",()=>{
    const view=render(<LiuRenNativeBoard chart={{kind:"liureng-gods",params:{}}}/>);
    expect(collectMountedAiSnapshots()).toEqual([]);
    view.unmount();
  });
});

/* ---------------- 太乙 ---------------- */
describe("太乙面板 AI 快照",()=>{
  it("注册局式/太乙宫/主客定算/十六宫与断法等真实引擎结果",async()=>{
    const chart={kind:"taiyi",name:"太乙",params:{date:"2026-10-17",time:"12:00:00",style:3,tn:0}};
    const expected:any=computeTaiyiPan({date:"2026-10-17",time:"12:00:00",style:3,tn:0});
    expect(expected.ok).toBe(true);
    const request=vi.spyOn(api,"publicApi").mockResolvedValue({result:expected.pan});
    const view=render(<TaiYiNativeBoard chart={chart}/>);
    expect(collectMountedAiSnapshots()).toEqual([]);
    await waitFor(()=>expect(collectMountedAiSnapshots()).toHaveLength(1));
    expect(request).toHaveBeenCalledWith("/charts/calculate","POST",expect.objectContaining({kind:"taiyi"}));
    const snaps=collectMountedAiSnapshots();
    const snap=snaps[0];
    const pan=expected.pan;
    expect(snap.id).toBe("taiyi.pan");
    expect(snap.title).toContain("太乙");
    expect(snap.text).toContain(`${pan.taiyiNum} · ${pan.taiyiPalace}`);
    expect(snap.text).toContain(pan.kook.yinYang);
    expect(snap.text).toContain(String(pan.homeCal));
    expect(snap.text).toContain(pan.palace16[0].palace);
    expect(snap.text).toContain("2026-10-17");
    view.unmount();
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("缺少公历日期（引擎拒绝）时不注册",()=>{
    const view=render(<TaiYiNativeBoard chart={{kind:"taiyi",params:{}}}/>);
    expect(collectMountedAiSnapshots()).toEqual([]);
    view.unmount();
  });
});
