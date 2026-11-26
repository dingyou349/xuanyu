import React from "react";
import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {chooseSelectElementValue} from './helpers/select';
import {AstroPrimaryDirectionTable} from "../src/direction/AstroPrimaryDirectionTable";
import {SUPPORTED_PD_TIME_KEYS,PD_TIME_KEY_LABELS} from
 "../src/direction/directionConstants";

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>true,invokeUniversalBackendRpc:native.invoke
}));
vi.mock("../src/direction/AstroPrimaryDirectedEventPanel",()=>({
 AstroPrimaryDirectedEventPanel:()=>null
}));
const params={date:"2024/04/05",time:"05:06:00",zone:"-08:00",
 lat:"57S52",lon:"124W46",pdYears:100};
const chart={params,result:{chart:{objects:[{id:"Sun",lon:15}]}}};
const result={pdlist:[[8.423594058688536,"N_Sun_0","N_Mercury_0",
 "Z","2032-09-07 03:47:02"]],count:1,projection:"ptolemy",limitations:[]};

beforeEach(()=>{localStorage.clear();native.invoke.mockReset().mockResolvedValue(result)});
afterEach(()=>cleanup());
describe("Windows主限原版真实太阳时钥完整UI参数链",()=>{
 it("五种动态时钥全部可选且保留Brahe静态计算独立路径",()=>{
  for(const name of ["TrueSolarArc","Placidus_Key","Kepler","VanDam",
   "SymbolicSolarArc"]){
   expect(SUPPORTED_PD_TIME_KEYS).toContain(name);
   expect(PD_TIME_KEY_LABELS[name]).toBeTruthy();
  }
  expect(SUPPORTED_PD_TIME_KEYS).toContain("Brahe");
  expect(SUPPORTED_PD_TIME_KEYS).toContain("Ptolemy");
 });
 it("逐个选择真太阳时钥均请求原生算法而不是浏览器虚构应期",async()=>{
  render(<AstroPrimaryDirectionTable
   chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalled());
  const picker=screen.getByRole('combobox',{name:'主限时间钥匙'});
  for(const key of ["TrueSolarArc","Placidus_Key","Kepler",
   "VanDam","SymbolicSolarArc"]){
   chooseSelectElementValue(picker,key);
   expect(picker).toHaveAttribute('data-value',key);
   fireEvent.click(screen.getByRole("button",{name:"重新计算"}));
   await waitFor(()=>expect(native.invoke.mock.calls.some(([method,args])=>
    method==="astro_predictive_native"&&
    args?.method==="primary_direction"&&
    args?.params?.pdTimeKey===key)).toBe(true));
  }
 });
});
