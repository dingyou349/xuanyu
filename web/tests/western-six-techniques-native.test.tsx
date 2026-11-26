import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import type {Chart} from "../src/types";
import {WesternSixTechniquesPanel} from "../src/components/result/WesternSixTechniquesPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const houses=Array.from({length:12},(_,i)=>({
  id:`House${i+1}`,lon:i*30,size:30,hsysDerived:"wholeFromAsc"
}));
const angles=["Asc","MC","Desc","IC"].map((id,i)=>({id,lon:[2.25,270.1,182.25,90.1][i]}));
const objects=[
  {id:"Sun",lon:119.999,lonspeed:.986,house:"House4"},
  {id:"Moon",lon:359.997,lonspeed:13.04,house:"House12"},
  {id:"North Node",lon:344.25,lonspeed:-0.05,house:"House12"},
  {id:"Saturn",lon:190.3,lonspeed:0.02,house:"House7"},...angles
];
const natal={name:"Real source chart",kind:"astro",coreVersion:"0.3",
  calculatedAt:"2026-10-12",params:{},
  result:{chart:{objects,houses,date:{jd:2451545},geo:{lat:40.71,lon:-74.01}}}
} as unknown as Chart;
const transformed={objects:[{id:"Sun",lon:22.5,house:"House4"}],pars:[],
  angles, houses};
const huber={asc:2.25,kochCusps:Array.from({length:12},(_,i)=>i*30),
  maxAge:72,points:[{age:0,apLon:2.25,sign:"Aries",house:1}],
  crossings:[{age:15.32,apLon:119.999,aspectTo:"Sun"}]};
const call=()=>fireEvent.click(screen.getByRole("button",{name:"运行原生西占技法"}));
const choose=(method:string)=>fireEvent.change(
  screen.getByLabelText("选择六种西占技法"),{target:{value:method}});
beforeEach(()=>{vi.clearAllMocks();vi.mocked(isTauri).mockReturnValue(true);});
afterEach(cleanup);
describe("六种星阙西占技法 Rust 原生移动端入口",()=>{
  it("十三分形盘真实读取本命行星速度、四轴和十二宫头",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:transformed,completeWesternDerivedAvailable:false
    });
    render(<WesternSixTechniquesPanel chart={natal}/>);
    call();
    expect((await screen.findByLabelText("六种西占真实算法输出")).textContent)
      .toContain("Sun");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/derived/compute",
      expect.objectContaining({method:"thirteenth",sunSpeed:.986,moonSpeed:13.04,
        houses:houses.map(h=>h.lon),objects:expect.arrayContaining([
          expect.objectContaining({id:"Sun",lon:119.999})])}));
  });
  it("十二分、谐波、龙盘属于三个可分别调用的实际算法",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:transformed,completeWesternDerivedAvailable:false
    });
    render(<WesternSixTechniquesPanel chart={natal}/>);
    for(const method of ["dodecatemoria","harmonic","draconic"]){
      choose(method);
      if(method==="harmonic"){
        fireEvent.change(screen.getByLabelText("谐波数"),{target:{value:"7"}});
      }
      call();
      await waitFor(()=>expect(screen.getByLabelText("六种西占真实算法输出")).toBeTruthy());
      expect(invokeUniversalBackendRpc).toHaveBeenLastCalledWith("western/derived/compute",
        expect.objectContaining({method,...(method==="harmonic"?{harmonic:7}:{})}));
    }
  });
  it("象征向运的三种速率、逆向、容许度与交点方向真实进入原生计算",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{...transformed,aspects:[{directId:"Sun",objects:[]}]},
      completeWesternDerivedAvailable:false
    });
    render(<WesternSixTechniquesPanel chart={natal}/>);
    choose("symbolic");
    fireEvent.change(screen.getByLabelText("象征向运速率"),{target:{value:"naibod"}});
    fireEvent.change(screen.getByLabelText("象征向运方向"),{target:{value:"converse"}});
    fireEvent.change(screen.getByLabelText("象征向运年龄"),{target:{value:"36.5"}});
    fireEvent.change(screen.getByLabelText("象征向运容许度"),{target:{value:"1.2"}});
    fireEvent.click(screen.getByLabelText("交点逆向"));
    call();
    expect(await screen.findByLabelText("六种西占真实算法输出")).toBeTruthy();
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/derived/compute",
      expect.objectContaining({method:"symbolic",rateKey:"naibod",
        direction:"converse",ageYears:36.5,asporb:1.2,nodeRetrograde:true}));
  });
  it("Huber 年龄点传递原生 Koch 必需的真实 JD 地理位置及上升",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:huber,completeWesternDerivedAvailable:false
    });
    render(<WesternSixTechniquesPanel chart={natal}/>);
    choose("agepoint");call();
    expect((await screen.findByLabelText("六种西占真实算法输出")).textContent)
      .toContain("15.32");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/derived/compute",
      expect.objectContaining({method:"agepoint",jd:2451545,lat:40.71,
        geoLon:-74.01,chartAsc:2.25,maxAge:72}));
  });
  it("缺真实四轴/宫头时禁用；后端返回错误时透传服务原文",async()=>{
    const incomplete={...natal,result:{chart:{objects:[]}}} as Chart;
    const {rerender}=render(<WesternSixTechniquesPanel chart={incomplete}/>);
    expect(screen.getByRole("button",{name:"运行原生西占技法"}).hasAttribute("disabled")).toBe(true);
    rerender(<WesternSixTechniquesPanel chart={natal}/>);
    vi.mocked(isTauri).mockReturnValue(false);
    const backendError=
      "[TauriBridge] 本地预测服务返回错误（western/derived/compute·thirteenth，HTTP 400）：INVALID_INPUT";
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(backendError));
    call();
    expect((await screen.findByRole("alert")).textContent).toBe(backendError);
    expect(screen.getByRole("alert").textContent).not.toContain("未取数");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/derived/compute",
      expect.anything());
  });
  it("原生缺字段时拒绝渲染并清除已过期结果",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{objects:[],angles:[]},completeWesternDerivedAvailable:false
    });
    render(<WesternSixTechniquesPanel chart={natal}/>);
    call();
    expect((await screen.findByRole("alert")).textContent).toContain("字段不足");
    expect(screen.queryByLabelText("六种西占真实算法输出")).toBeNull();
  });
});
