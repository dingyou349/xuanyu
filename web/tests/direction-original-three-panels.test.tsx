import {chooseOpenValue,chooseSelectOption,chooseSelectValue,openSelect} from './helpers/select';
import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {act,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {AstroSiderealProgressionPanel} from "../src/direction/AstroSiderealProgressionPanel";
import {AstroTermDistributionsPanel} from "../src/direction/AstroTermDistributionsPanel";
import {AstroPlanetaryArcNativePanel} from "../src/direction/AstroPlanetaryArcNativePanel";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {DIRECTION_TECHNIQUES} from "../src/direction/directionConstants";
import {writeChartDisplay} from "../src/renderers/astroSettings/chartDisplayStore";

const native=vi.hoisted(()=>({enabled:true,invoke:vi.fn(),chart:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
  isTauri:()=>native.enabled,invokeUniversalBackendRpc:native.invoke,
  calculateChartNative:native.chart
}));
vi.mock("../src/renderers/astro/AstroWheel",()=>({AstroWheel:({chartData}:any)=>
  React.createElement('span',{'data-testid':'sidereal-native-wheel',
    'data-wheel-label':chartData?.name||''})}));

const natalObjects=[
  {id:"Sun",lon:280.111111,sign:"Capricorn",signlon:10.111111},
  {id:"Moon",lon:125.8,sign:"Leo",signlon:5.8},
  {id:"Mercury",lon:295.3},{id:"Venus",lon:268.5},{id:"Mars",lon:215.1},
  {id:"Jupiter",lon:85.0},{id:"Saturn",lon:355.0},
  {id:"Pars Fortuna",lon:200.4},{id:"North Node",lon:60.0},
  {id:"South Node",lon:240.0},{id:"Dark Moon",lon:150.0},
  {id:"Purple Clouds",lon:330.0},
  {id:"Asc",lon:100.5},{id:"MC",lon:10.0},{id:"Desc",lon:280.5},{id:"IC",lon:190.0}
];
const natal={params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",
  lat:"39n54",lon:"116e24",hsys:0},
  result:{chart:{objects:natalObjects,
    houses:natalObjects?[{id:"House1",lon:100.5},{id:"House2",lon:130.0}]:[]},
    lots:[{id:"Pars Fortuna",lon:200.4}]}};

beforeEach(()=>{
  native.enabled=true;
  native.invoke.mockReset().mockImplementation(async (_:string,args:any)=>{
    if(args.method==="term_distributions")return{
      termsVariant:args.params.termsVariant,significantAsc:args.params.asc,
      dist:[{startArc:0.0,endArc:4.21,distributor:"Jupiter",sign:"Aries",
        startDate:"2000-01-01 12:00:00",endDate:"2004-03-12 08:15:00",
        participants:["Moon"]}]};
    if(args.method==="progressions")return{
      ageDays:8766.0,zodiacal:"Sidereal",siderealAyanamsa:"lahiri",
      ayanamsaValue:23.85342,
      methods:["secondary","tertiary","minor"].map((m,i)=>({
        method:m,label:m,jd:2451570.5+i,
        progressedDate:{date:"2000-01-25",time:"02:24",timeFull:"02:24:00"},
        positions:[{id:"Sun",lon:304.2,sign:"Aquarius",signlon:4.2,speed:1.01}],
        aspectsToNatal:[{a:"Sun",b:"Moon",aspect:180,orb:0.42}]}))};
    // 契约层新形状：chart 只有 objects+aspects，宫头/本命星体在 natalChart.chart，阿拉伯点在 lots。
    if(args.method==="planetary_arc")return{
      date:"2026-10-15 12:00:00",arcSource:args.params.arcSource,
      chart:{objects:[{id:"Sun",lon:292.4567,sign:"Capricorn",signlon:22.4567},
        {id:"Moon",lon:138.1456,sign:"Leo",signlon:18.1456}],
        aspects:[{directId:"Sun",objects:[{natalId:"Mercury",aspect:0,delta:0.12}]}]},
      natalChart:{chart:{houses:[{id:"House1",lon:112.8456}],
        objects:[{id:"Sun",lon:304.2},{id:"Moon",lon:125.8}]}},
      lots:[{id:"Pars Fortuna",lon:200.4,sign:"Libra",signlon:20.4}]};
    return null;
  });
  native.chart.mockReset().mockImplementation(async()=>({result:{chart:{objects:[
    {id:"Sun",lon:304.2,sign:"Aquarius",signlon:4.2}
  ]}}}));
});

