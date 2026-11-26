import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroPlanetaryAgesOriginalPanel} from '../src/direction/AstroClassicalDerivedOriginalPanels';
import {buildPlanetaryAges} from '../src/ai/original/predictive/planetaryAgesSnapshot';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {AstroDisplayStyleSection} from '../src/renderers/astroSettings/AstroDisplayStyleSection';
import {DEFAULT_ASTRO_SETTINGS} from '../src/renderers/astroSettings/astroSettingsConstants';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {chooseSelectElementValue,chooseSelectValue} from './helpers/select';

const objects=[
 {id:'Moon',lon:100.9,sign:'Cancer',signlon:10.9},
 {id:'Mercury',lon:25.5,sign:'Aries',signlon:25.5},
 {id:'Venus',lon:220.5,sign:'Scorpio',signlon:10.5},
 {id:'Sun',lon:15.9,sign:'Aries',signlon:15.9},
 {id:'Mars',lon:65,sign:'Gemini',signlon:5},
 {id:'Jupiter',lon:180,sign:'Libra',signlon:0},
 {id:'Saturn',lon:280,sign:'Capricorn',signlon:10},
];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:(90+i*30)%360}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{isDiurnal:true,objects,houses}}};

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();vi.useFakeTimers();vi.setSystemTime(new Date(2026,5,1,12));});
afterEach(()=>vi.useRealTimers());

