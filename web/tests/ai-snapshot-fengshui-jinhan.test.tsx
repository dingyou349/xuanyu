import React from "react";
import { chooseSelectValue } from "./helpers/select";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {collectAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
import {FengshuiThreeSchoolsPanel} from "../src/renderers/FengshuiThreeSchoolsPanel";
import {FengshuiRemainderSchoolsPanel} from "../src/renderers/FengshuiRemainderSchoolsPanel";
import {QiMenJinhanNativeBoard} from "../src/renderers/qimen/QiMenJinhanNativeBoard";
import * as qiankun from "../src/platform/fengshui/qiankun.js";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import sourceBirth from "../../rust/horosa-qimen/test-data/qimen-jinhan-birth-original-source-oracle.json";

/**
 * AI 快照：风水三派（Rust 原版整技法）、风水其余流派（原版源码副本）、
 * 奇门金函日家（六十甲子原版实算）。无真实结果不注册。
 */

vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
const bridge=vi.mocked(invokeUniversalBackendRpc);
const panels=[{gong:1,gua:"坎",name:"天医",star:6,desc:"原版八宅断语",verdict:"原版大玄空断语"}];

beforeEach(()=>{
  __resetAiSnapshots();localStorage.clear();vi.resetAllMocks();
  vi.mocked(isTauri).mockReturnValue(true);
  bridge.mockImplementation(async(method,payload)=>{
    expect(method).toBe("fengshui/three-original-native");
    const req=payload as any;
    if(req.tech==="bazhai"&&req.method==="bazhai")
      return {ResultCode:0,Result:{available:true,palaces:panels,zhaiGroup:"东四宅",mingGroup:"东四命",
        match:{text:"宅命同组"},doorMainStove:{door:"宜开吉方",main:"主卧吉方",stove:"灶吉方"},
        sanYao:{verdict:{text:"三吉宅"}},sanyuan:{verdict:{text:"三元不败"}}},
        completeFengshuiModuleAvailable:false}as any;
    if(req.tech==="daxuankong"&&req.method==="daxuankong")
      return {ResultCode:0,Result:{available:true,zuoShan:req.args[0].zuoShan,yuanLabel:"下元",center:6,
        goodN:2,badN:1,ju:{text:"合2·反1"},palaces:panels},completeFengshuiModuleAvailable:false}as any;
    if(req.tech==="shuifa"&&req.method==="shuifa13ForJu")
      return {ResultCode:0,Result:{head:"原版三合十三水法",rows:[{no:1,name:"正旺向",shuangshan:"辛戌",text:"原文正旺向"}],
        deriveNote:"三局推演",xiangFaNote:"正旺法"},completeFengshuiModuleAvailable:false}as any;
    if(req.tech==="shuifa"&&req.method==="shuifa13Hit")
      return {ResultCode:0,Result:{no:1,name:"正旺向",text:"原文正旺向"},completeFengshuiModuleAvailable:false}as any;
    throw Error("not a true original source school method");
  });
});

describe("风水三派面板 AI 快照",()=>{
  it("八宅与大玄空的真实后端盘（九宫/宅命/局）按流派进入快照；未实算不注册",async()=>{
    const view=render(<FengshuiThreeSchoolsPanel/>);
    expect(collectAiSnapshots()).toEqual([]); // 未实算：没有真实结果不得注册
    chooseSelectValue("三技法八宅法脉", "sanyuan");
    fireEvent.click(screen.getByRole("button",{name:"开始计算"}));
    await waitFor(()=>expect(collectAiSnapshots().length).toBe(1));
    let snap=collectAiSnapshots()[0];
    expect(snap.id).toBe("fengshui.three-schools");
    expect(snap.title).toContain("风水");
    expect(snap.text).toContain("八宅");
    expect(snap.text).toContain("三元阳宅");
    expect(snap.text).toContain("东四宅");
    expect(snap.text).toContain("东四命");
    expect(snap.text).toContain("宅命同组");
    expect(snap.text).toContain("三吉宅");
    expect(snap.text).toContain("宜开吉方");
    expect(snap.text).toContain("1宫·坎");
    expect(snap.text).toContain("天医");
    expect(snap.text).toContain("原版八宅断语");

    fireEvent.click(screen.getByRole("tab",{name:"大玄空挨星"}));
    fireEvent.click(screen.getByRole("button",{name:"开始计算"}));
    await waitFor(()=>expect(collectAiSnapshots()[0]?.text).toContain("◆ 大玄空挨星："));
    snap=collectAiSnapshots()[0];
    expect(snap.text).toContain("下元");
    expect(snap.text).toContain("合2·反1");
    expect(snap.text).toContain("原版大玄空断语");
    // 快照只包含当前流派，避免将上一次八宅结果混入大玄空。
    expect(snap.text).not.toContain("东四命");
    // 未实算的三合流派不得混入结果
    expect(snap.text).not.toContain("三合十三水法：");
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });
});

describe("风水其余流派面板 AI 快照",()=>{
  it("乾坤国宝原版源码实算结果（九水位断/合局）进入快照",async()=>{
    const view=render(<FengshuiRemainderSchoolsPanel/>);
    const expected:any=qiankun.qiankun({zuoGua:"乾",waters:{}});
    expect(expected.available).toBe(true);
    await waitFor(()=>expect(collectAiSnapshots().length).toBe(1));
    const snap=collectAiSnapshots()[0];
    expect(snap.id).toBe("fengshui.remainder-schools");
    expect(snap.title).toContain("风水");
    expect(snap.text).toContain("乾坤国宝");
    expect(snap.text).toContain('"zuoGua":"乾"');       // 真实输入参数
    expect(snap.text).toContain(expected.positions[0].name);
    expect(snap.text).toContain(expected.positions[0].result);
    expect(snap.text).toContain(`heJu：${expected.heJu}`);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled(); // 余派为原版源码本地计算，不经 Rust
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("原版函数返回 available=false 时撤销注册（不生成示意结果）",async()=>{
    const view=render(<FengshuiRemainderSchoolsPanel/>);
    chooseSelectValue("风水其余流派", "xuankong");
    await waitFor(()=>expect(collectAiSnapshots().length).toBe(1)); // 运 9 真实盘
    fireEvent.change(screen.getByLabelText("风水参数 元运"),{target:{value:"0"}});
    expect(await screen.findByText("该参数组合暂无法计算，请检查输入。")).toBeVisible();
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });
});

/* ---------------- 奇门金函日家 ---------------- */
const jinhanCase:any=sourceBirth.cases.find((x:any)=>
  x.nativeInput.date==="2026-05-18"&&x.nativeInput.options.jinhanMenPai==="book")!;
const jinhanParams={date:"2026-05-18",time:"00:30:00",zone:"+08:00",
  options:{paiPanType:6,jinhanMenPai:"book",timeAlg:1}};

describe("奇门金函日家面板 AI 快照",()=>{
  it("六十甲子/阴阳盘/门派/九宫与喜神大吉吉时进入快照",()=>{
    const pan={...jinhanCase.expected,algorithmProvenance:"独立源验收金函"};
    const chart={params:jinhanParams,result:{nativeOriginalSource:true,pan}}as any;
    const view=render(<QiMenJinhanNativeBoard chart={chart}/>);
    const snaps=collectAiSnapshots();
    expect(snaps).toHaveLength(1);
    const snap=snaps[0];
    expect(snap.id).toBe("qimen.jinhan");
    expect(snap.title).toContain("金函");
    expect(snap.text).toContain(jinhanParams.date+" "+jinhanParams.time);
    expect(snap.text).toContain(pan.jinhan.dayGz);                 // 六十甲子
    expect(snap.text).toContain(`${pan.jinhan.pantype}盘`);        // 阴阳盘
    expect(snap.text).toContain(pan.options.jinhanMenPaiLabel);    // 门派
    expect(snap.text).toContain(pan.jinhan.xiShen);
    expect(snap.text).toContain(pan.jinhan.daJiFang);
    expect(snap.text).toContain(pan.jinhan.jiShi);
    expect(snap.text).toContain(pan.jinhan.shiText);
    const cell1=pan.cells.find((c:any)=>c.palaceNum===1);
    const center=pan.cells.find((c:any)=>c.palaceNum===5);
    expect(snap.text).toContain(cell1.palaceName);
    expect(snap.text).toContain(cell1.tianXing);
    expect(snap.text).toContain(cell1.door);
    expect(snap.text).toContain(center.tianXing);
    view.unmount();
    expect(collectAiSnapshots()).toEqual([]);
  });

  it("源盘缺九宫被拒时同样不注册",()=>{
    const view=render(<QiMenJinhanNativeBoard
      chart={{params:jinhanParams,result:{nativeOriginalSource:false,pan:{isJinhan:true,cells:[]}}}as any}/>);
    expect(screen.getByRole("alert").textContent).toContain("拒绝使用模拟九宫");
    expect(collectAiSnapshots()).toEqual([]);
    view.unmount();
  });
});
