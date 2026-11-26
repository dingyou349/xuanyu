import { chooseSelectValue } from "./helpers/select";
import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {collectAiSnapshots,collectMountedAiSnapshots,__resetAiSnapshots} from "../src/ai/snapshotRegistry";
import {__resetTechniqueSnapshots} from "../src/ai/techniqueSnapshots";
import {techniqueContentStore} from "../src/ai/techniqueContentSettings";
import {saveCalendarTabSnapshot} from "../src/ai/original/misc/save";
import {CalendarAlmanacBoard} from "../src/renderers/calendar/CalendarAlmanacBoard";
import {buildHuangliDay} from "../src/platform/calendar/huangliDay.js";
import {qimenDieShuDay} from "../src/platform/calendar/tongshu/qimenDieShu.js";

/**
 * AI 快照：黄历当日宜忌与塔罗原生抽牌。
 * 塔罗必须在 Rust 原生结果返回后才注册；网页预览环境不得注册任何快照。
 */
const native=vi.hoisted(()=>({active:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:()=>native.active,
  invokeUniversalBackendRpc:native.invoke,
}));

import {TarotSpreadBoard} from "../src/renderers/TarotSpread";
import {STARQUE_SPREADS} from "../src/renderers/tarot/starqueNativeContract";
import {STARQUE_ARCHIVE_KEY} from "../src/renderers/tarot/starqueNativeArchive";
import {STARQUE_PREFS_KEY} from "../src/renderers/tarot/starqueUiPrefs";

beforeEach(()=>{
  __resetAiSnapshots();
  __resetTechniqueSnapshots();
  techniqueContentStore.reset();
  native.active=true;
  native.invoke.mockReset().mockImplementation((endpoint:string,request:any)=>{
    const count=STARQUE_SPREADS[request.spreadType]?.count||3;
    const reading={deckId:request.deckId,spreadType:request.spreadType,seed:request.seed,
      draws:Array.from({length:count},(_,i)=>({
        cardId:i,isReversed:i===1,position:{i:i+1,label:"牌位"+(i+1)},
        card:{id:i,sid:"card"+i,name_cn:"Rust牌"+i,name_en:"Native Card "+i,arcana:"major",
          number:i,keywords:["原生","测试"]},
      })),summary:{majors:count,courts:0,reversed:1}};
    return Promise.resolve({ResultCode:0,Result:{reading,
      reportPreview:"[牌阵综览]\n真实 Rust 原版报告",completeCoreReportAvailable:true}});
  });
  localStorage.removeItem(STARQUE_ARCHIVE_KEY);
  localStorage.removeItem(STARQUE_PREFS_KEY);
});
afterEach(()=>{cleanup();techniqueContentStore.reset();});