describe('行星年龄：原版七阶段与年数选档',()=>{
 it('呈现真实本命盘、七阶段落座和当前阶段，而不是内部说明横幅',()=>{
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg')).toBeTruthy();
  const bands=within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem');
  expect(bands).toHaveLength(7);
  expect(bands[0].textContent).toContain('0–4 岁');
  expect(bands[0].textContent).toContain('本命 巨蟹 10°');
  expect(bands[3].textContent).toContain('22–41 岁');
  expect(bands[3].textContent).toContain('日 · 当前');
  expect(bands[3].textContent).toContain('本命 牡羊 15°');
  expect(bands[6].textContent).toContain('68+ 岁');
  expect(screen.getByText('当前年龄：约 26 岁')).toBeTruthy();
  expect(screen.queryByText(/没有真实出生数据时不推定年龄/)).toBeNull();
  expect(loadTechniqueSnapshot('planetaryages')?.meta?.sourceSignature).toBe(sourceSignature(chart));
  expect(resolveTechniqueSnapshotForChart('planetaryages',chart)).not.toBeNull();
  expect(resolveTechniqueSnapshotForChart('planetaryages',{...chart,params:{...chart.params,lon:'121e16'}})).toBeNull();
 });

 it('四档七政数值与顺序一致，切换列并跨重新打开保存其他设置',()=>{
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({v:1,values:{minorVariant:'sidereal',yearBand:'mean'}}));
  const view=render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  const table=screen.getByRole('table',{name:'行星年四档'});
  const rows=within(table).getAllByRole('row');
  expect(rows).toHaveLength(8);
  expect(within(rows[1]).getAllByRole('cell').map(x=>x.textContent)).toEqual(['30','43.5','57','465']);
  expect(within(rows[7]).getAllByRole('cell').map(x=>x.textContent)).toEqual(['25','66.5','108','520']);
  expect(screen.getByRole('radio',{name:'中年'}).getAttribute('aria-checked')).toBe('true');
  for(const [label,key] of [['小年','least'],['中年','mean'],['大年','greater'],['极大','greatest']]){
   fireEvent.click(screen.getByRole('radio',{name:label}));
   expect(screen.getByRole('radio',{name:label}).getAttribute('aria-checked')).toBe('true');
   expect(within(table).getAllByRole('cell').filter(x=>x.getAttribute('data-active')==='true')).toHaveLength(7);
   expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toEqual({minorVariant:'sidereal',yearBand:key});
  }
  view.unmount();render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getByRole('radio',{name:'极大'}).getAttribute('aria-checked')).toBe('true');
 });

 it('没有出生日期仍显示固定七阶段和四档，但不推定年龄或星体位置',()=>{
  render(<AstroPlanetaryAgesOriginalPanel chart={{}}/>);
  expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')).toHaveLength(7);
  expect(screen.getByRole('table',{name:'行星年四档'})).toBeTruthy();
  expect(screen.queryByText(/当前年龄/)).toBeNull();
  expect(screen.queryByText(/本命 牡羊/)).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('本命盘');
 });

 it('无效的年数设置回小年，重新选择后修复存储',()=>{
  localStorage.setItem('horosa.direction.settings.v1','{bad');
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getByRole('radio',{name:'小年'}).getAttribute('aria-checked')).toBe('true');
  fireEvent.click(screen.getByRole('radio',{name:'大年'}));
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.yearBand).toBe('greater');
 });

 it('移动端日期时间分字段的盘、换盘以及快照刷新均使用真实新数据',()=>{
  const byParts={params:{date:'2000/01/01',time:'12:00:00'},chart:{objects,houses,isDiurnal:true}};
  const view=render(<AstroPlanetaryAgesOriginalPanel chart={byParts}/>);
  expect(screen.getByText('当前年龄：约 26 岁')).toBeTruthy();
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg')).toBeTruthy();
  const next={...byParts,params:{date:'2010/01/01',time:'12:00:00'},chart:{...byParts.chart,objects:objects.map(o=>o.id==='Moon'?{...o,sign:'Leo',signlon:7.8}:o)}};
  view.rerender(<AstroPlanetaryAgesOriginalPanel chart={next}/>);
  expect(screen.getByText('当前年龄：约 16 岁')).toBeTruthy();
  expect(screen.getByText('本命 狮子 7°')).toBeTruthy();
  const detail:{module:string;snapshotText?:string}={module:'planetaryages'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('当前年龄：约 16 岁');
  expect(detail.snapshotText).toContain('狮子 7°');
 });

 it('释义开关使用共享设置，触发七阶段行星释义',()=>{
  render(<><ChartDisplayOptions/><AstroPlanetaryAgesOriginalPanel chart={chart}/></>);
  const bands=screen.getByLabelText('人生七阶段');
  expect(within(bands).queryByRole('button',{name:'太阳释义'})).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(bands).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  expect(screen.queryByRole('tooltip')).toBeNull();
 });

 it('本命盘随共享显示选项隐藏和恢复行星度数',()=>{
  render(<><ChartDisplayOptions/><AstroPlanetaryAgesOriginalPanel chart={chart}/></>);
  const wheel=screen.getByLabelText('行星年龄本命盘');
  expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy();
  fireEvent.click(screen.getByRole('checkbox',{name:'行星度数'}));
  expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'行星度数'}));
  expect(wheel.querySelector('[data-natal-planet-degree="Sun"]')).toBeTruthy();
 });

 it('共享盘面美术选项切换行星年龄盘，并在重开后保留选择',()=>{
  const view=render(<><ChartDisplayOptions/><AstroPlanetaryAgesOriginalPanel chart={chart}/></>);
  const selector=screen.getByRole('combobox',{name:'盘面美术'});
  expect(selector).toHaveAttribute('data-slot','select-trigger');
  expect(selector).toHaveAttribute('data-value','classic');
  for(const art of ['hellenistic','medieval','northIndian','southIndian']){
   chooseSelectValue('盘面美术',art);
   expect(screen.getByLabelText('行星年龄本命盘').querySelector(`[data-art="${art}"]`)).toBeTruthy();
  }
  view.unmount();render(<><ChartDisplayOptions/><AstroPlanetaryAgesOriginalPanel chart={chart}/></>);
  expect(screen.getByRole('combobox',{name:'盘面美术'})).toHaveAttribute('data-value','southIndian');
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="southIndian"]')).toBeTruthy();
  chooseSelectValue('盘面美术','classic');
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('svg.pc-astro-svg')).toBeTruthy();
 });

 it('本命侧栏和星运显示选项共享同一个盘面美术设置',()=>{
  const update=vi.fn();
  render(<><AstroDisplayStyleSection settings={DEFAULT_ASTRO_SETTINGS} updateSetting={update}/><ChartDisplayOptions/><AstroPlanetaryAgesOriginalPanel chart={chart}/></>);
  const [natal,direction]=screen.getAllByLabelText('盘面美术');
  fireEvent.click(natal);
  const option=within(screen.getByRole('listbox')).getByRole('option',{name:'中世纪盘'});
  fireEvent.pointerDown(option,{pointerType:'mouse'});
  fireEvent.click(option);
  expect(update).toHaveBeenCalledWith('wheelStyle','medieval');
  expect(direction).toHaveAttribute('data-value','medieval');
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="medieval"]')).toBeTruthy();
  chooseSelectElementValue(direction,'northIndian');
  expect(natal).toHaveTextContent('北印度盘');
  expect(screen.getByLabelText('行星年龄本命盘').querySelector('[data-art="northIndian"]')).toBeTruthy();
 });

 it('方盘的手机位置列表与盘面一样保留角点和完整度数',()=>{
  const squareChart={...chart,result:{...chart.result,chart:{...chart.result.chart,objects:[...objects,
   {id:'Asc',lon:90,sign:'Cancer',signlon:0},{id:'MC',lon:0,sign:'Aries',signlon:0},
  ]},lots:[{id:'Pars Spirit',name:'灵点',lon:42,sign:'Taurus',signlon:12}]}};
  localStorage.setItem('horosa.astro.visibleStars',JSON.stringify(['Sun']));
  localStorage.setItem('horosa.astro.visibleLots',JSON.stringify(['Pars Spirit']));
  localStorage.setItem('horosa.astro.chartDisplay',JSON.stringify([2,16,32,128,256]));
  localStorage.setItem('globalSetup',JSON.stringify({wheelArt:'southIndian'}));
  render(<AstroPlanetaryAgesOriginalPanel chart={squareChart}/>);
  const positions=screen.getByLabelText('手机星体位置');
  fireEvent.click(within(positions).getByText('查看星体位置'));
  const rows=within(positions).getAllByRole('listitem').map(row=>row.textContent);
  expect(rows).toHaveLength(4);
  expect(rows.some(row=>row?.includes('太阳')&&row.includes('15º 54′'))).toBe(true);
  expect(rows.some(row=>row?.includes('上升')&&row.includes('0º 00′'))).toBe(true);
  expect(rows.some(row=>row?.includes('天顶')&&row.includes('0º 00′'))).toBe(true);
  expect(rows.some(row=>row?.includes('灵点')&&row.includes('12º 00′'))).toBe(true);
 });

 it('各年龄边界按实际出生时刻切换，不要求昼夜属性',()=>{
  const source={params:chart.params,chart:{objects}};
  const transitions=[[4,'Moon','Mercury'],[14,'Mercury','Venus'],[22,'Venus','Sun'],[41,'Sun','Mars'],[56,'Mars','Jupiter'],[68,'Jupiter','Saturn']] as const;
  for(const [age,previous,next] of transitions){
   const before=buildPlanetaryAges(source,new Date(2000+age,0,1,11,59,59));
   const after=buildPlanetaryAges(source,new Date(2000+age,0,1,12));
   expect(before.bands.find(b=>b.active)?.planet).toBe(previous);
   expect(after.bands.find(b=>b.active)?.planet).toBe(next);
  }
  expect(buildPlanetaryAges({params:{},chart:{objects}}).curAge).toBeNull();
 });

 it('生日后切换年数档时更新当前年龄和主政阶段',()=>{
  vi.setSystemTime(new Date(2004,0,1,11,59,59));
  render(<AstroPlanetaryAgesOriginalPanel chart={chart}/>);
  expect(screen.getByText('当前年龄：约 3 岁')).toBeTruthy();
  expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')[0].textContent).toContain('月 · 当前');
  vi.setSystemTime(new Date(2004,0,1,12));
  fireEvent.click(screen.getByRole('radio',{name:'中年'}));
  expect(screen.getByText('当前年龄：约 4 岁')).toBeTruthy();
  expect(within(screen.getByLabelText('人生七阶段')).getAllByRole('listitem')[1].textContent).toContain('水 · 当前');
 });
});
