import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { act, cleanup, render, renderHook, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computeAuxiliaryLabMount, auxiliaryLabMountFingerprint } from "../src/ai/auxiliaryLabMountComputation";
import { createTechniqueComputationCache, preparePairTechniqueResults, sourceParams } from "../src/ai/pairComputation";
import { buildSingleTechniqueContext, pairComputationSignature } from "../src/ai/pairContext";
import { orchestrationCandidates } from "../src/ai/orchestrationContext";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from "../src/ai/techniqueSnapshots";
import { saveLabSnapshot, buildTransformSnapshotContent, buildZodiacSnapshotContent } from "../src/renderers/auxiliary/labSnapshot";
import { sourceSignature } from "../src/ai/sourceIdentity";
import { readTransformSettings, resetTransformSettings, saveTransformSettings, buildTransformRequest } from "../src/renderers/auxiliary/transform/transformSettings";
import { readZodiacSettings, resetZodiacSettings, saveZodiacSettings, buildZodiacRequest } from "../src/renderers/auxiliary/zodiac/zodiacSettings";
import { TransformChartPanel } from "../src/renderers/auxiliary/transform/TransformChartPanel";
import { useProgressionDateRevision } from "../src/ai/useProgressionDateRevision";
import { mountTechniqueGroups } from "../src/ai/AiMountToolbar";
import { buildAiExportDocument } from "../src/platform/aiExport";

