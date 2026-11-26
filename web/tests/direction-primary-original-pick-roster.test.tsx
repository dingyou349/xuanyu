import {chooseSelectValue,openSelect,chooseOpenValue} from './helpers/select';
import React from "react";
import {afterEach,describe,it,expect,vi} from "vitest";
import {cleanup,render,screen,fireEvent} from "@testing-library/react";
import {originalPrimarySourceIdOfBody,originalPrimaryPickRow,
 originalPrimaryPickScreen,originalPrimaryFocusStyle} from
 "../src/direction/astroPrimaryOriginalPicking";
import {AstroOriginalPrimaryEvent3DSphere} from
 "../src/direction/AstroOriginalPrimaryEvent3DSphere";
afterEach(()=>{cleanup();
 for(const key of ["horosa.pdsphere.focusMode",
  "horosa.pdsphere.virtualToggles","horosa.pdsphere.showHouses"])
  localStorage.removeItem(key);
});
describe("Windows主限原版三维真实点拾取与焦点表现",()=>{
 it("只能在实际计算的原版事件表中选与点编号相同且距离当前年龄最近的行",()=>{
  const row=(id:string,ageNum:number,degree:number,date:string)=>({
   promittorId:id,significatorId:"N_MC_0",ageNum,degree,date
  });
  const rows=[row("N_Moon_0",1,1,"2000-01-01"),
   row("N_Moon_0",30,30,"2030-01-01"),
   row("N_Sun_0",31,31,"2031-01-01"),
   row("N_Moon_0",55,55,"2055-01-01")];
  expect(originalPrimaryPickRow(rows,"N_Moon_0",29)?.ageNum).toBe(30);
  expect(originalPrimaryPickRow(rows,"N_Moon_0",54)?.ageNum).toBe(55);
  expect(originalPrimaryPickRow(rows,"N_Moon_0")?.ageNum).toBe(1);
  expect(originalPrimaryPickRow(rows,"N_Sun_0",29)?.date).toBe("2031-01-01");
  expect(originalPrimaryPickRow(rows,"N_Venus_0",30)).toBeNull();
  expect(originalPrimarySourceIdOfBody("Moon")).toBe("N_Moon_0");
  expect(originalPrimarySourceIdOfBody("FS_Aldebaran_0")).toBe("FS_Aldebaran_0");
  expect(originalPrimarySourceIdOfBody("")).toBe("");
 });
 it("原版14px最近屏幕距离，虚点及球背拒拾，球心档允许从内部拾取",()=>{
  const front={x:0,y:0,z:1},back={x:0,y:0,z:-1};
  const points=[
   {id:"N_Back_0",position:back},
   {id:"N_Front_0",position:front},
   {id:"D_Virtual_60",position:front,isVirtual:true},
   {id:"N_Hidden_0",position:front,visible:false}
  ];
  const camera={x:0,y:0,z:4},project=()=>({x:0,y:0,z:0});
  expect(originalPrimaryPickScreen(points,camera,project,50,50,100,100))
   .toBe("N_Front_0");
  expect(originalPrimaryPickScreen(points,camera,project,64,50,100,100))
   .toBeNull(); // source threshold strictly smaller than 14px
  expect(originalPrimaryPickScreen([points[0]],camera,project,50,50,100,100))
   .toBeNull();
  expect(originalPrimaryPickScreen([points[0]],{x:0,y:0,z:0.02},
   project,50,50,100,100,true)).toBe("N_Back_0");
  expect(originalPrimaryPickScreen([points[2]],camera,
   project,50,50,100,100)).toBeNull();
 });
 it("选中迫星隐藏，应星高亮1.45；聚焦隐藏其余，全显淡到0.55",()=>{
  expect(originalPrimaryFocusStyle("promissor",false)).toEqual({
   visible:false,opacity:0,scale:1});
  expect(originalPrimaryFocusStyle("significator",true)).toEqual({
   visible:true,opacity:1,scale:1.45});
  expect(originalPrimaryFocusStyle("ambient",true).visible).toBe(false);
  expect(originalPrimaryFocusStyle("ambient",false)).toEqual({
   visible:true,opacity:.55,scale:1});
 });
 it("三维原版真实点池开关保存、原生编号选择与无后端时拒绝假应期",()=>{
  const onPickSource=vi.fn((id:string)=>id==="N_Moon_0");
  const base={ramc:112.5,natalRamc:100,latitude:32,obliquity:23.44,
   arc:12.5,projection:"campanus",category:"Z",
   significatorId:"N_Moon_0",objects:[],markers:[],
   sourcePoints:[
    {id:"N_Sun_0",kind:"planet",ra:12,decl:8},
    {id:"N_Moon_0",kind:"planet",ra:34,decl:2},
    {id:"D_Sun_60",kind:"aspect",ra:62,decl:11}],
   onPickSource};
  render(<AstroOriginalPrimaryEvent3DSphere {...base}/>);
  const focus=screen.getByRole("checkbox",{name:"主限三维聚焦模式"});
  expect(focus).toBeChecked();
  fireEvent.click(focus);
  expect(localStorage.getItem("horosa.pdsphere.focusMode")).toBe("all");
  const aspect=screen.getByRole("checkbox",{name:"主限三维相位点显隐"});
  expect(aspect).toBeChecked();
  fireEvent.click(aspect);
  expect(JSON.parse(localStorage.getItem("horosa.pdsphere.virtualToggles")!).aspect)
   .toBe(false);
  const select=screen.getByLabelText("主限三维从真实星点选应期");
  expect(screen.getByLabelText("主限三维点位来源说明").textContent)
   .toContain("3 个真实点位");
  expect(select).toHaveAttribute('data-slot','select-trigger');
  openSelect('主限三维从真实星点选应期');
  expect(screen.getAllByRole('option').map(option=>option.textContent)).toContain('N_Moon_0');
  expect(screen.getAllByRole('option').map(option=>option.textContent)).not.toContain('D_Sun_60'); // virtual: not physical pick
  chooseOpenValue('N_Moon_0');
  expect(onPickSource).toHaveBeenCalledWith("N_Moon_0");
  expect(screen.getByText(/已选择真实主限事件/).closest('.xy-toast-stack')).not.toBeNull();
  expect(screen.queryByLabelText("主限三维原生星点拾取结果")).toBeNull();
  chooseSelectValue('主限三维从真实星点选应期','N_Sun_0');
  expect(screen.getByText(/不生成预测/).closest('.xy-toast-stack')).not.toBeNull();
 });
});