describe("黄历面板 AI 快照（当日真实宜忌）",()=>{
  it("注册公历/农历/干支/建除/宜忌/时辰吉凶等真实原版字段",async()=>{
    render(<CalendarAlmanacBoard chart={{kind:"calendar",params:{date:"2026-06-21"}}}/>);
    const snaps=collectAiSnapshots();
    // 组件挂载注册表：黄历一块；持久化仓库：huangli/calendar-huangli（同文，AI 上下文按正文去重）。
    expect(collectMountedAiSnapshots()).toHaveLength(1);
    const snap=snaps.find((s)=>s.id==="calendar.huangli")!;
    const expected:any=buildHuangliDay(2026,6,21,12);
    expect(snap.id).toBe("calendar.huangli");
    expect(snap.title).toContain("黄历");
    expect(snap.text).toContain(expected.solar.ymd);
    expect(snap.text).toContain(expected.lunar.text);
    expect(snap.text).toContain(expected.lunar.yearGZ);
    expect(snap.text).toContain(expected.lunar.dayGZ);
    expect(snap.text).toContain(expected.jianchu.name);
    expect(snap.text).toContain(expected.huanghei.shen);
    expect(snap.text).toContain(expected.xiu.name);
    expect(snap.text).toContain(expected.yi[0]);
    expect(snap.text).toContain(expected.ji[0]);
    expect(snap.text).toContain(expected.times[0].ganzhi);
    expect(snap.text).toContain(expected.times[0].tianshen);
    expect(snap.text).toContain(expected.chong.desc);
    await waitFor(()=>expect(collectMountedAiSnapshots()).toHaveLength(1));
  });

  it("切换通书视图后快照随真实通书结果重注册",()=>{
    render(<CalendarAlmanacBoard chart={{kind:"calendar",params:{date:"2026-06-21"}}}/>);
    fireEvent.click(screen.getByRole("tab", { name: "通书择日" }));
    chooseSelectValue("通书择日法", "qimen");
    const expected:any=qimenDieShuDay({y:2026,m:6,d:21});
    const snap=collectAiSnapshots()[0];
    expect(snap.text).toContain("奇门叠数（裴晋公·唐）");
    expect(snap.text).toContain(JSON.stringify(expected.dayGZ));
    expect(snap.text).toContain(expected.rows[0].shi);
  });

  it("按黄历工作台的设置投影保存的子技法别名", () => {
    saveCalendarTabSnapshot("huangli", "[当日日课]\n合成黄历\n\n[年度吉日榜]\n合成年榜");
    saveCalendarTabSnapshot("tongshu", "[通书择日]\n合成通书\n\n[本月逐日表]\n合成月表");
    const snapshots = () => collectAiSnapshots().map(item => item.text).join("\n");
    expect(snapshots()).toContain("合成黄历");
    expect(snapshots()).toContain("合成通书");
    expect(snapshots()).not.toMatch(/合成年榜|合成月表/);
    techniqueContentStore.save({ "calendar:年度吉日榜": true, "calendar:本月逐日表": true });
    expect(snapshots()).toContain("合成年榜");
    expect(snapshots()).toContain("合成月表");
  });

  it.each([
    [false, "calendar.huangli", "calendar"],
    [true, "zeri.huangli", "huangli"],
  ])("年榜页面只在选中对应段落时提供完整 AI 年榜，择日工作台 %s", (zeriMode, snapshotId, module) => {
    render(<CalendarAlmanacBoard chart={{kind:"calendar",params:{date:"2026-06-21"}}} zeriMode={zeriMode}/>);
    fireEvent.click(screen.getByRole("button", { name: "年度吉日榜" }));
    const snapshot = () => collectMountedAiSnapshots().find(item => item.id === snapshotId)?.text;
    expect(snapshot()).toContain("公历：2026-06-21");
    expect(snapshot()).not.toContain("年度吉日榜");
    techniqueContentStore.save({ [module + ":年度吉日榜"]: true });
    expect(snapshot()).toContain("[年度吉日榜]");
  });
});

describe("塔罗面板 AI 快照（Rust 原生抽牌结果）",()=>{
  it("原生结果返回前不注册；返回后注册真实牌位/正逆位，卸载即注销",async()=>{
    const view=render(<TarotSpreadBoard/>);
    // 原生结果返回前不得注册任何快照（不得用示例牌面）
    const before=collectAiSnapshots();
    expect(before.filter(s=>s.id==="tarot.reading")).toEqual([]);
    await waitFor(()=>{
      const snaps=collectAiSnapshots();
      expect(snaps).toHaveLength(1);
    });
    const snap=collectAiSnapshots()[0];
    expect(snap.id).toBe("tarot.reading");
    expect(snap.title).toContain("塔罗");
    expect(snap.text).toContain("牌位1");
    expect(snap.text).toContain("Rust牌0");
    expect(snap.text).toContain("Rust牌1");
    expect(snap.text).toContain("逆位");
    expect(snap.text).toContain("正位");
    expect(snap.text).toContain(STARQUE_SPREADS["three"]!.label);
    view.unmount();
    // 卸载只注销挂载注册表；持久化模块快照（原版 saveModuleAISnapshot 语义）按设计留存。
    expect(collectMountedAiSnapshots()).toEqual([]);
  });

  it("网页环境会真实请求本地服务；后端失败时不注册任何塔罗快照",async()=>{
    native.active=false;
    native.invoke.mockRejectedValueOnce(new Error("本地预测服务不可达（tarot/complete-core-reading）"));
    render(<TarotSpreadBoard/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
    // 失败请求绝不退回示例牌，也不注册任何牌面快照。
    expect(collectMountedAiSnapshots()).toEqual([]);
    await waitFor(()=>expect(screen.getByRole("alert").textContent)
      .toContain("本地预测服务不可达"));
  });
});
