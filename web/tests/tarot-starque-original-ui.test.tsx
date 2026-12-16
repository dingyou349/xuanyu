import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
const bridge=vi.hoisted(()=>({
  isTauri:vi.fn(()=>true),invoke:vi.fn(),
}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:bridge.isTauri,invokeUniversalBackendRpc:bridge.invoke,
}));
import { TarotSpreadBoard } from "../src/renderers/tarot/TarotSpread";
import { sourceBirthSeed } from "../src/renderers/tarot/starqueNativeContract";
import {sourceCardArtUrl, sourceDeckHasRealArt} from "../src/renderers/tarot/starqueCardArt";
import {loadStarqueUiPrefs, STARQUE_PREFS_KEY} from "../src/renderers/tarot/starqueUiPrefs";
import { STARQUE_ARCHIVE_KEY } from "../src/renderers/tarot/starqueNativeArchive";
import {
  STARQUE_DECKS, STARQUE_SOURCE, STARQUE_SPREADS, STARQUE_DECK_GROUPS,
  sourceDeck, availableSpreads, nativeEndpoint, originalDefaults,
  readNativeStarque, validateNativeStarqueResult,
} from "../src/renderers/tarot/starqueNativeContract";

const draws=(n:number)=>Array.from({length:n},(_,i)=>({
  position:{i:i+1,label:"位置"+(i+1),meaning:"原始测试定位"},
  cardId:i,card:{id:i,sid:"card"+i,name_cn:"原生测试牌"+i,name_en:"Mock "+i},
  isReversed:false,
}));
const mockResponse=(deckId:string,spreadType:string,seed:string,n:number)=>{
  const reading={deckId,spreadType,seed,draws:draws(n)};
  if(["rws","tdm","thoth","golden_dawn"].includes(deckId)) return {
    ResultCode:0,Result:{reading,reportPreview:"[牌阵综览]\n测试原生报告",
      completeCoreReportAvailable:true},
  };
  if(deckId==="etteilla") return {ResultCode:0,Result:{
    reading,reportPreview:"[牌阵综览]\n测试原生报告",
    completeEtteillaReportAvailable:true},
  };
  if(["lenormand","kipper"].includes(deckId)) return {ResultCode:0,Result:{
    reading,reportPreview:"[牌阵综览]\n测试原生报告",
    completeOracle36ReportAvailable:true},
  };
  if(["sibilla","cartomancy"].includes(deckId)) return {ResultCode:0,Result:{
    reading,reportPreview:"[牌阵综览]\n测试原生报告",
    completeOracle52ReportAvailable:true},
  };
  if(["visconti","minchiate","wirth","egyptian"].includes(deckId)) return {ResultCode:0,Result:{
    reading,reportPreview:"[牌阵综览]\n历史牌组原生报告",
    completeHistoricalReportAvailable:true},
  };
  return {ResultCode:0,Result:reading};
};
beforeEach(()=>{bridge.isTauri.mockReturnValue(true);bridge.invoke.mockReset();localStorage.removeItem(STARQUE_PREFS_KEY);localStorage.removeItem(STARQUE_ARCHIVE_KEY);});
afterEach(()=>{cleanup();vi.restoreAllMocks()});

