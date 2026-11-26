import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import type {Chart} from "../src/types";
import {WesternTimeLordsPanel} from "../src/components/result/WesternTimeLordsPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import {year129V313 as year129Oracle} from './fixtures/v313-fixtures';

vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const natal={kind:"astro",name:"Source birth",params:{zone:"+05:30"},
  coreVersion:"test",calculatedAt:"2026-10-12",
  result:{chart:{date:{jd:2447043.26309,utcoffset:"+05:30"},isDiurnal:true}}
} as unknown as Chart;
const firdaria=Array.from({length:9},(_,i)=>({
  mainDirect:i===0?"Sun":i===8?"South Node":"Venus",
  subDirect:i===0?
    [{subDirect:"Sun",date:"1987-09-04"},{subDirect:"Venus",date:"1989-02-07"}]:
    [{subDirect:"Venus",date:"1997-09-03"}]
}));
beforeEach(()=>{vi.clearAllMocks();vi.mocked(isTauri).mockReturnValue(true);});
afterEach(cleanup);
function go(){fireEvent.click(screen.getByRole("button",{name:"计算传统时限"}));}
describe("星阙原版 Firdaria/129年/Zodiacal Releasing 移动端原生入口",()=>{
  it("Firdaria 使用真实本命 JD、时区和昼夜属性",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:firdaria,completeWesternTimingAvailable:false
    });
    render(<WesternTimeLordsPanel chart={natal}/>);
    go();
    const v=await screen.findByLabelText("西占传统时限真实结果");
    expect(v.textContent).toContain("1989-02-07");
    expect(within(v).getByRole("table",{name:"南交点主限周期"})).toBeTruthy();
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/timing/compute",{
      method:"firdaria",jd:2447043.26309,zone:"+05:30",diurnal:true
    });
  });
  it("129年体系切换直接使用本命位置，按新版算法生成而不沿用前项结果",()=>{
    const fixture=year129Oracle.charts[0];
    const source={...natal,params:fixture.params,result:{chart:{...fixture.chart,date:{jd:2447043.26309,utcoffset:'+05:30'}}}} as unknown as Chart;
    render(<WesternTimeLordsPanel chart={source}/>);
    fireEvent.change(screen.getByLabelText("传统时限技法"),{target:{value:"year129"}});
    expect(screen.getByRole('tree',{name:'129 年系统运期'}).textContent).toContain('2000-02-29');
    expect(screen.queryByRole('button',{name:'计算传统时限'})).toBeNull();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
  it("黄道释放返回真实截断结构，切换主座会清除旧结果（默认释放到 L1–L4）",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:{sign:"Aries",date:"1987-09-04",level:1,days:5400,
        sublevel:[{sign:"Aries",date:"1987-09-04",level:2,days:450},
          {sign:"Aquarius",date:"2001-07-22",level:2,days:330,truncated:true}]},
      completeWesternTimingAvailable:false
    });
    render(<WesternTimeLordsPanel chart={natal}/>);
    fireEvent.change(screen.getByLabelText("传统时限技法"),{target:{value:"zr-level"}});
    go();
    expect((await screen.findByLabelText("西占传统时限真实结果")).textContent)
      .toContain("父期末段截断");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("western/timing/compute",
      expect.objectContaining({method:"zr-level",sign:"Aries",levelIdx:0,stopLevelIdx:3}));
    fireEvent.change(screen.getByLabelText("黄道释放起始星座"),{target:{value:"Virgo"}});
    expect(screen.queryByLabelText("西占传统时限真实结果")).toBeNull();
  });
  it("缺失真实 JD、时区或昼夜不运行伪造时限",()=>{
    render(<WesternTimeLordsPanel chart={{...natal,result:{chart:{}}} as Chart}/>);
    expect(screen.getByRole("button",{name:"计算传统时限"}).hasAttribute("disabled")).toBe(true);
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
  it("响应结构不全或后端返回错误时如实透传服务原文，不回退伪造文案",async()=>{
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode:0,Result:[{mainDirect:"Sun",subDirect:[]}],
      completeWesternTimingAvailable:false
    });
    render(<WesternTimeLordsPanel chart={natal}/>);
    go();
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("字段"));
    expect(screen.queryByLabelText("西占传统时限真实结果")).toBeNull();
    vi.mocked(isTauri).mockReturnValue(false);
    const backendError=
      "[TauriBridge] 本地预测服务返回错误（western/timing/compute·firdaria，HTTP 400）：INVALID_INPUT";
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error(backendError));
    go();
    await waitFor(()=>expect(screen.getByRole("alert").textContent).toBe(backendError));
    // 回归锁：网页端已放行 western/timing/compute，失败只透传真实错误，不得退回「未取数」降级文案。
    expect(screen.getByRole("alert").textContent).not.toContain("未取数");
    expect(invokeUniversalBackendRpc).toHaveBeenCalled();
  });
});