describe("界推运以上升时值表真实分配",()=>{
  it("调用原生 term_distributions 并渲染分配星/参与星/起止",async()=>{
    render(<AstroTermDistributionsPanel chart={natal}/>);
    expect(await screen.findByRole("table",{name:"界推运分配表"})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
      method:"term_distributions",params:expect.objectContaining({
        termsVariant:0,asc:100.5,lat:"39n54",lon:"116e24",
        objects:expect.arrayContaining([{id:"Moon",lon:125.8}])})});
    expect(screen.getByRole('table',{name:'界推运分配表'})).toHaveTextContent('木星');
    expect(screen.getByText("白羊")).toBeTruthy();
    expect(screen.getByText("2004-03-12 08:15:00")).toBeTruthy();
    expect(screen.getByRole('table',{name:'界推运分配表'})).toHaveTextContent('月亮');
    expect(screen.queryByText(/幼年受良好呵护/)).toBeNull();
    expect(screen.queryByText(/界运主导课题/)).toBeNull();
  });
  it("切换托勒密界表重新计算同一上升点",async()=>{
    render(<AstroTermDistributionsPanel chart={natal}/>);
    await screen.findByRole("table",{name:"界推运分配表"});
    fireEvent.click(screen.getByText('界系：埃及界'));
    fireEvent.click(screen.getByRole("radio",{name:"托勒密界·校勘本"}));
    await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",{method:"term_distributions",
        params:expect.objectContaining({termsVariant:1})}));
  });
  it("随外部全局界系变更同步计算，不沿用本命参数中的旧界系",async()=>{
    const view=render(<AstroTermDistributionsPanel chart={{...natal,params:{...natal.params,termsVariant:0}}}
      chartParams={{termsVariant:1}}/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
      {method:'term_distributions',params:expect.objectContaining({termsVariant:1})}));
    view.rerender(<AstroTermDistributionsPanel chart={{...natal,params:{...natal.params,termsVariant:0}}}
      chartParams={{termsVariant:3}}/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
      {method:'term_distributions',params:expect.objectContaining({termsVariant:3})}));
  });
  it("随外部参数自定义昼夜界表，优先于本命盘保存的旧表",async()=>{
    const oldDay=Array.from({length:12},()=>[["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]]);
    const day=Array.from({length:12},()=>[["saturn",8],["jupiter",7],["mercury",6],["venus",5],["mars",4]]);
    const night=Array.from({length:12},()=>[["mars",6],["venus",6],["mercury",6],["jupiter",6],["saturn",6]]);
    render(<AstroTermDistributionsPanel chart={{...natal,params:{...natal.params,termsVariant:4,customTermsDay:oldDay}}}
      chartParams={{termsVariant:4,customTermsDay:day,customTermsNight:night}}/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
      {method:'term_distributions',params:expect.objectContaining({termsVariant:4,customTermsDay:day,customTermsNight:night})}));
  });
  it("外部出生资料不同于已排本命盘时不发送旧上升点",()=>{
    render(<AstroTermDistributionsPanel chart={natal} chartParams={{date:'2001/01/01'}}/>);
    expect(screen.getByRole('status')).toHaveTextContent(/本命出生日期与当前星盘不一致/);
    expect(native.invoke).not.toHaveBeenCalled();
  });
  it("参与星显示紫气等中文名称",async()=>{
    native.invoke.mockResolvedValueOnce({dist:[{startArc:0,endArc:5,distributor:'Mars',sign:'Aries',
      startDate:'2000-01-01 12:00:00',endDate:'2005-01-01 12:00:00',participants:['Purple Clouds','Dark Moon']} ]});
    render(<AstroTermDistributionsPanel chart={natal}/>);
    const table=await screen.findByRole('table',{name:'界推运分配表'});
    expect(table.querySelector('[aria-label="紫气"]')).toHaveAttribute('data-full-name','紫气');
    expect(table.querySelector('[aria-label="暗月"]')).toHaveAttribute('data-full-name','暗月');
  });

  it("迦勒底界与完整请求级自定义昼夜表均真实下发",async()=>{
    localStorage.removeItem("horosa.astro.customTerms.v1");
    render(<AstroTermDistributionsPanel chart={natal}/>);
    await screen.findByRole("table",{name:"界推运分配表"});
    fireEvent.click(screen.getByText('界系：埃及界'));
    fireEvent.click(screen.getByRole("radio",{name:/迦勒底界/}));
    await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",{method:"term_distributions",
        params:expect.objectContaining({termsVariant:3})}));
    fireEvent.click(screen.getByRole("radio",{name:/自定义界表/}));
    expect(await screen.findByRole("alert")).toHaveTextContent(/自定义界表/);
    const before=native.invoke.mock.calls.length;
    const day=Array.from({length:12},()=>[
      ["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]
    ]);
    const night=Array.from({length:12},()=>[
      ["saturn",8],["jupiter",7],["mercury",6],["venus",5],["mars",4]
    ]);
    const field=screen.getByLabelText("界推运自定义界表JSON");
    fireEvent.change(field,{target:{value:JSON.stringify({day,night})}});
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      "astro_predictive_native",{method:"term_distributions",
        params:expect.objectContaining({
          termsVariant:4,customTermsDay:day,customTermsNight:night
        })}));
    expect(native.invoke.mock.calls.length).toBe(before+1);
    fireEvent.change(field,{target:{value:'{"day":[]}'}});
    expect(await screen.findByRole("alert")).toHaveTextContent(/12星座/);
    expect(native.invoke.mock.calls.length).toBe(before+1);
  });

  it("随盘自定义夜表被清空后明确下发 null，不沿用旧盘夜表",async()=>{
    const day=Array.from({length:12},()=>[
      ["jupiter",6],["venus",6],["mercury",6],["mars",6],["saturn",6]
    ]);
    const night=Array.from({length:12},()=>[
      ["saturn",8],["jupiter",7],["mercury",6],["venus",5],["mars",4]
    ]);
    const stored={...natal,params:{...natal.params,termsVariant:4,
      customTermsDay:day,customTermsNight:night}};
    render(<AstroTermDistributionsPanel chart={stored}/>);
    await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",{method:"term_distributions",
        params:expect.objectContaining({termsVariant:4,customTermsNight:night})}));
    fireEvent.change(screen.getByLabelText("界推运自定义界表JSON"),{
      target:{value:JSON.stringify({day})}
    });
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      "astro_predictive_native",{method:"term_distributions",
        params:expect.objectContaining({termsVariant:4,
          customTermsDay:day,customTermsNight:null})}));
  });
  it("本命盘缺上升点时拒绝伪造界行",()=>{
    render(<AstroTermDistributionsPanel chart={{
      params:natal.params,result:{chart:{objects:natalObjects.filter(o=>o.id!=="Asc")}}}}/>);
    expect(screen.getByText(/缺少本命上升点/)).toBeTruthy();
    expect(native.invoke).not.toHaveBeenCalled();
  });
});

