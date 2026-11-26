import { chooseOpenOption, openSelect } from "./helpers/select";
import {describe,it,expect,vi} from "vitest";
import React from "react";
import {render,screen,fireEvent} from "@testing-library/react";
import {ASTRO_FULL_HOUSE_SYSTEMS,ASTRO_SIDEREAL_AYANAMSA_KEYS}
 from "../src/renderers/astroSettings/astroOriginalSettingsOptions";
import {AstroSettingsSidebar,DEFAULT_ASTRO_SETTINGS}
 from "../src/renderers/AstroSettingsSidebar";
const sample={kind:"astrology",params:{
 date:"2000-01-01",time:"12:00:00",latitude:39.9,longitude:116.4,
 zone:"+08:00",hsys:1,zodiacal:0},result:{chart:{objects:[]}}};
describe("占星本命参数·原版25分宫制与47岁差制对齐",()=>{
 it("每一个原版house index均有可提交参数，原型有25种",()=>{
  expect(ASTRO_FULL_HOUSE_SYSTEMS).toHaveLength(25);
  expect(ASTRO_FULL_HOUSE_SYSTEMS.map(x=>x.value)).toEqual(Array.from({length:25},(_,i)=>i));
  expect(ASTRO_FULL_HOUSE_SYSTEMS[0]).toMatchObject({value:0,label:"Whole Sign"});
  expect(ASTRO_FULL_HOUSE_SYSTEMS[1].value).toBe(1);
  expect(ASTRO_FULL_HOUSE_SYSTEMS[1].label).toContain("Alcabitius");
  expect(ASTRO_FULL_HOUSE_SYSTEMS[4]).toMatchObject({value:4,label:"Koch"});
  expect(ASTRO_FULL_HOUSE_SYSTEMS[24]).toMatchObject({value:24,label:"Fortuna_Whole"});
  expect(DEFAULT_ASTRO_SETTINGS.hsys).toBe(1);
 });
 it("岁差制47种与Rust Swiss SIDM索引完全一致",()=>{
  expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toHaveLength(47);
  expect(ASTRO_SIDEREAL_AYANAMSA_KEYS[0]).toBe("fagan_bradley");
  expect(ASTRO_SIDEREAL_AYANAMSA_KEYS[1]).toBe("lahiri");
  expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toContain("true_citra");
  expect(ASTRO_SIDEREAL_AYANAMSA_KEYS).toContain("krishnamurti_vp291");
  expect(DEFAULT_ASTRO_SETTINGS.siderealAyanamsa).toBe("lahiri");
 });
 it("实际操作house制24号可触发真实重排，不仅改UI标签",()=>{
  const onRecalculate=vi.fn(),onUpdateSettings=vi.fn();
  render(<AstroSettingsSidebar chartData={sample}
   settings={DEFAULT_ASTRO_SETTINGS} onRecalculate={onRecalculate}
   onUpdateSettings={onUpdateSettings}/>);
  openSelect("分宫制 (House System)");
  expect(screen.getAllByRole("option")).toHaveLength(25);
  chooseOpenOption("Fortuna_Whole");
  expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({hsys:24}));
  expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
   hsys:24,zodiacal:0,siderealAyanamsa:"lahiri"}));
 });
 it("自定义岁差缺参数时阻止原生重排，补齐 JD/度数后逐字段传入根参数与 options",()=>{
  const onRecalculate=vi.fn(),onUpdateSettings=vi.fn();
  const settings={...DEFAULT_ASTRO_SETTINGS,zodiacal:1,siderealAyanamsa:'user'};
  const view=render(<AstroSettingsSidebar chartData={sample}
    settings={settings} onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings}/>);
  fireEvent.click(screen.getByRole('button',{name:/重算盘面/}));
  expect(screen.getByRole('alert').textContent).toMatch(/参考历元/);
  expect(onRecalculate).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('自定义岁差参考历元JD'),{target:{value:'2451545'}});
  fireEvent.change(screen.getByLabelText('自定义岁差基准角度'),{target:{value:'24.5'}});
  view.rerender(<AstroSettingsSidebar chartData={sample}
    settings={{...settings,userAyanT0:2451545,userAyanDeg:24.5}}
    onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings}/>);
  fireEvent.click(screen.getByRole('button',{name:/重算盘面/}));
  expect(onRecalculate).toHaveBeenLastCalledWith(expect.objectContaining({
    zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:24.5,
    options:expect.objectContaining({userAyanT0:2451545,userAyanDeg:24.5})
  }));
 });
 it('已有原生本命的自定义历元与角度会恢复到占星设置，不丢失请求字段',()=>{
  const onRecalculate=vi.fn();
  const source={...sample,params:{...sample.params,zodiacal:1,
    siderealAyanamsa:'user',userAyanT0:2440000.5,userAyanDeg:22.75}};
  render(<AstroSettingsSidebar chartData={source}
    settings={{...DEFAULT_ASTRO_SETTINGS,zodiacal:1,siderealAyanamsa:'user'}}
    onRecalculate={onRecalculate}/>);
  expect((screen.getByLabelText('自定义岁差参考历元JD') as HTMLInputElement).value)
    .toBe('2440000.5');
  expect((screen.getByLabelText('自定义岁差基准角度') as HTMLInputElement).value)
    .toBe('22.75');
  fireEvent.click(screen.getByRole('button',{name:/重算盘面/}));
  expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
    siderealAyanamsa:'user',userAyanT0:2440000.5,userAyanDeg:22.75
  }));
 });
 it("恒星黄道提供47 Swiss 制式+1个请求级用户自定义，不倒退为默认Lahiri",()=>{
  const onRecalculate=vi.fn(),onUpdateSettings=vi.fn();
  render(<AstroSettingsSidebar chartData={sample}
   settings={{...DEFAULT_ASTRO_SETTINGS,zodiacal:1,siderealAyanamsa:"true_citra"}}
   onRecalculate={onRecalculate} onUpdateSettings={onUpdateSettings}/>);
  expect(screen.getByRole("combobox", { name: "恒星岁差制 (Ayanamsa)" })).toHaveTextContent("true citra");
  openSelect("恒星岁差制 (Ayanamsa)");
  expect(screen.getAllByRole("option")).toHaveLength(48);
  chooseOpenOption("krishnamurti vp291");
  expect(onUpdateSettings).toHaveBeenCalledWith(expect.objectContaining({
   siderealAyanamsa:"krishnamurti_vp291"}));
  expect(onRecalculate).toHaveBeenCalledWith(expect.objectContaining({
   siderealAyanamsa:"krishnamurti_vp291",zodiacal:1}));
 });
});
