import {chooseSelectValue} from './helpers/select';
import {returnViewValue,returnViewOption,queryReturnViewOption,waitForReturnView,changeReturnView,returnViewOptionsCount} from './helpers/returnV3132';
import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {AstroReturnComparisonWheel,referenceDoubleWheelGeometry} from "../src/direction/AstroReturnComparisonWheel";
import {AstroSolarLunarReturnOriginalPanel} from "../src/direction/AstroSolarLunarReturnOriginalPanel";
import {calculateChartNative,invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(),calculateChartNative:vi.fn()
}));
vi.mock("../src/renderers/AstroWheel",()=>({
 AstroWheel:({chartData}:any)=>React.createElement("div",{
  "data-testid":"single-natal-return-wheel",
  "data-date":chartData?.params?.date??chartData?.result?.params?.date??""
 },"真实单盘")
}));
const houses=Array.from({length:12},(_,i)=>({
 id:`House${i+1}`,lon:(40+i*30)%360
}));
const natal={name:"本命",params:{date:"1990/02/28",time:"23:31:00",zone:"+08:00",
 lat:0,lon:0,hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"},
 result:{chart:{objects:[{id:"Sun",lon:350,house:"House11"},{id:"Moon",lon:0},
  {id:"Mercury",lon:23}],houses}}};
const returned={result:{chart:{objects:[{id:"Sun",lon:11.234567,house:"House12"},
 {id:"Moon",lon:350},{id:"Mars",lon:112}],houses:houses.map(h=>({...h,lon:(h.lon+16)%360}))}}};
// 契约层 solar_lunar_return 回包：{date,pos,chart,dirParams,lots,dirChart[,secLuneReturn]}，
// 返照盘就是 dirChart.chart（不再经 calculateChartNative 本地重排）。
const panelReturn=(o:Record<string,any>={})=>{
 const date=String(o.date??"2026-10-14 13:00:00");
 const [d,t]=date.split(" ");
 const side=(sunLon:number,stamp:string)=>({
  date:stamp,pos:{lat:0,lon:0},chart:{objects:[{id:"Sun",lon:sunLon}],aspects:[]},
  lots:[],dirChart:{params:{},chart:{objects:[
   {id:"Sun",lon:sunLon},{id:"Moon",lon:10},{id:"Mars",lon:112}],houses},lots:[],aspects:{}}
 });
 const main=side(o.sunLon??350,date);
 return {
  ...main,
  dirParams:{date:d,time:t,zone:o.zone??"+08:00"},
  ...(o.second?{secLuneReturn:side(o.secondSun??205,"2026-10-29 01:30:00")}:{})
 };
};
const key="horosa.direction.settings.v1";
beforeEach(()=>{
 localStorage.clear();
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(panelReturn());
 vi.mocked(calculateChartNative).mockResolvedValue(returned);
});
afterEach(()=>{cleanup();vi.clearAllMocks();localStorage.clear();});

describe("返照双盘：原版内外圈与五页签使用真实星体",()=>{
 it("参考黄道带按显示选项绘制守护星、三分主星及昼夜顺序",()=>{
  const day={chart:{objects:[{id:'Sun',lon:0}],houses,isDiurnal:true}};
  const night={chart:{objects:[{id:'Sun',lon:0}],houses,isDiurnal:false}};
  const flags=[1,2,16,32,128,8192,256];
  const {rerender}=render(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={flags}/>);
  const aries=()=>screen.getByRole('img').querySelector('[data-reference-zodiac="Aries"]')!;
  const labels=()=>Array.from(aries().querySelectorAll('text')).map(t=>t.textContent);
  expect(screen.getByRole('img').querySelectorAll('[data-reference-zodiac]')).toHaveLength(12);
  expect(labels()).toEqual(['a']);
  const glyph=aries().querySelector('text')!;
  const scale=224/383,radius=224-19*scale,angle=(180-(15-40))*Math.PI/180;
  expect(Number(glyph.getAttribute('x'))).toBeCloseTo(240+Math.cos(angle)*radius);
  expect(Number(glyph.getAttribute('y'))).toBeCloseTo(240+Math.sin(angle)*radius);
  expect(glyph.getAttribute('font-size')).toBe(String(24*scale));
  expect(glyph.getAttribute('transform')).toMatch(/^rotate\(-65 /);
  rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[...flags,512]} showPointDegrees={false}/>);
  expect(labels()).toEqual(['E','a','A']);
  rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[...flags,8]}/>);
  expect(labels()).toEqual(['a','','A','F','G']);
  rerender(<AstroReturnComparisonWheel natal={night} returned={day} returnInside={false} referenceLayout chartFlags={[...flags,8]}/>);
  expect(labels()).toEqual(['a','','F','A','G']);
  rerender(<AstroReturnComparisonWheel natal={day} returned={day} referenceLayout chartFlags={[1,2,8,512]}/>);
  expect(labels()).toEqual(['E','a','A','','A','F','G']);
  expect(Array.from(aries().querySelectorAll('text')).map(t=>t.getAttribute('fill'))).toEqual([
   'var(--theme-deg-text, #F1EDE3)','#ff6f58','var(--theme-deg-text, #F1EDE3)',
   'var(--theme-deg-text, #F1EDE3)','var(--theme-deg-text, #F1EDE3)',
   'var(--theme-deg-text, #F1EDE3)','var(--theme-deg-text, #F1EDE3)'
  ]);
 });
 it("参考双盘宫头由三段文字和70像素虚线构成，随显示选项隐藏",()=>{
  const {rerender}=render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1,32]}/>);
  const cusp=()=>screen.getByRole('img').querySelector('[data-cusp-label="House1"]')!;
  const pieces=Array.from(cusp().querySelectorAll('text'));
  expect(pieces.map(t=>t.textContent)).toEqual(['26º','b',"0'"]);
  const scale=224/383,rad=(e:Element,n='')=>Math.hypot(Number(e.getAttribute('x'+n))-240,Number(e.getAttribute('y'+n))-240);
  const line=cusp().querySelector('line')!;
  expect(rad(line,'1')).toBeCloseTo(224+20*scale);
  expect(rad(line,'2')).toBeCloseTo(224-50*scale);
  expect(line.getAttribute('stroke-dasharray')).toBe(`${3*scale} ${3*scale}`);
  for(const p of pieces)expect(rad(p)).toBeCloseTo(224+20*scale);
  expect(Number(pieces[0].getAttribute('y'))).toBeGreaterThan(240);
  expect(Number(pieces[2].getAttribute('y'))).toBeLessThan(240);
  expect(pieces.map(t=>t.getAttribute('font-size'))).toEqual(Array(3).fill(String(12*scale)));
  rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]}/>);
  expect(screen.getByRole('img').querySelectorAll('[data-cusp-label]')).toHaveLength(0);
 });
 it("参考双盘以当前内圈一宫为旋转基准，上升点不同也不改变宫头方向",()=>{
  const withAsc=(base:any,lon:number)=>({...base,result:{chart:{...base.result.chart,objects:[...base.result.chart.objects,{id:'Asc',lon}]}}});
  const n=withAsc(natal,52),r=withAsc(returned,70);
  const {rerender}=render(<AstroReturnComparisonWheel natal={n} returned={r} referenceLayout returnInside/>);
  const svg=screen.getByRole('img');
  const first=()=>svg.querySelector('[data-house="House1"] line')!;
  expect(Number(first().getAttribute('y1'))).toBeCloseTo(240);
  expect(Number(first().getAttribute('x1'))).toBeLessThan(240);
  rerender(<AstroReturnComparisonWheel natal={n} returned={r} referenceLayout returnInside={false}/>);
  expect(Number(first().getAttribute('y1'))).toBeCloseTo(240);
  expect(Number(first().getAttribute('x1'))).toBeLessThan(240);
 });
 it("星体文字沿半径留出可读间隔，符号盘仍显示逆行标记",()=>{
  const data={chart:{objects:[{id:'Sun',lon:0,signlon:0,lonspeed:-1}],houses}};
  const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1,8192,256]}/>);
  const group=screen.getByRole('img').querySelector('[data-chart="返照"][data-body="Sun"]')!;
  const glyph=group.querySelector('[data-point-glyph]')!;
  const degree=group.querySelector('[data-point-position] text')!;
  const rad=(e:Element)=>Math.hypot(Number(e.getAttribute('x'))-240,Number(e.getAttribute('y'))-240);
  expect(rad(glyph)-rad(degree)).toBeCloseTo(25*224/383,5);
  rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees={false} chartFlags={[1,256]}/>);
  expect(screen.getByRole('img').querySelector('[data-chart="返照"][data-body="Sun"] [data-point-motion]')).toBeTruthy();
 });
 it("参考双盘按原版显示度分、逆行和留驻文字及颜色",()=>{
  const data={chart:{objects:[
   {id:'Sun',lon:0,signlon:2.05,lonspeed:-1},
   {id:'Moon',lon:40,stationState:'S',lonspeed:-1},
   {id:'Venus',lon:80,stationState:'D',lonspeed:1},
   {id:'Pars Fortuna',lon:120}
  ],houses}};
  render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1,8192]}/>);
  const body=(id:string)=>screen.getByRole('img').querySelector(`[data-chart="返照"][data-body="${id}"]`)!;
  const sun=body('Sun'),parts=Array.from(sun.querySelectorAll('[data-point-position] text'));
  expect(parts.map(e=>e.textContent)).toEqual(['2º','a',"3'"]);
  expect(parts[2].getAttribute('fill')).toBe('var(--theme-min-text, #8E948C)');
  expect(sun.querySelector('[data-point-motion]')?.getAttribute('fill')).toBe('var(--theme-retro-color, #D97757)');
  expect(body('Moon').querySelector('[data-point-motion]')?.textContent).toBe('S');
  expect(body('Moon').querySelector('[data-point-motion]')?.getAttribute('fill')).toBe('#c9973a');
  expect(body('Venus').querySelector('[data-point-motion]')?.getAttribute('fill')).toBe('#4fae72');
  expect(body('Pars Fortuna').querySelector('[data-point-glyph]')?.getAttribute('fill')).toBe('var(--theme-deg-text, #F1EDE3)');
  const moon=body('Moon'),glyph=moon.querySelector('[data-point-glyph]')!,motion=moon.querySelector('[data-point-motion]')!;
  expect(Math.hypot(Number(glyph.getAttribute('x'))-Number(motion.getAttribute('x')),Number(glyph.getAttribute('y'))-Number(motion.getAttribute('y')))).toBeCloseTo(18*224/383);
 });
 it("较小的参考盘保留阅读空间与星体文字避让",()=>{
  const rect=vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockImplementation(()=>({width:504,height:504} as DOMRect));
  const data={chart:{objects:[{id:'Sun',lon:0,lonspeed:-1},{id:'Moon',lon:5}],houses}};
  try{
   const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showPointDegrees chartFlags={[1,8192,256]}/>);
   const body=(id:string)=>screen.getByRole('img').querySelector(`[data-chart="返照"][data-body="${id}"]`)!;
   const sun=body('Sun'),glyph=sun.querySelector('[data-point-glyph]')!,parts=Array.from(sun.querySelectorAll('[data-point-position] text'));
   const geometry=referenceDoubleWheelGeometry(504,true),scale=geometry.scale;
   const radius=(e:Element)=>Math.hypot(Number(e.getAttribute('x'))-240,Number(e.getAttribute('y'))-240);
   const distance=(a:Element,b:Element)=>Math.hypot(Number(a.getAttribute('x'))-Number(b.getAttribute('x')),Number(a.getAttribute('y'))-Number(b.getAttribute('y')));
   expect(radius(glyph)).toBeCloseTo(geometry.innerRadius-20*scale);
   expect(Number(glyph.getAttribute('font-size'))).toBeGreaterThan(0);
   expect(parts.map(e=>Number(e.getAttribute('font-size')))).toEqual([14,18,11].map(n=>n*scale));
   expect(radius(glyph)-radius(parts[0])).toBeCloseTo(25*scale);
   expect(distance(glyph,sun.querySelector('[data-point-motion]')!)).toBeCloseTo(18*scale);
   const sunAngle=Number(sun.getAttribute('data-display-angle')),moonAngle=Number(body('Moon').getAttribute('data-display-angle'));
   expect((moonAngle-sunAngle+360)%360).toBeGreaterThan(5);
   const degreeGlyphSize=Number(glyph.getAttribute('font-size'));
   rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1,256]}/>);
   const compact=body('Sun');
   expect(Number(compact.querySelector('[data-point-glyph]')?.getAttribute('font-size'))).toBeGreaterThan(degreeGlyphSize);
   expect(distance(compact.querySelector('[data-point-glyph]')!,compact.querySelector('[data-point-motion]')!)).toBeCloseTo(18*scale);
  }finally{rect.mockRestore();}
 });
 it("界限带开关显示参考端的 60 段埃及界并按黄道顺序标记界主",()=>{
  const {rerender}=render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]}/>);
  const svg=screen.getByRole('img');
  expect(svg.querySelectorAll('[data-term-sign]')).toHaveLength(0);
  rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1,1024]}/>);
  const segments=svg.querySelectorAll('[data-term-sign]');
  expect(segments).toHaveLength(60);
  expect(Array.from(segments).slice(0,5).map(g=>[g.getAttribute('data-term-sign'),g.getAttribute('data-term-owner')])).toEqual([
   ['Aries','Jupiter'],['Aries','Venus'],['Aries','Mercury'],['Aries','Mars'],['Aries','Saturn']
  ]);
  expect(segments[0].querySelector('text')?.textContent).toBe('F');
  expect(segments[0].getAttribute('data-term-start')).toBe('0');
  expect(segments[0].getAttribute('data-term-end')).toBe('6');
  expect(segments[0].querySelector('path')?.getAttribute('stroke')).toBe('var(--theme-ring-stroke, #C2A05A)');
  expect(segments[0].querySelector('path')?.getAttribute('fill')).toBe('transparent');
 });
 it("双盘标注实际本命与对应返照资料，换圈和第二次月返照保持数据来源",async()=>{
  const sample={...natal,params:{...natal.params,name:'版本对照',pos:'杭州',date:'1990/01/01',time:'12:00:00',lat:30,lon:120,hsys:1,zodiacal:0},
   result:{chart:{...natal.result.chart,isDiurnal:true}}};
  const response=panelReturn({second:true});
  response.pos={lat:30,lon:120};response.secLuneReturn!.pos={lat:-0.12,lon:-73.98};
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(response);
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={sample}/>);
  await waitForReturnView('对比盘');
  changeReturnView('对比盘');
  const rows=(side:string)=>Array.from(screen.getByRole('img').querySelectorAll(`[data-reference-chart-info="${side}"] text`)).map(e=>e.textContent);
  expect(rows('natal')).toEqual(['版本对照','杭州','经度：120e00， 纬度：30n00','1990-01-01 12:00:00','时区：+08:00 ，日生盘','回归黄道，Alcabitus','外盘']);
  expect(rows('return')).toEqual(['行运经度：120e00， 纬度：30n00','行运时间：2026-10-14 13:00:00','内盘']);
  chooseSelectValue('双盘内外圈','natal');
  expect(rows('natal')).not.toContain('外盘');expect(rows('return')).not.toContain('内盘');
  changeReturnView('第二返照对比盘');
  expect(rows('return')).toEqual(['行运经度：73w58， 纬度：0s07','行运时间：2026-10-29 01:30:00']);
 });
 it("不同画布尺寸保持圈层顺序和足够的内圈文字带宽",()=>{
  for(const size of [584,656,856,936,1029]){
   const withPlanets=referenceDoubleWheelGeometry(size,true);
   const noPlanets=referenceDoubleWheelGeometry(size,false);
   expect(withPlanets.houseInner).toBeGreaterThan(0);
   expect(withPlanets.houseOuter).toBeGreaterThan(withPlanets.houseInner);
   expect(withPlanets.innerRadius).toBeGreaterThan(withPlanets.houseOuter);
   expect((withPlanets.innerRadius-withPlanets.houseOuter)/withPlanets.scale).toBeGreaterThanOrEqual(90-1e-8);
   expect(noPlanets.houseOuter).toBeCloseTo(noPlanets.innerRadius,5);
   expect(noPlanets.houseInner).toBeGreaterThan(withPlanets.houseInner);
  }
 });
 it("双盘容器尺寸改变后重新计算圈层并在卸载时释放观察器",()=>{
  let resize=()=>{};
  const disconnect=vi.fn();
  const original=globalThis.ResizeObserver;
  const rect=vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect');
  let size=736;
  rect.mockImplementation(()=>({width:size,height:size} as DOMRect));
  vi.stubGlobal('ResizeObserver',class {constructor(callback:()=>void){resize=callback;} observe(){} disconnect(){disconnect();}});
  try{
   const view=render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout chartFlags={[1]}/>);
   const radius=()=>{
    const line=screen.getByRole('img').querySelector('[data-house="House1"] line')!;
    return Math.hypot(Number(line.getAttribute('x1'))-240,Number(line.getAttribute('y1'))-240);
   };
   expect(radius()).toBeCloseTo(referenceDoubleWheelGeometry(736,true).houseInner,5);
   const vb=()=>screen.getByRole('img').getAttribute('viewBox')!.split(/\s+/).map(Number);
   expect(224*size/vb()[2]).toBeCloseTo(size/2-45,5);
   expect((240-vb()[1])*size/vb()[3]).toBeCloseTo(size/2-10,5);
   size=936;act(()=>resize());
   expect(radius()).toBeCloseTo(referenceDoubleWheelGeometry(936,true).houseInner,5);
   expect(224*size/vb()[2]).toBeCloseTo(size/2-45,5);
   expect((240-vb()[1])*size/vb()[3]).toBeCloseTo(size/2-10,5);
   size=390;act(()=>resize());
   expect(vb()).toEqual([0,0,480,480]);
   expect(radius()).toBeCloseTo(referenceDoubleWheelGeometry(390,true).houseInner,5);
   view.unmount();expect(disconnect).toHaveBeenCalled();
  }finally{rect.mockRestore();vi.stubGlobal('ResizeObserver',original);}
 });
 it("参考双盘在非正方形画布中居中，并将资料锚定在画布顶部",()=>{
  const rect=vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockReturnValue({width:736,height:924} as DOMRect);
  try{
   render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout
    chartInfo={{params:natal.params,date:'2026-01-02 12:00:00',position:{lat:0,lon:0}}}/>);
   const svg=screen.getByRole('img');
   const [x,y,w,h]=svg.getAttribute('viewBox')!.split(/\s+/).map(Number);
   expect((240-x)*736/w).toBeCloseTo(368,5);
   expect((240-y)*924/h).toBeCloseTo(452,5);
   expect(224*736/w).toBeCloseTo(736/2-45,5);
   const birth=svg.querySelector('[data-reference-chart-info="natal"] text')!;
   const target=svg.querySelector('[data-reference-chart-info="return"] text')!;
   expect((Number(birth.getAttribute('x'))-x)*736/w).toBeCloseTo(20,5);
   expect((Number(birth.getAttribute('y'))-y)*924/h).toBeCloseTo(20,5);
   expect((Number(target.getAttribute('x'))-x)*736/w).toBeCloseTo(736-220,5);
  }finally{rect.mockRestore();}
 });
 it("窄屏将双盘资料移出轮盘并保持可读字号",()=>{
  const rect=vi.spyOn(SVGSVGElement.prototype,'getBoundingClientRect').mockReturnValue({width:390,height:390} as DOMRect);
  try{
   render(<AstroReturnComparisonWheel natal={natal} returned={returned} referenceLayout
    chartInfo={{params:natal.params,date:'2026-01-02 12:00:00',position:{lat:0,lon:0}}}/>);
   const info=screen.getByLabelText('双盘资料');
   expect(info.tagName).toBe('DETAILS');
   expect(info).not.toHaveAttribute('open');
   expect(screen.getByRole('img').compareDocumentPosition(info)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
   fireEvent.click(within(info).getByText('查看双盘资料'));
   expect(info).toHaveAttribute('open');
   expect(info.textContent).toContain('行运时间：2026-01-02 12:00:00');
   expect(info.style.fontSize).toBe('14px');
   expect(screen.getByRole('img').querySelector('[data-reference-chart-info]')).toBeNull();
  }finally{rect.mockRestore();}
 });
 it("宫位带与相位圈保持对齐，隐藏内圈行星后外移",()=>{
  const data={chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:120}],houses},aspects:{normalAsp:{Sun:{Exact:[{id:'Moon',asp:120}]}}}};
  const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showNatalAspects chartFlags={[1,2]}/>);
  const svg=screen.getByRole('img');
  const radii=()=>{
   const line=svg.querySelector('[data-house="House1"] line')!;
   return ['1','2'].map(n=>Math.hypot(Number(line.getAttribute(`x${n}`))-240,Number(line.getAttribute(`y${n}`))-240));
  };
  const visibleGeometry=referenceDoubleWheelGeometry(856,true);
  expect(radii()[0]).toBeCloseTo(visibleGeometry.houseInner,5);
  expect(radii()[1]).toBeCloseTo(visibleGeometry.houseOuter,5);
  const aspect=svg.querySelector('[data-inner-aspect] line')!;
  expect(Math.hypot(Number(aspect.getAttribute('x1'))-240,Number(aspect.getAttribute('y1'))-240)).toBeCloseTo(radii()[0],4);
  rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout showNatalAspects chartFlags={[2]}/>);
  const hiddenGeometry=referenceDoubleWheelGeometry(856,false);
  expect(radii()[1]).toBeCloseTo(hiddenGeometry.houseOuter,5);
  expect(radii()[0]).toBeCloseTo(hiddenGeometry.houseInner,5);
  expect(hiddenGeometry.houseInner).toBeGreaterThan(visibleGeometry.houseInner);
 });
 it("参考双盘按真实宫头绘制内外星体带分界和宫位编号",()=>{
  const customHouses=houses.map((h,i)=>({...h,size:i===0?20:30}));
  const data={chart:{objects:[{id:'Sun',lon:0}],houses:customHouses}};
  const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1]}/>);
  const svg=screen.getByRole('img'),geometry=referenceDoubleWheelGeometry(856,true),scale=geometry.scale;
  const sectors=(ring:string)=>svg.querySelectorAll(`[data-planet-sector="${ring}"]`);
  expect(sectors('outer')).toHaveLength(12);expect(sectors('inner')).toHaveLength(12);
  const ends=(path:Element)=>{
   const arcs=path.getAttribute('d')!.split('A');
   const numbers=(s:string)=>(s.match(/[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi)||[]).map(Number);
   const start=numbers(arcs[0]),end=numbers(arcs[arcs.length-1]).slice(-2);
   return [start,end].map(([x,y])=>Math.hypot(x-240,y-240));
  };
  expect(ends(sectors('outer')[0])[0]).toBeCloseTo(224-38*scale);
  expect(ends(sectors('outer')[0])[1]).toBeCloseTo(geometry.innerRadius);
  expect(ends(sectors('inner')[0])[0]).toBeCloseTo(geometry.innerRadius);
  expect(ends(sectors('inner')[0])[1]).toBeCloseTo(geometry.houseOuter);
  const house=svg.querySelector('[data-house="House1"] text')!;
  expect(house.getAttribute('font-size')).toBe(String(17*scale));
  expect(house.getAttribute('fill')).toBe('var(--theme-deg-text, #F1EDE3)');
  const midRadius=(geometry.houseOuter+geometry.houseInner)/2,midAngle=170*Math.PI/180;
  expect(Number(house.getAttribute('x'))).toBeCloseTo(240+Math.cos(midAngle)*midRadius);
  expect(Number(house.getAttribute('y'))).toBeCloseTo(240+Math.sin(midAngle)*midRadius);
  rerender(<AstroReturnComparisonWheel natal={data} returned={data} referenceLayout chartFlags={[1024]}/>);
  expect(sectors('outer')).toHaveLength(12);expect(sectors('inner')).toHaveLength(0);
  expect(ends(sectors('outer')[0])[0]).toBeCloseTo(224-58*scale);
  expect(ends(sectors('outer')[0])[1]).toBeCloseTo(referenceDoubleWheelGeometry(856,false,true).innerRadius);
 });
 it("参考双盘保留后端相位条目的方向并使用原版相位配色",()=>{
  const data={chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:120}],houses},aspects:{normalAsp:{
   Sun:{Exact:[{id:'Moon',asp:120}]},Moon:{Separative:[{id:'Sun',asp:120}]}
  }}};
  render(<AstroReturnComparisonWheel natal={data} returned={data} returnInside={false} referenceLayout showNatalAspects/>);
  const lines=screen.getByRole('img').querySelectorAll('[data-inner-aspect] line');
  expect(lines).toHaveLength(2);
  expect(Array.from(lines).map(line=>line.getAttribute('stroke'))).toEqual(['#65d08a','#65d08a']);
  expect(lines[0].getAttribute('x1')).toBe(lines[1].getAttribute('x2'));
  expect(lines[0].getAttribute('y1')).toBe(lines[1].getAttribute('y2'));
 });
 it("参考布局将宫线限制在宫位带，角线贯穿本命星体带，并保留两圈真实位置",()=>{
  const withAxes={...natal,result:{chart:{...natal.result.chart,objects:[...natal.result.chart.objects,...['Asc','Desc','MC','IC'].map((id,i)=>({id,lon:houses[[0,6,9,3][i]].lon}))]}}};
  render(<AstroReturnComparisonWheel natal={withAxes} returned={returned} returnInside={false} referenceLayout/>);
  const svg=screen.getByRole('img');
  const line=svg.querySelector('[data-house="House1"] line')!;
  const length=Math.hypot(Number(line.getAttribute('x2'))-Number(line.getAttribute('x1')),Number(line.getAttribute('y2'))-Number(line.getAttribute('y1')));
  expect(length).toBeLessThan(30);
  expect(svg.querySelectorAll('[data-angle-line]')).toHaveLength(4);
  expect(svg.querySelectorAll('[data-cusp-label]')).toHaveLength(12);
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('350.000000');
  expect(svg.querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute('data-longitude')).toBe('11.234567');
 });
 it("参考盘面选项可隐藏本命星体、宫头度数和角线，外圈星体仍保留",()=>{
  const {rerender}=render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout chartFlags={[1,32,128]}/>);
  expect(screen.getByRole('img').querySelectorAll('[data-chart="本命"][data-body]').length).toBeGreaterThan(0);
  expect(screen.getByRole('img').querySelectorAll('[data-cusp-label]')).toHaveLength(12);
  rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout chartFlags={[]}/>);
  const svg=screen.getByRole('img');
  expect(svg.querySelectorAll('[data-chart="本命"][data-body]')).toHaveLength(0);
  expect(svg.querySelectorAll('[data-chart="返照"][data-body]').length).toBeGreaterThan(0);
  expect(svg.querySelectorAll('[data-cusp-label]')).toHaveLength(0);
  expect(svg.querySelectorAll('[data-angle-line]')).toHaveLength(0);
 });
 it("参考布局的度数、星座与分钟沿半径分列，切换颜色选项时使用行星自身颜色",()=>{
  const {rerender}=render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout referenceGlyphs showPointDegrees chartFlags={[1,16]}/>);
  const group=screen.getByRole('img').querySelector('[data-chart="本命"][data-body="Sun"]')!;
  const pieces=group.querySelectorAll('[data-point-position] text');
  expect(pieces).toHaveLength(3);
  expect(new Set(Array.from(pieces).map(x=>`${x.getAttribute('x')},${x.getAttribute('y')}`)).size).toBe(3);
  const signColor=group.querySelector('text')?.getAttribute('fill');
  rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false} referenceLayout referenceGlyphs showPointDegrees chartFlags={[1]}/>);
  expect(screen.getByRole('img').querySelector('[data-chart="本命"][data-body="Sun"] text')?.getAttribute('fill')).not.toBe(signColor);
 });
 it("默认内圈返照，外圈本命；双圈标记必须来自各自独立排盘，宫头为真实度数",()=>{
  render(<AstroReturnComparisonWheel natal={natal} returned={returned}/>);
  const svg=screen.getByRole("img",{name:"返照原命双盘：内圈返照，外圈本命"});
  expect(svg.querySelector('[data-chart="返照"][data-body="Sun"]')?.getAttribute("data-longitude"))
   .toBe("11.234567");
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute("data-longitude"))
   .toBe("350.000000");
  expect(svg.querySelectorAll("[data-house]")).toHaveLength(12);
  expect(svg.querySelector('[data-house="House1"]')?.getAttribute("data-cusp-longitude"))
   .toBe("56.000000");
  expect(svg.querySelectorAll("[data-body]")).toHaveLength(6);
 });
 it("切换内圈为本命时不互换真实行星经度数据，仅重排其显示位置和真实宫头",()=>{
  const view=render(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside={false}/>);
  const svg=screen.getByRole("img",{name:"返照原命双盘：内圈本命，外圈返照"});
  expect(svg.querySelector('[data-chart="本命"][data-body="Sun"]')?.getAttribute("data-longitude"))
   .toBe("350.000000");
  expect(svg.querySelector('[data-house="House1"]')?.getAttribute("data-cusp-longitude"))
   .toBe("40.000000");
  view.rerender(<AstroReturnComparisonWheel natal={natal} returned={returned} returnInside/>);
  expect(screen.getByRole("img",{name:"返照原命双盘：内圈返照，外圈本命"}))
   .toBeTruthy();
 });
 it("缺少真实宫头时双盘不能伪造12宫；缺少星体时禁止空壳双盘",()=>{
  const {rerender}=render(<AstroReturnComparisonWheel natal={natal}
   returned={{result:{chart:{objects:[{id:"Sun",lon:10}],houses:[]}}}}/>);
  expect(screen.getByText(/未提供全部12宫宫头/)).toBeTruthy();
  expect(screen.getByRole("img").querySelectorAll("[data-house]")).toHaveLength(0);
  rerender(<AstroReturnComparisonWheel natal={natal}
   returned={{result:{chart:{objects:[],houses}}}}/>);
  expect(screen.getByRole("status").textContent).toContain("不能绘制对比双盘");
  expect(screen.queryByRole("img")).toBeNull();
 });
 it("双盘以实际内圈一宫宫头居左，密集星体保留真实经度并以引线避让文字",()=>{
  const close={result:{chart:{objects:[
   {id:"Sun",lon:359.8},{id:"Moon",lon:0.2},{id:"Mercury",lon:90}
  ],houses}}};
  render(<AstroReturnComparisonWheel natal={natal} returned={close}/>);
  const svg=screen.getByRole("img");
  const firstHouse=svg.querySelector('[data-house="House1"] line');
  expect(Number(firstHouse?.getAttribute("x1"))).toBeCloseTo(195,6);
  expect(Number(firstHouse?.getAttribute("y1"))).toBeCloseTo(240,6);
  const sun=svg.querySelector('[data-chart="返照"][data-body="Sun"]');
  const moon=svg.querySelector('[data-chart="返照"][data-body="Moon"]');
  expect(sun?.getAttribute("data-longitude")).toBe("359.800000");
  expect(moon?.getAttribute("data-longitude")).toBe("0.200000");
  expect(moon?.getAttribute("data-display-angle")).not.toBe("0.200000");
  expect(sun?.querySelector("circle")).toBeTruthy();
  expect(moon?.querySelector("line")).toBeTruthy();
 });
 it("两种内圈布局均按参考盘的逆时针黄经方向定位星体",()=>{
  const data={chart:{objects:[{id:'Asc',lon:0},{id:'Sun',lon:90}],houses}};
  const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data}/>);
  for(const ring of ['返照','本命'])expect(Number(document.querySelector(`[data-chart="${ring}"][data-body="Sun"] circle`)?.getAttribute('cy'))).toBeGreaterThan(240);
  rerender(<AstroReturnComparisonWheel natal={data} returned={data} returnInside={false}/>);
  for(const ring of ['返照','本命'])expect(Number(document.querySelector(`[data-chart="${ring}"][data-body="Sun"] circle`)?.getAttribute('cy'))).toBeGreaterThan(240);
 });
 it("太阳弧完整31项及密集特殊点的标记使用真实黄经，文字避让不越过整圈",()=>{
  const ids=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
   "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
   "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
   "Juno","Vesta","Intp_Apog","Intp_Perg","MoonSun","SaturnMars",
   "JupiterVenus","Asc","Desc","MC","IC"];
  const points=ids.map((id,i)=>({id,lon:(20+i*0.004)%360}));
  const data={chart:{objects:points,houses}};
  const {rerender}=render(<AstroReturnComparisonWheel natal={data} returned={data}
   insideLabel="太阳弧" outsideLabel="本命" showDerivedPoints/>);
  const svg=screen.getByRole("img");
  const inner=Array.from(svg.querySelectorAll('[data-chart="太阳弧"][data-body]'));
  expect(inner).toHaveLength(31);
  expect(svg.querySelectorAll('[data-body]')).toHaveLength(62);
  const labels=inner.map(e=>Number(e.getAttribute("data-display-angle")));
  expect(new Set(labels)).toHaveProperty("size",31);
  const sorted=[...labels].sort((a,b)=>a-b);
  const gaps=sorted.map((a,i)=>(sorted[(i+1)%31]-a+360)%360);
  expect(Math.min(...gaps)).toBeGreaterThan(0.5);
  expect(inner.find(e=>e.getAttribute("data-body")==="MoonSun")
   ?.getAttribute("data-longitude")).toBe((20+24*0.004).toFixed(6));
  rerender(<AstroReturnComparisonWheel natal={data} returned={data}
   insideLabel="太阳弧" outsideLabel="本命"/>);
  expect(screen.getByRole("img").querySelectorAll('[data-body]')).toHaveLength(36);
 });
 it("太阳返照的原版3视图只绘制当前视图，内外圈设置以原版JSON包络保存并保留其他星运字段",async()=>{
  localStorage.setItem(key,JSON.stringify({v:1,values:{yearBand:"mean",
   solarReturnInverse:true,lunarReturnInverse:false}}));
  const view=render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(3));
  expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue("返照盘"));
  changeReturnView("原命盘");
  expect(screen.getByLabelText("真实原命星盘")).toBeTruthy();
  expect(screen.getAllByTestId("single-natal-return-wheel")).toHaveLength(1);
  changeReturnView("对比盘");
  expect(screen.getByRole("img",{name:"返照原命双盘：内圈返照，外圈本命"})).toBeTruthy();
  chooseSelectValue("双盘内外圈","natal");
  expect(screen.getByRole("img",{name:"返照原命双盘：内圈本命，外圈返照"})).toBeTruthy();
  const stored=JSON.parse(localStorage.getItem(key)!);
  expect(stored).toEqual({v:1,values:{yearBand:"mean",
   solarReturnInverse:false,lunarReturnInverse:false}});
  view.unmount();
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitForReturnView("对比盘");
  changeReturnView("对比盘");
  expect(screen.getByRole('combobox',{name:"双盘内外圈"}).getAttribute('data-value')).toBe("natal");
 });
 it("独立的月返照内外圈设置不修改已保存的太阳返照选择",async()=>{
  localStorage.setItem(key,JSON.stringify({v:1,values:{
   solarReturnInverse:false,lunarReturnInverse:true,minorVariant:"sidereal"}}));
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(3));
  changeReturnView("对比盘");
  expect(screen.getByRole('combobox',{name:"双盘内外圈"}).getAttribute('data-value')).toBe("return");
  chooseSelectValue("双盘内外圈","natal");
  expect(JSON.parse(localStorage.getItem(key)!)).toEqual({v:1,values:{
   solarReturnInverse:false,lunarReturnInverse:false,minorVariant:"sidereal"
  }});
 });
 it("切换月份后第二次返照消失时，页签自动回到第一返照而不显示过期双盘",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(_method,args:any)=>
   // 八月种子没有第二次返照 → 契约层不返回 secLuneReturn，页签必须缩回 3 个。
   panelReturn({second:!/\/08\//.test(String(args.params.targetDate))}));
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(5));
  changeReturnView("第二返照对比盘");
  fireEvent.click(screen.getByText('更多返照设置'));
  fireEvent.click(screen.getByText('直接输入日期和时间'));
  chooseSelectValue('月亮返照目标月份','8');
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(3));
  expect(screen.getByRole('combobox',{name:'返照显示'})).toHaveAttribute('data-value',returnViewValue("返照盘"));
  expect(queryReturnViewOption("第二返照对比盘")).toBeNull();
 });
 it("月返照只有真实第二次返照数据时才显示5个页签；两次对比盘互不混用",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(
   panelReturn({second:true,sunLon:88,secondSun:205}));
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(5));
  expect(returnViewOption("第二返照对比盘")).toBeTruthy();
  changeReturnView("第二返照对比盘");
  const second=screen.getByRole("img");
  expect(second.querySelector('[data-chart="返照"][data-body="Sun"]')
   ?.getAttribute("data-longitude")).toBe("205.000000");
  changeReturnView("对比盘");
  const first=screen.getByRole("img");
  expect(first.querySelector('[data-chart="返照"][data-body="Sun"]')
   ?.getAttribute("data-longitude")).toBe("88.000000");
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1);
 });
});