describe("恒星推运为恒星制三次推运而非写死吠陀表",()=>{
  it('默认目标日期按本命时区而不是设备本地日期取值',()=>{
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T01:00:00Z'));
    try{
      const view=render(<AstroSiderealProgressionPanel chart={{...natal,params:{...natal.params,zone:'-08:00'}}}/>);
      expect(screen.getByRole('button',{name:'恒星推运目标时间'})).toHaveTextContent('2025-12-31');
      view.unmount();
    }finally{vi.useRealTimers();}
  });
  it("以 zodiacal:1 与岁差调用原生 progressions 并渲染推运位置/相位",async()=>{
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole("table",{name:"恒星制推运位置"})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
      method:"progressions",params:expect.objectContaining({
        zodiacal:1,siderealAyanamsa:"lahiri",minorVariant:"synodic",
        date:"2000/01/01",time:"12:00:00",zone:"+08:00"})});
    expect(screen.getByRole("table",{name:"恒星制推运对本命相位"})).toBeTruthy();
    expect(screen.getByText(/生效岁差 lahiri：23\.85342/)).toBeTruthy();
    expect(screen.queryByText(/计都限/)).toBeNull();
    expect(screen.queryByText(/罗睺限/)).toBeNull();
    await waitFor(()=>expect(native.chart).toHaveBeenCalledWith(
      expect.objectContaining({kind:"astrology",
        params:expect.objectContaining({zodiacal:1,siderealAyanamsa:"lahiri",
          date:"2000/01/25",time:"02:24:00"})})));
  });
  it('恒星三推运独立开放相位子集及容许度，切换只重算真实源表不重复旧盘',async()=>{
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole('table',{name:'恒星制推运对本命相位'})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',{
      method:'progressions',params:expect.objectContaining({
        aspects:[0,60,90,120,180],orb:1.5,zodiacal:1
      })});
    fireEvent.click(screen.getByLabelText('恒星推运相位90度'));
    fireEvent.click(screen.getByLabelText('恒星推运相位180度'));
    fireEvent.change(screen.getByLabelText('恒星推运相位容许度'),{
      target:{value:'0.5'}});
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      'astro_predictive_native',{method:'progressions',
      params:expect.objectContaining({
        aspects:[0,60,120],orb:0.5,zodiacal:1,siderealAyanamsa:'lahiri'
      })}));
    fireEvent.change(screen.getByLabelText('恒星推运自定义相位角'),{
      target:{value:'45,135'}});
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      'astro_predictive_native',{method:'progressions',params:expect.objectContaining({
       aspects:[0,45,60,120,135],orb:0.5,zodiacal:1
      })}));
    const sent=native.invoke.mock.calls.length;
    fireEvent.change(screen.getByLabelText('恒星推运相位容许度'),{
      target:{value:'11'}});
    expect(await screen.findByRole('alert')).toHaveTextContent(/0–10°/);
    expect(native.invoke.mock.calls.length).toBe(sent);
  });
  it("切换三次推运流派重排对应星盘",async()=>{
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    await screen.findByRole("table",{name:"恒星制推运位置"});
    const methods=screen.getByRole("radiogroup",{name:"推运流派"});
    const secondary=within(methods).getByRole("radio",{name:/二次推运/,checked:true});
    secondary.focus(); fireEvent.keyDown(secondary,{key:"ArrowRight"});
    const tertiary=within(methods).getByRole("radio",{name:/三次推运/});
    await waitFor(()=>expect(tertiary).toHaveFocus());
    expect(tertiary).toBeChecked();
    await waitFor(()=>expect(native.chart).toHaveBeenCalledWith(
      expect.objectContaining({name:expect.stringContaining("三次推运")})));
  });
  it('双盘等待真实恒星本命和选中流派，旧异步二次盘不得覆盖三次盘',async()=>{
    const pending:Array<{request:any;resolve:(v:any)=>void}>=[];
    native.chart.mockImplementation((request:any)=>new Promise(resolve=>pending.push({request,resolve})));
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole('table',{name:'恒星制推运位置'})).toBeTruthy();
    await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(2));
    const natalRequest=pending.find(p=>p.request.name==='恒星本命盘')!;
    const secondary=pending.find(p=>p.request.name.includes('二次推运'))!;
    expect(natalRequest.request).toEqual(expect.objectContaining({fullAstrology:true,
      params:expect.objectContaining({date:'2000/01/01',zodiacal:1,siderealAyanamsa:'lahiri'})}));
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    fireEvent.click(screen.getByRole('radio',{name:/三次推运/}));
    await waitFor(()=>expect(native.chart).toHaveBeenCalledTimes(3));
    const tertiary=pending.find(p=>p.request.name.includes('三次推运'))!;
    const wheel=(lon:number)=>({result:{chart:{objects:[{id:'Sun',lon}]}}});
    await act(async()=>{natalRequest.resolve(wheel(100));secondary.resolve(wheel(200));});
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    await act(async()=>{tertiary.resolve(wheel(300));});
    const svg=await screen.findByRole('img',{name:/推运双盘/});
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude','100.000000');
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','300.000000');
    expect(native.chart.mock.calls.filter(([r])=>r.name==='恒星本命盘')).toHaveLength(1);
    expect(screen.getByLabelText('手机星体位置')).toBeTruthy();
  });
  it('旧命盘岁差字段在恒星推运中回显并用于本命及推运计算',async()=>{
    const source={...natal,params:{...natal.params,zodiacal:1,options:{ayanamsa:'raman'}}};
    render(<AstroSiderealProgressionPanel chart={source}/>);
    expect(screen.getByRole('combobox',{name:'岁差制式'})).toHaveAttribute('data-value','raman');
    await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith('astro_predictive_native',
      expect.objectContaining({method:'progressions',params:expect.objectContaining({siderealAyanamsa:'raman'})})));
    await waitFor(()=>expect(native.chart).toHaveBeenCalledWith(expect.objectContaining({
      name:'恒星本命盘',params:expect.objectContaining({siderealAyanamsa:'raman'})})));
  });
  it('岁差切换立即隐藏旧双盘，较晚返回的旧本命和推运不能覆盖新盘',async()=>{
    const pending:Array<{request:any;resolve:(v:any)=>void}>=[];
    native.chart.mockImplementation((request:any)=>new Promise(resolve=>pending.push({request,resolve})));
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    await waitFor(()=>expect(pending).toHaveLength(2));
    const wheel=(lon:number)=>({result:{chart:{objects:[{id:'Sun',lon}]}}});
    await act(async()=>{pending[0].resolve(wheel(100));pending[1].resolve(wheel(200));});
    expect(await screen.findByRole('img',{name:/推运双盘/})).toBeTruthy();
    chooseSelectValue('岁差制式','raman');
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    await waitFor(()=>expect(pending.filter(p=>p.request.params.siderealAyanamsa==='raman')).toHaveLength(2));
    chooseSelectValue('岁差制式','fagan_bradley');
    await waitFor(()=>expect(pending.filter(p=>p.request.params.siderealAyanamsa==='fagan_bradley')).toHaveLength(2));
    const latest=pending.filter(p=>p.request.params.siderealAyanamsa==='fagan_bradley');
    const stale=pending.filter(p=>p.request.params.siderealAyanamsa==='raman');
    const resolvePair=(pair:typeof pending,natalLon:number,progressedLon:number)=>{
      pair.find(p=>p.request.name==='恒星本命盘')!.resolve(wheel(natalLon));
      pair.find(p=>p.request.name!=='恒星本命盘')!.resolve(wheel(progressedLon));
    };
    await act(async()=>{resolvePair(latest,110,210);});
    const svg=await screen.findByRole('img',{name:/推运双盘/});
    await act(async()=>{resolvePair(stale,120,220);});
    expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')).toHaveAttribute('data-longitude','110.000000');
    expect(svg.querySelector('[data-chart="推运"][data-body="Sun"]')).toHaveAttribute('data-longitude','210.000000');
  });
  it('恒星本命排盘失败时不展示单盘，允许重试真实双盘',async()=>{
    native.chart.mockImplementation(async(request:any)=>{
      if(request.name==='恒星本命盘')throw new Error('本命排盘失败');
      return {result:{chart:{objects:[{id:'Sun',lon:200}]}}};
    });
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/恒星本命盘计算失败/);
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    native.chart.mockImplementation(async()=>({result:{chart:{objects:[{id:'Sun',lon:100}]}}}));
    fireEvent.click(screen.getByRole('button',{name:'重试排盘'}));
    expect(await screen.findByRole('img',{name:/推运双盘/})).toBeTruthy();
  });
  it('推运盘失败时可重试，完整星盘返回后才显示双圈',async()=>{
    native.chart.mockImplementation(async(request:any)=>{
      if(request.name!=='恒星本命盘')throw new Error('推运盘暂不可用');
      return {result:{chart:{objects:[{id:'Sun',lon:100}]}}};
    });
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/恒星推运盘计算失败/);
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    native.chart.mockImplementation(async()=>({result:{chart:{objects:[{id:'Sun',lon:200}]}}}));
    fireEvent.click(screen.getByRole('button',{name:'重试排盘'}));
    expect(await screen.findByRole('img',{name:/推运双盘/})).toBeTruthy();
  });
  it('推运结果为空或缺少流派时显示错误并可重试',async()=>{
    native.invoke.mockResolvedValueOnce({methods:[]});
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent(/推运结果不完整/);
    expect(screen.queryByRole('img',{name:/推运双盘/})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:'重试排盘'}));
    expect(await screen.findByRole('img',{name:/推运双盘/})).toBeTruthy();
  });
  it('共享显示设置即时控制双盘度数，无需重新排盘',async()=>{
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    const svg=await screen.findByRole('img',{name:/推运双盘/});
    expect(svg.querySelectorAll('[data-point-position]').length).toBeGreaterThan(0);
    const count=native.chart.mock.calls.length;
    act(()=>writeChartDisplay([1,2,16,32,128,256]));
    expect(svg.querySelectorAll('[data-point-position]')).toHaveLength(0);
    expect(native.chart).toHaveBeenCalledTimes(count);
    act(()=>writeChartDisplay([1,2,16,32,128,8192,256]));
    expect(svg.querySelectorAll('[data-point-position]').length).toBeGreaterThan(0);
    expect(native.chart).toHaveBeenCalledTimes(count);
  });
  it('切换出生资料时立即隐藏旧结果，旧推运请求晚回不能覆盖新资料',async()=>{
    const pending:Array<{params:any;resolve:(v:any)=>void}>=[];
    native.invoke.mockImplementation((_:string,{params}:any)=>new Promise(resolve=>pending.push({params,resolve})));
    const view=render(<AstroSiderealProgressionPanel chart={natal}/>);
    await waitFor(()=>expect(pending).toHaveLength(1));
    const second={...natal,params:{...natal.params,date:'2001/01/01',lat:'30n00',lon:'120e00'}};
    view.rerender(<AstroSiderealProgressionPanel chart={second}/>);
    await waitFor(()=>expect(pending).toHaveLength(2));
    expect(screen.queryByRole('table',{name:'恒星制推运位置'})).toBeNull();
    const response=(date:string,lon:number)=>({ageDays:1,zodiacal:'Sidereal',methods:['secondary','tertiary','minor'].map(method=>({
      method,label:method,jd:1,progressedDate:{date,time:'12:00:00'},
      positions:[{id:'Sun',lon,sign:'Aries',signlon:lon%30}],aspectsToNatal:[]}))});
    await act(async()=>{pending[1].resolve(response('2001-02-01',111));});
    expect(await screen.findByText('2001-02-01 12:00:00')).toBeTruthy();
    await act(async()=>{pending[0].resolve(response('2000-02-01',222));});
    expect(screen.getByText('2001-02-01 12:00:00')).toBeTruthy();
    expect(screen.queryByText('2000-02-01 12:00:00')).toBeNull();
  });
  it('恒星推运覆盖47岁差制与自定义 SIDM_USER，并拒绝不完整自定义',async()=>{
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    await screen.findByRole('table',{name:'恒星制推运位置'});
    openSelect('岁差制式');
    expect(screen.getAllByRole('option')).toHaveLength(48);
    const before=native.invoke.mock.calls.length;
    chooseOpenValue('user');
    expect(await screen.findByRole('alert')).toHaveTextContent(/参考历元/);
    expect(native.invoke.mock.calls.length).toBe(before);
    fireEvent.change(screen.getByLabelText('恒星推运自定义岁差参考历元JD'),{
      target:{value:'2451545'}});
    fireEvent.change(screen.getByLabelText('恒星推运自定义岁差基准角度'),{
      target:{value:'24.125'}});
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      'astro_predictive_native',{method:'progressions',params:expect.objectContaining({
        zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:24.125
      })}));
    expect(native.invoke.mock.calls.length).toBe(before+1);
  });
  it('错误沿用前一出生盘的经纬度或出生时间时阻止发起恒星推运',()=>{
    render(<AstroSiderealProgressionPanel chart={natal}
      chartParams={{date:'2000/02/01',time:'12:00:00',zone:'+08:00',
        lat:'39n54',lon:'116e24',hsys:0}}/>);
    expect(screen.getByRole('status')).toHaveTextContent(/本命出生日期与当前星盘不一致/);
    expect(native.invoke).not.toHaveBeenCalled();
    expect(native.chart).not.toHaveBeenCalled();
  });
  it('本命经纬度缺失时不允许推运请求使用默认城市坐标',()=>{
    const incomplete={...natal,params:{...natal.params,lat:undefined}};
    render(<AstroSiderealProgressionPanel chart={incomplete}/>);
    expect(screen.getByRole('status')).toHaveTextContent(/缺少真实本命/);
    expect(native.invoke).not.toHaveBeenCalled();
  });
  it("网页环境同样请求真实瑞士星历，不捏造推运",async()=>{
    native.enabled=false;
    render(<AstroSiderealProgressionPanel chart={natal}/>);
    expect(await screen.findByRole("table",{name:"恒星制推运位置"})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
      expect.objectContaining({method:"progressions"}));
  });
});