describe("Source-derived 星阙 entire Tarot UI registry",()=>{
  it("keeps all 14 original deck groups and 71 original spread layout definitions",()=>{
    expect(STARQUE_DECKS).toHaveLength(14);
    expect(Object.keys(STARQUE_SPREADS)).toHaveLength(71);
    expect(STARQUE_DECK_GROUPS.map(g=>g.group)).toEqual([
      "七十八张体系","大牌系","重排体系","神谕牌","扑克","历史扩展",
    ]);
    expect(STARQUE_DECKS.map(d=>d.count)).toEqual([
      78,78,78,78,78,22,22,78,36,36,52,52,97,78,
    ]);
    expect(STARQUE_SOURCE.source).toContain("星阙");
  });
  it("shows exactly source-allowed spreads for each deck (no invalid menu)",()=>{
    for(const deck of STARQUE_DECKS) {
      const shown=availableSpreads(deck).flatMap(g=>g.items.map(i=>i.id));
      expect(new Set(shown)).toEqual(new Set(deck.caps.spreads.filter(id=>STARQUE_SPREADS[id])));
      expect(deck.caps.spreads.length).toBeGreaterThan(0);
    }
    expect(sourceDeck("etteilla").caps.spreads).toContain("first_reversal");
    expect(sourceDeck("lenormand").caps.spreads).toContain("grand_tableau");
    expect(sourceDeck("minchiate").count).toBe(97);
    expect(()=>sourceDeck("unknown")).toThrow();
  });
  it("retains original birth-seed concatenation order and deck-absorbed defaults",()=>{
    expect(sourceBirthSeed({name:"甲",date:"2026-10-11",time:"08:00:00",lat:"30",lon:"120"}))
      .toBe("甲|2026-10-11|08:00:00|30|120");
    expect(sourceBirthSeed({})).toBe("xuanyu-tarot-default");
    expect(originalDefaults(sourceDeck("tdm")).meaningSystem).toBe(sourceDeck("tdm").meaningDefault);
  });
  it("accepts original optional 79th blank card only when that deck supports blank mode",()=>{
    const req={deckId:"rws",spreadType:"single",seed:"blank-source",
      settings:{...originalDefaults(sourceDeck("rws")),includeBlank:true},
      reportOptions:{clarifier:false}};
    const result=mockResponse("rws","single","blank-source",1);
    const r=(result.Result as any).reading;
    r.draws[0].cardId=78;
    r.draws[0].card.id=78;
    expect(validateNativeStarqueResult(result,req).reportPreview).toContain("测试原生报告");
    expect(()=>validateNativeStarqueResult(result,{
      ...req,settings:{...req.settings,includeBlank:false},
    })).toThrow("牌面或牌位数据异常，请重新抽牌");
  });  it("uses bundled historical artwork by card identity and never invents missing art",()=>{
    expect(sourceCardArtUrl("rws",{arcana:"major",number:0})).toBe("tarot-art/rws/ar00.webp");
    expect(sourceCardArtUrl("rws",{arcana:"minor",suit:"wands",court:"queen"}))
      .toBe("tarot-art/rws/waqu.webp");
    expect(sourceCardArtUrl("tdm",{arcana:"major",sid:"the_magician"}))
      .toBe("tarot-art/marseille-noblet/the_magician.webp");
    expect(sourceCardArtUrl("tdm",{arcana:"minor",sid:"wands_01"}))
      .toBe("tarot-art/marseille-noblet/wands_01.webp");
    expect(sourceCardArtUrl("tdm",{arcana:"major",sid:"magician"})).toBeNull();
    expect(sourceCardArtUrl("thoth",{arcana:"major",sid:"fool"})).toBeNull();
    expect(sourceDeckHasRealArt("egyptian")).toBe(true);
    expect(sourceDeckHasRealArt("etteilla")).toBe(true);
    expect(sourceDeckHasRealArt("sibilla")).toBe(true);
    expect(sourceDeckHasRealArt("golden_dawn")).toBe(true);
    expect(sourceDeckHasRealArt("bota")).toBe(true);
    expect(sourceDeckHasRealArt("thoth")).toBe(false);
    expect(sourceDeckHasRealArt("kipper")).toBe(false);
  });  it("routes each historical and complete-report family to actual distinct Rust RPCs",()=>{
    expect(nativeEndpoint("rws")).toBe("tarot/complete-core-reading");
    expect(nativeEndpoint("bota")).toBe("tarot/bota-full-report");
    expect(nativeEndpoint("etteilla")).toBe("tarot/etteilla-full-report");
    expect(nativeEndpoint("lenormand")).toBe("tarot/oracle36-full-report");
    expect(nativeEndpoint("kipper")).toBe("tarot/oracle36-full-report");
    expect(nativeEndpoint("sibilla")).toBe("tarot/oracle52-full-report");
    expect(nativeEndpoint("cartomancy")).toBe("tarot/oracle52-full-report");
    for(const deckId of ["visconti","minchiate","wirth","egyptian"])
      expect(nativeEndpoint(deckId)).toBe("tarot/historical-full-report");
  });
  it("rejects mismatch, unsupported spread, bad caps, and fake full reports", async()=>{
    const deck=sourceDeck("lenormand");
    const request={deckId:"lenormand",spreadType:"lenormand_3",seed:"regression-seed",
      settings:originalDefaults(deck),reportOptions:{clarifier:false}};
    const valid=mockResponse("lenormand","lenormand_3",request.seed,3);
    bridge.invoke.mockResolvedValue(valid);
    const result=await readNativeStarque(request);
    expect(result.reportLevel).toBe("complete-native-report");
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/oracle36-full-report",
      expect.objectContaining({deckId:"lenormand",spreadType:"lenormand_3",seed:request.seed}));
    await expect(readNativeStarque({...request,spreadType:"celtic"})).rejects.toThrow("不支持");
    expect(()=>validateNativeStarqueResult({
      ...valid,Result:{...(valid.Result as any),reading:{...((valid.Result as any).reading),seed:"wrong"}},
    },request)).toThrow("抽牌结果与本次牌阵设置不一致，请重新抽牌");
    expect(()=>validateNativeStarqueResult({
      ...valid,Result:{...(valid.Result as any),completeOracle36ReportAvailable:false},
    },request)).toThrow("完整报告");
    const historical={deckId:"minchiate",spreadType:"three",seed:"seed",
      settings:originalDefaults(sourceDeck("minchiate")),reportOptions:{clarifier:false}};
    const historicalResponse=mockResponse("minchiate","three","seed",3);
    const complete=validateNativeStarqueResult(historicalResponse,historical);
    expect(complete.reportLevel).toBe("complete-native-report");
    expect(complete.reportPreview).toContain("历史牌组原生报告");
    expect(()=>validateNativeStarqueResult({
      ...historicalResponse,Result:{...(historicalResponse.Result as any),completeHistoricalReportAvailable:false},
    },historical)).toThrow("完整报告");
    // Web is no longer rejected: the same request goes through the bridge
    // (browser mode posts to /api/v1/predict/native).
    bridge.isTauri.mockReturnValue(false);
    const web = await readNativeStarque(request);
    expect(web.endpoint).toBe("tarot/oracle36-full-report");
    expect(bridge.invoke).toHaveBeenCalledWith("tarot/oracle36-full-report",
      expect.objectContaining({deckId:"lenormand",seed:request.seed}));
  });
});
