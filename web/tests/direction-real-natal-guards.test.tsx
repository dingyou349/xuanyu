import React from "react";
import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,cleanup,waitFor} from "@testing-library/react";
import {TestDirectionBoard as AstroDirectBoard} from './support/directionRadixFixture';
import {AstroPrenatalSyzygyOriginalPanel,AstroExtraReturnsOriginalPanel}
 from "../src/direction/AstroPredictiveOriginalPanels";
import {PrimaryDirChartPanel} from "../src/direction/AstroPrimarySkyOriginalPanels";
import {invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import {openSelect} from './helpers/select';
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(),calculateChartNative:vi.fn()
}));
const good={
 kind:"astrology",params:{date:"2000/01/01",time:"00:00:00",zone:"+00:00",
  lat:0,lon:0,hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"},
 result:{chart:{objects:[{id:"Sun",lon:0},{id:"Moon",lon:90}]}}
};
const deficient={
 ...good,params:{date:"2000/01/01",time:"00:00:00",zone:"+08:00"}
};
beforeEach(()=>{vi.mocked(invokeUniversalBackendRpc).mockReset()});
afterEach(()=>{cleanup();vi.clearAllMocks()});
describe("Windows 占星星运：全部推运不可使用假出生地与空壳本命",()=>{
 it("产前朔望、行星回归和主限天球缺原生经纬度时均拒绝虚假后端推运",()=>{
  render(<>
    <AstroPrenatalSyzygyOriginalPanel chart={deficient} chartParams={{
       date:"2000/01/01",time:"00:00:00",zone:"+08:00",lat:"0n00",lon:"0e00"}}/>
    <AstroExtraReturnsOriginalPanel chart={deficient}/>
    <PrimaryDirChartPanel chart={deficient}/>
   </>);
  expect(screen.getAllByRole("status").length).toBeGreaterThanOrEqual(3);
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("无真实出生时区且查询覆盖UTC0，也不能从默认值获得原生结果",()=>{
  const unzoned={...good,params:{date:"2000/01/01",time:"00:00:00",lat:0,lon:0}};
  render(<>
    <AstroPrenatalSyzygyOriginalPanel chart={unzoned} chartParams={{zone:"+00:00"}}/>
    <PrimaryDirChartPanel chart={unzoned}/>
   </>);
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it.each([["Tropical","0"],["Sidereal","1"]])("编辑文字黄道模式 %s 的命盘时保留实际选项",(name,code)=>{
  const chart={...good,params:{...good.params,zodiacal:name},
   result:{...good.result,params:{zodiacal:name}}};
  render(<AstroDirectBoard chart={chart}/>);
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole('button',{name:'设定本命基准'}));
  expect(screen.getByRole('combobox',{name:'星运黄道模式'})).toHaveAttribute('data-value',code);
  if(code==='1')expect(screen.getByRole('combobox',{name:'星运岁差制'})).toHaveAttribute('data-value','true_citra');
 });
 it("星运本命编辑继承全25分宫制与恒星岁差；切换真实本命清除前一盘参数",async()=>{
  const {rerender}=render(<AstroDirectBoard chart={good}/>);
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole("button",{name:/设定本命基准/}));
  const house=openSelect('星运分宫制');
  expect(screen.getAllByRole('option')).toHaveLength(25);
  expect(house).toHaveAttribute('data-value','24');
  fireEvent.keyDown(house,{key:'Escape'});
  expect(screen.getByRole('combobox',{name:'星运黄道模式'})).toHaveAttribute('data-value','1');
  expect(screen.getByRole('combobox',{name:'星运岁差制'})).toHaveAttribute('data-value','true_citra');
  fireEvent.click(screen.getByRole("button",{name:"重排并保存基准盘"}));
  rerender(<AstroDirectBoard chart={{
   ...good,params:{date:"1999/08/19",time:"12:31:00",zone:"-07:00",
     lat:"34n03",lon:"118w15",hsys:3,zodiacal:0}
  }}/>);
  await waitFor(()=>expect(screen.queryByLabelText('星运黄道模式')).toBeNull());
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole("button",{name:/设定本命基准/}));
  expect((document.querySelector('.pd-modal-dialog input[type=date]') as HTMLInputElement).value).toBe('1999-08-19');
  expect(screen.getByDisplayValue('-07:00')).toBeTruthy();
  expect(screen.getByRole('combobox',{name:'星运黄道模式'})).toHaveAttribute('data-value','0');
 });
});