describe("行星弧以弧源次限位移真实旋转全盘",()=>{
  it("默认月亮弧调用 planetary_arc 并渲染相位表与旋转角",async()=>{
    render(<AstroPlanetaryArcNativePanel chart={natal}/>);
    expect(await screen.findByRole("table",{name:"行星弧向运对本命相位"})).toBeTruthy();
    expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
      method:"planetary_arc",params:expect.objectContaining({
        arcSource:"Moon",asporb:1,nodeRetrograde:false,
        natalObjects:expect.arrayContaining([{id:"Moon",lon:125.8}]),
        natalCusps:expect.arrayContaining([{id:"House1",lon:100.5}]),
        datetime:expect.stringMatching(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)})});
    expect(screen.getByText(/统一旋转 \+12\.3456°/)).toBeTruthy();
    const aspect=screen.getByRole('table',{name:'行星弧向运对本命相位'}).querySelector('tbody tr');
    expect(aspect).toHaveTextContent(/太阳.*合.*水星.*0\.120/);
    expect(screen.queryByText(/13\.18° \/ 年/)).toBeNull();
    expect(screen.queryByText(/心智开朗/)).toBeNull();
  });
  it("真实31点、12宫头、33阿拉伯点完整呈现而不是只用本命mock的截断列表",async()=>{
    const all=Array.from({length:31},(_,i)=>({
      id:i===0?"Sun":i===1?"Moon":i===30?"MC":`P_${i}`,
      lon:(i*9.9)%360,sign:"Aries",signlon:(i*9.9)%30
    }));
    const cusps=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
    const lots=Array.from({length:33},(_,i)=>({
      id:`Part${i+1}`,lon:(i*7.3)%360,natalLon:(i*7.3+10)%360,
      sign:"Aries",signlon:i%30
    }));
    native.invoke.mockImplementationOnce(async()=>({
      date:"2026-10-15 12:00:00",arcSource:"Moon",
      chart:{objects:all,
        aspects:Array.from({length:31},(_,i)=>({directId:all[i].id,objects:[]}))},
      natalChart:{chart:{houses:cusps,objects:all}},
      lots
    }));
    render(<AstroPlanetaryArcNativePanel chart={natal}/>);
    expect(await screen.findByText(/星体与特殊点 31 项、本命宫头 12 项、阿拉伯点 33 项/)).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox",{name:"显示行星弧12宫头"}));
    expect(screen.getByRole("table",{name:"行星弧十二宫头"}).querySelectorAll("tbody tr")).toHaveLength(12);
    fireEvent.click(screen.getByRole("checkbox",{name:"显示行星弧阿拉伯点"}));
    expect(screen.getByRole("table",{name:"行星弧阿拉伯点目录"}).querySelectorAll("tbody tr")).toHaveLength(33);
  });
  it("目标时区可编辑且相位容许度使用参考档位",async()=>{
    render(<AstroPlanetaryArcNativePanel chart={natal}/>);
    await screen.findByRole("table",{name:"行星弧向运对本命相位"});
    fireEvent.click(screen.getByRole("button",{name:"行星弧时间选择"}));
    chooseSelectOption("时区","-07:00");
    fireEvent.keyDown(screen.getByRole("dialog",{name:"行星弧时间编辑器"}),{key:"Escape"});
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      "astro_predictive_native",{method:"planetary_arc",
        params:expect.objectContaining({dirZone:"-07:00"})}));
    chooseSelectValue("相位容许度","5");
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
      "astro_predictive_native",{method:"planetary_arc",
        params:expect.objectContaining({asporb:5})}));
  });
  it("无效目标时区阻止计算",()=>{
    render(<AstroPlanetaryArcNativePanel chart={natal} chartParams={{...natal.params,dirZone:"invalid"}}/>);
    expect(screen.getByRole("alert")).toHaveTextContent(/目标时区/);
    expect(native.invoke).not.toHaveBeenCalled();
  });
  it("切换弧源为木星并打开交点逆旋重新请求",async()=>{
    render(<AstroPlanetaryArcNativePanel chart={natal}/>);
    await screen.findByRole("table",{name:"行星弧向运对本命相位"});
    chooseSelectValue("弧源天体","Jupiter");
    chooseSelectValue("交点逆旋","true");
    fireEvent.click(screen.getByRole("button",{name:"确定"}));
    await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
      "astro_predictive_native",{method:"planetary_arc",
        params:expect.objectContaining({arcSource:"Jupiter",nodeRetrograde:true})}));
  });
});

