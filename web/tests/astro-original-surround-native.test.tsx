import React from "react";
import {describe,it,expect,afterEach} from "vitest";
import {cleanup,render,fireEvent,screen} from "@testing-library/react";
import {AstroOriginalSurroundPanel} from "../src/components/result/AstroOriginalSurroundPanel";
afterEach(cleanup);
const obj=(id:string,delta:number,aspect=0)=>({id,delta,aspect,lon:72,sign:"Gemini",signlon:12});
describe("西洋本命七曜三种围攻/夹制",()=>{
 it("三种真实本命围攻输出显示星体/相位/前后位置，不做前端二次预测",()=>{
  const chart={result:{surround:{
   planets:{Sun:[],Moon:[obj("Sun",10),obj("Mercury",10)],BySunMoon:null,
    Venus:{id:"Venus",SunMoon:[obj("Sun",2),obj("Moon",4)]}},
   attacks:{Mercury:{
    MarsSaturn:[obj("Saturn",5,-90),obj("Mars",0,-60)],
    MinDelta:[obj("Saturn",5,-90),obj("Mars",0,-60)],
    SunMoon:[],VenusJupiter:[]
   }},
   houses:{House2:[obj("Sun",12),obj("Moon",5)]}
  }}};
  render(<AstroOriginalSurroundPanel chart={chart}/>);
  fireEvent.click(screen.getByText(/古典围攻 · 行星夹持/));
  expect(screen.getByRole("table",{name:"行星左右夹持表" }).textContent).toContain("日月夹持");
  expect(screen.getByRole("table",{name:"行星左右夹持表" }).textContent).toContain("Venus");
  const atk=screen.getByRole("table",{name:"行星相位围攻表"});
  expect(atk.textContent).toContain("火土围攻");
  expect(atk.textContent).toContain("-90.00°");
  expect(screen.getByRole("table",{name:"空宫左右夹持表"}).textContent).toContain("House2");
 });
 it("真实返回完整但无围攻时仅给出零结果提示，不制造攻击星体",()=>{
  render(<AstroOriginalSurroundPanel chart={{result:{surround:{
   planets:{Sun:[],Moon:[],BySunMoon:null},attacks:{},houses:{}
  }}}}/>);
  fireEvent.click(screen.getByText(/古典围攻 · 行星夹持/));
  expect(screen.getByText(/没有满足前后宫宽条件/)).toBeTruthy();
  expect(screen.queryByRole("table",{name:"行星相位围攻表"})).toBeNull();
 });
 it("十六式围攻详断呈现凶围、季候、协防、强宫和身光类型",()=>{
  render(<AstroOriginalSurroundPanel chart={{result:{surround:{
   planets:{Sun:[],Moon:[],BySunMoon:null},houses:{},attacks:{},
   besiegement:[{
    target:"Moon",type:"MarsSaturn",kind:"围攻",nature:"凶",
    severe:true,besiegers:[
     {id:"Saturn",season:"春",retro:false},
     {id:"Mars",season:"秋",retro:true}],
    defense:[
     {id:"Jupiter",against:"Mars",orb:3,byBody:false,strong:true,selfTrap:false},
     {id:"Mercury",against:"Saturn",orb:0,byBody:true,strong:false,selfTrap:true}
    ]
   }]
  }}}}/>);
  fireEvent.click(screen.getByText(/古典围攻 · 行星夹持/));
  const table=screen.getByRole("table",{name:"围攻详断三围表"});
  expect(table.textContent).toContain("Moon");
  expect(table.textContent).toContain("围攻");
  expect(table.textContent).toContain("Saturn春");
  expect(table.textContent).toContain("Mars秋逆行");
  expect(table.textContent).toContain("Jupiter→Mars");
  expect(table.textContent).toContain("以身");
  expect(table.textContent).toContain("遥光");
 });
 it("老版空围攻字段缺失时明确显示不可验证，不能冒充已算",()=>{
  render(<AstroOriginalSurroundPanel chart={{result:{chart:{objects:[]}}}}/>);
  fireEvent.click(screen.getByText(/古典围攻 · 行星夹持/));
  expect(screen.getByRole("status").textContent).toContain("尚未返回三类围攻结构");
  expect(screen.queryByRole("table")).toBeNull();
 });
 it("旧的空对象占位也不能误判为已返回全部围攻",()=>{
  render(<AstroOriginalSurroundPanel chart={{result:{surround:{
   planets:{},attacks:{}}
  }}}/>);
  fireEvent.click(screen.getByText(/古典围攻 · 行星夹持/));
  expect(screen.getByRole("status")).toBeTruthy();
 });
});
