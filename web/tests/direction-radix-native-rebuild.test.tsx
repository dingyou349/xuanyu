import React from "react";
import {act,cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {NativeDirectionBoard as AstroDirectBoard} from './support/nativeDirectionHarness';
import {TestDirectionBoard} from './support/directionRadixFixture';
import {calculateChartNative,isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
import {primaryNatalKey} from '../src/direction/primaryEventSelection';
import {__resetReturnSettingsSession} from '../src/renderers/astroSettings/returnSettingsSession';
import {chooseSelectValue} from './helpers/select';

vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn()
}));
vi.mock("../src/direction/AstroSolarLunarReturnOriginalPanel",()=>({
 AstroSolarLunarReturnOriginalPanel:({chart,chartParams}:any)=>
   React.createElement("div",{"data-testid":"return-probe",
     "data-date":chart?.params?.date||"",
     "data-planet":chart?.result?.chart?.objects?.[0]?.lon||0,
     "data-house":String(chartParams?.hsys??""),
     "data-zodiac":String(chartParams?.zodiacal??""),
     "data-ayanamsa":chartParams?.siderealAyanamsa||"",
     "data-t0":String(chartParams?.userAyanT0??''),
     "data-deg":String(chartParams?.userAyanDeg??''),
     "data-key":chartParams?.pdTimeKey||""},"返照所用已验证本命基准")
}));
const natal=(date="1990/02/28",lon=100)=>({
 kind:"astrology",name:"真实测试盘",
 params:{date,time:"23:31:00",zone:"+08:00",lat:0,lon:0,gender:'male',
  hsys:24,zodiacal:1,siderealAyanamsa:"true_citra",pdTimeKey:"Naibod",
  options:{solarReturnVariant:"precise",returnLatitudeMode:"ecliptic"}},
 result:{chart:{objects:[{id:"Sun",lon},{id:"Moon",lon:180}]}}
});
async function open(){
 fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
 await waitFor(()=>expect(screen.getByRole('button',{name:'设定本命基准'})).toBeEnabled());
 fireEvent.click(screen.getByRole("button",{name:/设定本命基准/}));
}
async function chooseReturn(){
 fireEvent.click(screen.getAllByTitle("太阳重返本命黄经返照盘")[0]);
 return screen.findByTestId("return-probe");
}
beforeEach(()=>{
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({});
 vi.mocked(calculateChartNative).mockReset();
 __resetReturnSettingsSession();
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("星运本命修改必须真正原生重排，28技法禁止旧盘与新参数混用",()=>{
 it.each([['Tropical',0],['Sidereal',1]] as const)('保存盘黄道 %s 可回显、传递技法并用于重排',async(name,code)=>{
  const saved=natal();
  (saved.params as any).zodiacal=name;
  vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);
  expect((await chooseReturn()).getAttribute('data-zodiac')).toBe(String(code));
  vi.mocked(calculateChartNative).mockClear();
  await open();
  expect(screen.getByRole('combobox',{name:'星运黄道模式'})).toHaveAttribute('data-value',String(code));
  if(code===1)expect(screen.getByRole('combobox',{name:'星运岁差制'})).toHaveAttribute('data-value','true_citra');
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({zodiacal:code,siderealAyanamsa:'true_citra'})
  })));
 });
 it('公元前本命以纪元还原为有符号日期，原样重排',async()=>{
  const saved=natal('0300/04/09');
  Object.assign(saved.params,{ad:-1,birth:'-0300-04-09 23:31:00'});
  vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);
  await open();
  const date=document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement;
  expect(date.value).toBe('-0300-04-09');
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({date:'-300/04/09',ad:-1,birth:'-300-04-09 23:31:00',
    options:expect.objectContaining({date:'-300/04/09',ad:-1})})})));
 });
 it('带正号的旧公元前年份在编辑器中恢复为负年份',async()=>{
  const saved=natal('+0300/04/09');
  Object.assign(saved.params,{ad:-1,birth:'+0300-04-09 23:31:00'});
  vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);
  await open();
  expect((screen.getByLabelText('星运出生日期') as HTMLInputElement).value).toBe('-0300-04-09');
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({date:'-300/04/09',ad:-1})})));
 });
 it('从公元前改到公元后时重排使用新纪元，不沿用旧纪元',async()=>{
  const saved=natal('0300/04/09');
  Object.assign(saved.params,{ad:-1,birth:'-0300-04-09 23:31:00'});
  Object.assign(saved.params.options,{ad:-1});
  vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);
  await open();
  const date=document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement;
  fireEvent.change(date,{target:{value:'1990-02-28'}});
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({date:'1990/02/28',ad:1,birth:'1990-02-28 23:31:00',
    options:expect.objectContaining({date:'1990/02/28',ad:1})})})));
 });
 it('现代日期可切换为历史日期输入并重排儒略历闰日',async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue(natal());
  render(<AstroDirectBoard chart={natal()}/>);
  await open();
  fireEvent.click(screen.getByRole('button',{name:'输入历史日期'}));
  const date=document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement;
  fireEvent.change(date,{target:{value:'1500-02-29'}});
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({date:'1500/02/29',ad:1,birth:'1500-02-29 23:31:00',
    options:expect.objectContaining({date:'1500/02/29',ad:1})})})));
 });
 it('历法切换前的 1582 年日期采用历史日期输入，切换缺失日不允许排盘',async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue(natal('1582/10/04'));
  render(<AstroDirectBoard chart={natal('1582/10/04')}/>);
  await open();
  vi.mocked(calculateChartNative).mockClear();
  const date=document.querySelector('.pd-modal-dialog .orb-input-group input') as HTMLInputElement;
  expect(date.type).toBe('text');
  expect(date.value).toBe('1582-10-04');
  fireEvent.change(date,{target:{value:'1582-10-10'}});
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  expect(within(document.querySelector('.pd-modal-dialog') as HTMLElement).getByRole('alert')).toHaveTextContent('请输入完整有效的出生日期');
  expect(calculateChartNative).not.toHaveBeenCalled();
 });
 it('当前公元档案不会误用同一年月日的公元前本命盘',async()=>{
  const bce=natal('0300/04/09');
  Object.assign(bce.params,{ad:-1,gender:'male'});
  const profile={id:'ce',name:'公元档案',gender:'male' as const,date:'0300-04-09',time:'23:31:00',
   zone:'+08:00',latitude:0,longitude:0,createdAt:1,updatedAt:1};
  vi.mocked(calculateChartNative).mockResolvedValue(natal('0300/04/09',120));
  render(<AstroDirectBoard chart={bce} activeProfile={profile}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({date:'300-04-09',birth:'300-04-09 23:31:00'})})));
 });
 it('基准盘重排以顶层随盘参数为准，不被旧的嵌套选项覆盖',async()=>{
  const saved=natal();
  Object.assign(saved.params,{termsVariant:3,triplicity:'Ptolemaic',antisciaOrb:3});
  Object.assign(saved.params.options,{termsVariant:1,triplicity:'Dorothean',antisciaOrb:0.5});
  vi.mocked(calculateChartNative).mockResolvedValue(saved);
  render(<AstroDirectBoard chart={saved}/>);
  await open();
  vi.mocked(calculateChartNative).mockClear();
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(1));
  const params=vi.mocked(calculateChartNative).mock.calls[0][0].params;
  expect(params).toMatchObject({termsVariant:3,triplicity:'Ptolemaic',antisciaOrb:3,
   options:{termsVariant:3,triplicity:'Ptolemaic',antisciaOrb:3}});
 });
 it('基准重排使用本次在星运中修改的返照设置，而非旧档案选项',async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue(natal());
  render(<AstroDirectBoard chart={natal()}/>);
  await waitFor(()=>expect(screen.queryByText('正在计算本命盘，请稍候')).toBeNull());
  vi.mocked(calculateChartNative).mockClear();
  fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
  fireEvent.click(screen.getByRole('button',{name:'显示与样式'}));
  fireEvent.click(screen.getByRole('radio',{name:'希腊式（月定上升）'}));
  fireEvent.click(screen.getByRole('button',{name:'关闭抽屉'}));
  await open();
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   params:expect.objectContaining({solarReturnVariant:'hellenistic',options:expect.objectContaining({solarReturnVariant:'hellenistic'})})
  })));
 });
 it("草稿编辑期间沿用当前盘；提交后等待新盘并整体切换",async()=>{
  let finish:(result:any)=>void=()=>{};
  vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockImplementation(()=>new Promise(r=>{finish=r}));
  render(<AstroDirectBoard chart={natal()}/>);
  const probe=await chooseReturn();
  vi.mocked(calculateChartNative).mockClear();
  expect(probe.getAttribute("data-date")).toBe("1990/02/28");
  expect(probe.getAttribute("data-planet")).toBe("100");
  await open();
  const date=document.querySelector(".pd-modal-dialog input[type=date]") as HTMLInputElement;
  fireEvent.change(date,{target:{value:"1992-03-05"}});
  chooseSelectValue('星运分宫制','3');
  chooseSelectValue('星运黄道模式','0');
  expect(probe.getAttribute("data-date")).toBe("1990/02/28");
  expect(probe.getAttribute("data-house")).toBe("24");
  fireEvent.click(screen.getByRole("button",{name:"重排并保存基准盘"}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(1));
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   kind:"astrology",params:expect.objectContaining({
    date:"1992/03/05",birth:"1992-03-05 23:31:00",hsys:3,zodiacal:0,lat:"0",lon:"0",
    siderealAyanamsa:"true_citra",pdTimeKey:"Naibod",
    options:expect.objectContaining({birth:"1992-03-05 23:31:00",hsys:3,zodiacal:0,pdTimeKey:"Naibod"})
   })
  }));
  expect(screen.queryByTestId('return-probe')).toBeNull();
  await act(async()=>finish(natal("1992/03/05",180)));
  await waitFor(()=>expect(screen.getByTestId('return-probe').getAttribute("data-planet")).toBe("180"));
  // Native returned natal is authoritative; payload is kept exactly, never copied from draft.
  expect(screen.getByTestId('return-probe').getAttribute("data-date")).toBe("1992/03/05");
  expect(screen.getByTestId('return-probe').getAttribute("data-house")).toBe("24");
  expect(screen.queryByRole("button",{name:"重排并保存基准盘"})).toBeNull();
 });
 it('星运自定义岁差必须录入参考历元 JD 和岁差角后才允许原生重排',async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue(natal());
  render(<AstroDirectBoard chart={natal()}/>);
  await open();
  vi.mocked(calculateChartNative).mockClear();
  chooseSelectValue('星运岁差制','user');
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  expect(within(document.querySelector('.pd-modal-dialog') as HTMLElement).getByRole('alert').textContent).toMatch(/参考历元/);
  expect(calculateChartNative).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('星运自定义岁差参考历元JD'),{
    target:{value:'2451545'}});
  fireEvent.change(screen.getByLabelText('星运自定义岁差基准角度'),{
    target:{value:'23.75'}});
  fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(
    expect.objectContaining({params:expect.objectContaining({
      zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.75,
      options:expect.objectContaining({userAyanT0:2451545,userAyanDeg:23.75})
    })})));
 });
 it('编辑器提供标准对话框，选择草稿不会提前重排',async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue(natal());
  render(<AstroDirectBoard chart={natal()}/>);
  await open();
  const dialog=screen.getByRole('dialog',{name:'设定星运本命基准盘'});
  expect(dialog).toHaveAttribute('data-slot','dialog-popup');
  vi.mocked(calculateChartNative).mockClear();
  chooseSelectValue('星运分宫制','3');
  expect(screen.getByRole('combobox',{name:'星运分宫制'})).toHaveAttribute('data-value','3');
  expect(calculateChartNative).not.toHaveBeenCalled();
 });
 it("网页端修改本命同样走 calculateChartNative 真实重排，不直接替换参数",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockResolvedValue(natal("1997/01/12",111));
  render(<AstroDirectBoard chart={natal()}/>);
  await chooseReturn();
  vi.mocked(calculateChartNative).mockClear();
  await open();
  fireEvent.change(document.querySelector(".pd-modal-dialog input[type=date]")!,{target:{value:"1997-01-12"}});
  fireEvent.click(screen.getByRole("button",{name:"重排并保存基准盘"}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledWith(
   expect.objectContaining({kind:"astrology",params:expect.objectContaining({
    date:"1997/01/12"})})));
  await waitFor(()=>expect(screen.getByTestId("return-probe").getAttribute("data-date"))
   .toBe("1997/01/12"));
 });
 it("原生返回失败或空壳盘时禁用旧本命，不泄露修改草稿",async()=>{
  vi.mocked(calculateChartNative).mockResolvedValueOnce(natal()).mockResolvedValue({result:{chart:{objects:[]}}});
  render(<AstroDirectBoard chart={natal()}/>);
  await chooseReturn();
  await open();
  fireEvent.click(screen.getByRole("button",{name:"重排并保存基准盘"}));
  expect((await within(document.querySelector('.pd-modal-dialog') as HTMLElement).findByRole("alert")).textContent).toContain("没有返回真实星体");
  expect(screen.queryByTestId('return-probe')).toBeNull();
 });
 it('自定义岁差或界表改变必须使28个星运面板丢弃旧盘状态，旧事件不能复用',async()=>{
  const old=natal();
  const newer=natal();
  old.params.siderealAyanamsa='user';
  (old.params as any).userAyanT0=2451545;
  (old.params as any).userAyanDeg=20;
  newer.params.siderealAyanamsa='user';
  (newer.params as any).userAyanT0=2451545;
  (newer.params as any).userAyanDeg=24;
  expect(primaryNatalKey(old.params)).not.toBe(primaryNatalKey(newer.params));
  const view=render(<TestDirectionBoard chart={old}/>);
  const first=await chooseReturn();
  expect(first.getAttribute('data-deg')).toBe('20');
  view.rerender(<TestDirectionBoard chart={newer}/>);
  const second=screen.getByTestId('return-probe');
  expect(second.getAttribute('data-deg')).toBe('24');
  expect(second).not.toBe(first);
  expect(primaryNatalKey({...old.params,customTermsDay:[[1]]}))
    .not.toBe(primaryNatalKey({...old.params,customTermsDay:[[2]]}));
 });
 it("旧档案的异步计算完成后，不能覆盖已经切换的新档案",async()=>{
  let finish:(result:any)=>void=()=>{};
  const initial=natal();
  const next=natal("1999/09/09",275);
  vi.mocked(calculateChartNative).mockResolvedValueOnce(initial)
   .mockImplementationOnce(()=>new Promise(r=>{finish=r})).mockResolvedValueOnce(next);
  const view=render(<AstroDirectBoard chart={initial}/>);
  await chooseReturn();
  vi.mocked(calculateChartNative).mockClear();
  await open();
  fireEvent.click(screen.getByRole("button",{name:"重排并保存基准盘"}));
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalled());
  view.rerender(<AstroDirectBoard chart={next}/>);
  await waitFor(()=>expect(screen.getByTestId('return-probe').getAttribute("data-date")).toBe("1999/09/09"));
  await act(async()=>finish(natal("2011/01/01",40)));
  expect(screen.getByTestId('return-probe').getAttribute("data-planet")).toBe("275");
 });
});
