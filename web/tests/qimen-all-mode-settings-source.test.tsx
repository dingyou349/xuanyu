import { chooseSelectOption, openSelect } from "./helpers/select";
import React from "react";
import {describe,it,expect,vi} from "vitest";
import {render,fireEvent,screen} from "@testing-library/react";
import {QiMenSettingsSidebar} from "../src/renderers/qimen/QiMenSettingsSidebar";
vi.mock("../src/components/ui/apple",()=>({
 AppleSelect:({label,value,onChange,options,disabled}:any)=><label>{label}
   <select aria-label={label} value={String(value)} disabled={disabled} onChange={e=>onChange(e.target.value)}>
    {(options||[]).map((x:any)=><option key={String(x.value)} value={String(x.value)}>{x.label}</option>)}
   </select></label>
}));
vi.mock("../src/renderers/qimen/QiMenCustomSettingsModal",()=>({QiMenCustomSettingsModal:()=>null}));
function setup(options:Record<string,unknown>={},chartResult:Record<string,unknown>={}){
 const onRecalculate=vi.fn(),onSave=vi.fn();
 const params={date:"2026-06-21",time:"23:30",zone:"+08:00",longitude:116.4,latitude:39.9,
  gender:"male",options:{paiPanType:3,school:"转盘",...options}};
 const r=render(<QiMenSettingsSidebar chartParams={params} chartResult={chartResult} onRecalculate={onRecalculate} onSave={onSave}/>);
 const switchValue=(label:string,option:string)=>chooseSelectOption(label,option);
 const assertOptions=(p:Record<string,unknown>)=>expect(onRecalculate.mock.lastCall?.[0]?.options).toMatchObject(p);
 return {...r,onRecalculate,onSave,switchValue,assertOptions};
}
describe("奇门一级模块 7 家全部定局与盘式高级选项联动及保存",()=>{
 it("年家/月家/日家/刻家/金函所有专属模式都显式可选并向主排盘回传",()=>{
  const v=setup();
  v.switchValue("排盘","年家奇门");
  v.switchValue("年家定局法","逐年换局");
  v.assertOptions({paiPanType:0,yearJiaJu:"yinian"});
  v.switchValue("排盘","月家奇门");
  v.switchValue("月家","逐月换局（一月一局）");
  v.assertOptions({paiPanType:1,yueJiaQiJuType:2});
  v.switchValue("排盘","日家奇门");
  v.switchValue("日家定局法","十日一局");
  v.assertOptions({paiPanType:2,dayJiaJu:"shitian"});
  v.switchValue("排盘","刻家奇门");
  v.switchValue("刻家分遁法","按节气分阴阳遁");
  v.switchValue("刻家子正换时","子正换时");
  v.assertOptions({paiPanType:4,keJiaFenDun:"jieqi",keZiZhengHuanShi:true});
  v.switchValue("排盘","日家·古籍金函系");
  v.switchValue("八门排法","全顺变体（休门北起顺布）");
  v.assertOptions({paiPanType:6,jinhanMenPai:"shun"});
  v.switchValue("排盘","时家奇门");
  v.assertOptions({paiPanType:3});
  // 综合盘(5)：参考端 `PAIPAN_OPTIONS` 里被显式注释掉（「暂无确切算法,不暴露(引擎/后端分支保留,
  // 待校准后再开)」），故本端 UI 也**不**暴露 —— 逐项与参考端比对时下拉项数必须同为 6。
  // 引擎与后端对 5 的支持保留（只是没有入口）。
  openSelect("排盘");
  const paiPanLabels = screen.getAllByRole("option").map((x) => x.textContent);
  expect(paiPanLabels).toEqual(["年家奇门", "月家奇门", "日家奇门", "时家奇门", "刻家奇门", "日家·古籍金函系"]);
  expect(paiPanLabels).not.toContain("综合盘");
 });
 it("飞盘／混合层独立开关全部进入计算参数与保存链，不互相覆盖",()=>{
  const v=setup();
  v.switchValue("盘式","飞转（混合）");
  v.switchValue("混合天盘","飞盘");
  v.switchValue("混合九星","飞盘");
  v.switchValue("混合八门","转盘");
  v.switchValue("混合八神","转盘");
  v.assertOptions({school:"混合",mixTian:"fei",mixXing:"fei",mixMen:"zhuan",mixShen:"zhuan"});
  v.switchValue("飞星顺飞","开启");
  v.switchValue("飞门顺飞","开启");
  v.switchValue("飞神顺飞","开启");
  v.switchValue("飞门中宫参与","关闭");
  v.switchValue("中门标示","开启");
  v.assertOptions({feiXingShun:true,feiMenShun:true,feiShenShun:true,
    feiMenZhongCan:false,feiMenZhongShow:true});
  v.switchValue("晚子时使用次日时柱","今日干起子时");
  v.assertOptions({lateZiHourUseNextDay:0});
  fireEvent.click(screen.getByRole("button",{name:"保存"}));
  expect(v.onSave).toHaveBeenCalledTimes(1);
 });
});