describe("星运技法导航项数量",()=>{
 it("桌面恒星推运入口使用参考端双盘工作区",async()=>{
  vi.stubGlobal("matchMedia",(query:string)=>({media:query,matches:query.includes("min-width: 1024px"),addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
  try{
   render(<AstroDirectBoard chart={natal}/>);
   fireEvent.click(screen.getAllByTitle("恒星黄道与二十七宿向运")[0]);
   expect(await screen.findByLabelText("恒星推运面板")).toBeTruthy();
  }finally{vi.unstubAllGlobals();}
 });
 it("工具条与提示按实际注册页签动态显示，不再使用过期的25/26项",()=>{
  render(<AstroDirectBoard chart={natal}/>);
  const total=DIRECTION_TECHNIQUES.length;
  expect(total).toBe(33);
  expect(DIRECTION_TECHNIQUES.map(item=>item.key)).toEqual(expect.arrayContaining(['neroman','bezzafigure','jayprofection','michon','timelords']));
  fireEvent.click(screen.getByRole("button",{name:"更多星运技法"}));
  expect(screen.getByRole("heading",{name:`全部星运推运技法 (${total})`})).toBeInTheDocument();
 });
});

describe("三个星运页签已接原生面板",()=>{
  it.each([
    ["恒星黄道与二十七宿向运","恒星推运面板"],
    ["界分主星与分配星流年","界推运"],
    ["各大行星象征度数弧推进","行星弧向运"],
  ])("%s → %s",async(desc,label)=>{
    vi.stubGlobal("matchMedia",(query:string)=>({media:query,matches:query.includes("min-width: 1024px"),addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
    try{
      render(<AstroDirectBoard chart={natal}/>);
      fireEvent.click(screen.getAllByTitle(desc)[0]);
      expect(await screen.findByLabelText(label, label === "界推运" ? {selector: ".direction-distributions"} : {})).toBeTruthy();
    }finally{vi.unstubAllGlobals();}
  });
});
