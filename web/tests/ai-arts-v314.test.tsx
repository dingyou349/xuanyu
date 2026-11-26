import {readFileSync} from "node:fs";
import {act,cleanup,render,renderHook,screen,waitFor} from "@testing-library/react";
import {afterEach,beforeEach,expect,it,vi} from "vitest";
import {computeArtsMount} from "../src/ai/artsMountComputation";
import {artsSettingsFingerprint} from "../src/platform/eastasia/artsFingerprint";
import {EastAsiaPanel} from "../src/renderers/eastasia/EastAsiaPanel";
import {ZhufangPanel} from "../src/renderers/zhufang/ZhufangPanel";
import {eastAsiaSettingsStore,zhufangSettingsStore,setArtsFlowYear} from "../src/platform/eastasia/settings";
import {createTechniqueComputationCache,preparePairTechniqueResults} from "../src/ai/pairComputation";
import {pairComputationSignature} from "../src/ai/pairContext";
import {__resetTechniqueSnapshots,resolveTechniqueSnapshotForChart} from "../src/ai/techniqueSnapshots";
import {sourceSignature} from "../src/ai/sourceIdentity";
import {useProgressionDateRevision} from "../src/ai/useProgressionDateRevision";
import {mountTechniqueGroups} from "../src/ai/AiMountToolbar";
import {buildAiExportDocument} from "../src/platform/aiExport";

const {rpc,natal}=vi.hoisted(()=>({rpc:vi.fn(),natal:vi.fn()}));
vi.mock("../src/direction/astroPredictiveNativeRpc",()=>({invokeAstroPredictiveNative:rpc}));
vi.mock("../src/platform/tauriBridge",async importOriginal=>({...await importOriginal<any>(),calculateChartNative:natal}));
const reference=JSON.parse(readFileSync("tests/fixtures/eastasia-zhufang-v314.json","utf8")).eastasia[0];
const native=JSON.parse(readFileSync("../rust/horosa-western/test-data/zhufang-v314.json","utf8")).cases.find((s:any)=>s.name==="north-node1-q1");
const source:any={kind:"dongya",name:"同源东亚",calculationId:"arts-native",params:{...reference.params,latitude:reference.params.lat,longitude:reference.params.lon},result:{},coreVersion:"v314",calculatedAt:"2026-11-14"};
let now=Date.parse("2026-11-14T10:30:00Z");
beforeEach(()=>{now=Date.parse("2026-11-14T10:30:00Z");vi.spyOn(Date,"now").mockImplementation(()=>now);localStorage.clear();eastAsiaSettingsStore.reset();zhufangSettingsStore.reset();setArtsFlowYear(sourceSignature(source),null);__resetTechniqueSnapshots();natal.mockReset();rpc.mockReset();natal.mockResolvedValue({params:source.params,result:{chart:reference.chart}});rpc.mockResolvedValue(native.result);});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