const rpc=vi.hoisted(()=>vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc",()=>({invokeAstroPredictiveNative:rpc}));
vi.mock("../src/renderers/relative/ReferenceSingleWheel",()=>({ReferenceSingleWheel:()=>null}));
const transforms=JSON.parse(readFileSync(resolve(process.cwd(),"../rust/horosa-western/test-data/transform-v314.json"),"utf8")).cases;
const zodiacs=JSON.parse(readFileSync(resolve(process.cwd(),"../rust/horosa-western/test-data/zodiac-systems-v314.json"),"utf8")).cases;
const params={date:"1975/02/10",time:"21:15:00",zone:"-08:00",lat:"47n36",lon:"122w20",hsys:1};
const source:any={kind:"astrology",name:"lab source",params,result:{chart:{objects:[]}},calculationId:"aux-native-v314"};
beforeEach(()=>{rpc.mockReset();localStorage.clear();resetTransformSettings();resetZodiacSettings();__resetTechniqueSnapshots();});
afterEach(cleanup);

it("computes both new AI techniques and matches the page's request and full text",async()=>{
  saveTransformSettings({kind:"nodeHouses"}); const native=transforms.find((item:any)=>item.name==="north-nodeHouses").result;
  rpc.mockResolvedValue(native);
  render(<TransformChartPanel chart={source} chartParams={params} sourceChart={source} />);
  await screen.findByRole("table",{name:"变换前后位置"});
  const pageRequest=rpc.mock.calls[0][1].params;
  const pageText=resolveTechniqueSnapshotForChart("transformchart",source)?.content;
  const text=await computeAuxiliaryLabMount(source,sourceParams(source,"astrology"),"transformchart");
  expect(rpc.mock.calls[1][1].params).toEqual(pageRequest);
  expect(buildSingleTechniqueContext(source, ["transformchart"]).layers[0]?.content).toBe(text);
  expect(pageText).toContain("四分投影");
  expect(text).not.toContain("四分投影");
  const zodiac = zodiacs.find((item:any)=>item.name==="z13a").result;
  const fullText = buildZodiacSnapshotContent(zodiac);
  saveLabSnapshot("zodiacsystems", fullText, buildZodiacRequest(params, readZodiacSettings()), sourceSignature(source));
  rpc.mockResolvedValue(zodiac);
  const result=await preparePairTechniqueResults(source,null,["zodiacsystems"],{cache:createTechniqueComputationCache()});
  expect(result.self.zodiacsystems.status).toBe("ready");
  expect(fullText).toContain("[一年跨界]");
  expect(result.self.zodiacsystems.content).not.toContain("[一年跨界]");
  expect(result.self.zodiacsystems.content).not.toContain("十三宫宫头");
  expect(buildSingleTechniqueContext(source, ["zodiacsystems"]).layers[0]?.content).toBe(result.self.zodiacsystems.content);
  const orchestrated = orchestrationCandidates({ chart: source, partner: null, keys: ["zodiacsystems"], computed: null });
  expect(orchestrated.candidates[0]?.context).toContain(result.self.zodiacsystems.content);
  expect(orchestrated.candidates[0]?.context).not.toMatch(/原版技法模块快照|一年跨界/);
  expect(mountTechniqueGroups(source).find(group=>group.value==="西方占星")?.items).toEqual(expect.arrayContaining([
    expect.objectContaining({key:"transformchart",disabled:false}),expect.objectContaining({key:"zodiacsystems",disabled:false})]));
});

it("invalidates cache/signatures and exported snapshots for relevant settings, while table-only changes are stable",()=>{
  const first=pairComputationSignature(source,null,["transformchart","zodiacsystems"]), cache=createTechniqueComputationCache();
  cache.set(source,"transformchart","native old");
  const settings=readTransformSettings(),request=buildTransformRequest(params,settings);
  saveLabSnapshot("transformchart",buildTransformSnapshotContent(transforms[0].result,settings,request),request,sourceSignature(source));
  const initial=buildAiExportDocument({kind:"transformchart",chart:source,requireMatchingChart:true});expect(initial.hasSnapshot).toBe(true);
  saveTransformSettings({view:"golden",planet:"Venus"});
  expect(pairComputationSignature(source,null,["transformchart","zodiacsystems"])).toBe(first);
  expect(cache.get(source,"transformchart")).toBe("native old");
  saveTransformSettings({kind:"persona"});
  expect(pairComputationSignature(source,null,["transformchart","zodiacsystems"])).not.toBe(first);
  expect(cache.get(source,"transformchart")).toBeUndefined();
  expect(resolveTechniqueSnapshotForChart("transformchart",source)).toBeNull();
  expect(buildAiExportDocument({kind:"transformchart",chart:source,requireMatchingChart:true}).hasSnapshot).toBe(false);
  const zodiac=zodiacs.find((item:any)=>item.name==="z13a").result;
  saveLabSnapshot("zodiacsystems",buildZodiacSnapshotContent(zodiac),buildZodiacRequest(params,readZodiacSettings()),sourceSignature(source));
  expect(resolveTechniqueSnapshotForChart("zodiacsystems",{...source,calculationId:"other"})).toBeNull();
  saveZodiacSettings({version:"z14"});expect(resolveTechniqueSnapshotForChart("zodiacsystems",source)).toBeNull();
});

it("ignores results after cancellation or settings changes and rejects unavailable epochs",async()=>{
  const controller=new AbortController();let resolve!: (value:any)=>void;
  rpc.mockImplementation(()=>new Promise(yes=>{resolve=yes;}));
  const running=computeAuxiliaryLabMount(source,sourceParams(source,"astrology"),"transformchart",{signal:controller.signal});
  controller.abort();resolve(transforms[0].result);await expect(running).rejects.toThrow(/取消/);
  const changed=computeAuxiliaryLabMount(source,sourceParams(source,"astrology"),"zodiacsystems");
  saveZodiacSettings({version:"z14"});resolve(zodiacs.find((item:any)=>item.name==="z13a").result);
  await expect(changed).rejects.toThrow(/设置.*变化/);
  saveTransformSettings({kind:"epoch"});rpc.mockResolvedValue({kind:"epoch",momentFailed:true});
  await expect(computeAuxiliaryLabMount(source,sourceParams(source,"astrology"),"transformchart")).rejects.toThrow(/时刻/);
});

it("wakes AI mounted computations when lab settings change",async()=>{
  const {result}=renderHook(()=>useProgressionDateRevision(source,null,["transformchart"]));
  const initial=result.current;act(()=>{saveTransformSettings({kind:"persona"});});
  await waitFor(()=>expect(result.current).toBeGreaterThan(initial));
  expect(auxiliaryLabMountFingerprint(["transformchart"])).toBeTruthy();
});