it("shares page and headless East Asian requests, temporary year, full text and current exports",async()=>{
  setArtsFlowYear(sourceSignature(source),2027);
  render(<EastAsiaPanel chart={source}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart("dongya",source)?.content).toContain("2027 年"));
  const page=resolveTechniqueSnapshotForChart("dongya",source)!.content;
  const text=await computeArtsMount(source,"dongya");
  expect(text).toBe(page);expect(natal.mock.calls[1][0]).toEqual(natal.mock.calls[0][0]);
  expect(text).toContain("[蒙古 Zurkhai]");expect(text).toContain("[易卦星盘]");
  expect(buildAiExportDocument({kind:"dongya",chart:source,requireMatchingChart:true})).toMatchObject({hasSnapshot:true});
  expect(resolveTechniqueSnapshotForChart("dongya",{...source,calculationId:"other"})).toBeNull();
});
it("shares complete miscellaneous text and keeps both calendars after native failure",async()=>{
  const chart={...source,kind:"zhufang"};
  render(<ZhufangPanel chart={chart}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart("zhufang",chart)?.content).toContain("[人类图]"));
  const text=await computeArtsMount(chart,"zhufang");
  expect(text).toBe(resolveTechniqueSnapshotForChart("zhufang",chart)!.content);
  expect(rpc.mock.calls[1][1]).toEqual(rpc.mock.calls[0][1]);
  rpc.mockRejectedValue(Error("offline"));
  const partial=await computeArtsMount(chart,"zhufang");
  expect(partial).toContain("12.18.16.12.10");expect(partial).toContain("[十三月亮历]");expect(partial).toContain("人类图未算出");expect(partial).toContain("灵名字母未算出");
});
it("invalidates cache, pair signatures and exported records for settings, flow year and clock boundaries",async()=>{
  render(<EastAsiaPanel chart={source}/>);
  await waitFor(()=>expect(resolveTechniqueSnapshotForChart("dongya",source)).toBeTruthy());
  const cache=createTechniqueComputationCache();cache.set(source,"dongya","old");
  const first=pairComputationSignature(source,null,["dongya"]);
  act(()=>{eastAsiaSettingsStore.save({tab:"iching"});});
  expect(pairComputationSignature(source,null,["dongya"])).toBe(first);expect(cache.get(source,"dongya")).toBe("old");
  act(()=>{eastAsiaSettingsStore.save({ichingMerge:"upper"});});
  expect(pairComputationSignature(source,null,["dongya"])).not.toBe(first);expect(cache.get(source,"dongya")).toBeUndefined();
  cache.set(source,"dongya","new");
  act(()=>{setArtsFlowYear(sourceSignature(source),2028);});expect(cache.get(source,"dongya")).toBeUndefined();
  cache.set(source,"dongya","year");now+=86400000;
  expect(cache.get(source,"dongya")).toBeUndefined();expect(resolveTechniqueSnapshotForChart("dongya",source)).toBeNull();
  expect(buildAiExportDocument({kind:"dongya",chart:source,requireMatchingChart:true}).hasSnapshot).toBe(false);
});
it("routes both AI techniques, excludes view choices from the calculation fingerprint and wakes active mounts",async()=>{
  const result=await preparePairTechniqueResults(source,null,["dongya","zhufang"],{cache:createTechniqueComputationCache()});
  expect(result.self.dongya.status).toBe("ready");expect(result.self.zhufang.status).toBe("ready");
  const menu=mountTechniqueGroups(source).flatMap(g=>g.items);
  expect(menu).toEqual(expect.arrayContaining([expect.objectContaining({key:"dongya",disabled:false}),expect.objectContaining({key:"zhufang",disabled:false})]));
  const {result:revision}=renderHook(()=>useProgressionDateRevision(source,null,["dongya","zhufang"]));
  const initial=revision.current;
  act(()=>{zhufangSettingsStore.save({spiritQuadrant:2});});
  await waitFor(()=>expect(revision.current).toBeGreaterThan(initial));
  expect(artsSettingsFingerprint(source,["zhufang"])).toBeTruthy();
});
it("drops headless results after cancellation, a settings switch or a clock boundary",async()=>{
  let finish!:(value:any)=>void;
  rpc.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const controller=new AbortController(),running=computeArtsMount(source,"zhufang",{signal:controller.signal});
  controller.abort();finish(native.result);await expect(running).rejects.toThrow(/取消/);
  const changed=computeArtsMount(source,"zhufang");zhufangSettingsStore.save({spiritQuadrant:2});finish(native.result);
  await expect(changed).rejects.toThrow(/设置.*变化/);
  natal.mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
  const clockChanged=computeArtsMount(source,"dongya");now+=86400000;finish({params:source.params,result:{chart:reference.chart}});
  await expect(clockChanged).rejects.toThrow(/日期|时刻|设置.*变化/);
});

it("keeps the reference chart's longitude order when the native array uses a different insertion order",async()=>{
  natal.mockResolvedValue({result:{chart:{...reference.chart,objects:[...reference.chart.objects].reverse()}}});
  const text=await computeArtsMount(source,"dongya"),iching=text.slice(text.indexOf("[易卦星盘]"));
  // The reference chart service sorts by longitude. This fixture puts the
  // seven planets at 0, 5.625, 33.75, 90, 180, 270 and 359.999999 degrees.
  const positions=["太阳(","水星(","土星(","火星(","金星(","木星(","月亮("].map(name=>iching.indexOf(name));
  expect(positions.every((value,index)=>value>=0&&(index===0||value>positions[index-1]))).toBe(true);
});
