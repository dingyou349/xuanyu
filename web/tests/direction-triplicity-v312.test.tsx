import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroTriplicityOriginalPanel} from '../src/direction/AstroClassicalTimeLordsOriginalPanels';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {buildTriplicityPeriods} from '../src/ai/original/astro/triplicityRulers';
import {chooseSelectValue} from './helpers/select';

const objects=[
 {id:'Sun',lon:15,house:1},{id:'Moon',lon:100,house:2},
 {id:'Mercury',lon:160,house:3},{id:'Venus',lon:330,house:4},
 {id:'Mars',lon:285,house:5},{id:'Jupiter',lon:95,house:7},
 {id:'Saturn',lon:200,house:12,movedir:'Retrograde'},
];
const chart={params:{birth:'1990-01-01 12:00:00'},result:{chart:{objects,isDiurnal:true}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});

describe('三分主星 v3.12 选项与人生阶段',()=>{
 it('展示参考的三张阶段卡、品质与十二宫象征',()=>{
  render(<AstroTriplicityOriginalPanel chart={chart}/>);
  const header=screen.getByRole('heading',{name:'三分主星推运 区间光体三分主星 · 人生阶段'}).closest('header');
  expect(header?.contains(screen.getByLabelText('三分主星人生划分'))).toBe(true);
  expect(header?.contains(screen.getByRole('radio',{name:'多罗特三主（昼/夜/共同）'}))).toBe(true);
  const cards=screen.getAllByTestId('triplicity-period');
  expect(cards).toHaveLength(3);
  expect(cards[0].textContent).toContain('主三分主星');
  expect(cards[0].textContent).toContain('0–25 岁');
  expect(cards[0].textContent).toContain('1990-01-01 ~ 2015-01-01');
  expect(cards[0].textContent).toContain('第1宫 · 角宫·旺');
  expect(cards[0].textContent).toContain('入旺');
  expect(cards[2].textContent).toContain('逆行');
  expect(screen.getAllByTestId('triplicity-house-signification')).toHaveLength(12);
  expect(screen.getByText(/欲求\/喜好·前1\/3生/)).toBeTruthy();
 });
 it('三分主星快照绑定本命来源，换盘后不继续提供旧正文',()=>{
  render(<AstroTriplicityOriginalPanel chart={chart}/>);
  expect(loadTechniqueSnapshot('triplicityrulers')?.meta?.sourceSignature).toBe(sourceSignature(chart));
  expect(resolveTechniqueSnapshotForChart('triplicityrulers',chart)).not.toBeNull();
  const changed={...chart,params:{...chart.params,lon:'121e16'}};
  expect(resolveTechniqueSnapshotForChart('triplicityrulers',changed)).toBeNull();
 });
 it('日夜、水象及全部体系和划分法按参考输出',()=>{
  const night={...chart,result:{chart:{objects,isDiurnal:false}}};
  render(<AstroTriplicityOriginalPanel chart={night}/>);
  fireEvent.click(screen.getByRole('radio',{name:'托勒密二主（昼/夜）'}));
  expect(screen.getAllByTestId('triplicity-period')).toHaveLength(1);
  expect(screen.getAllByTestId('triplicity-period')[0].textContent).toContain('三分主星（贯穿）');
  fireEvent.click(screen.getByRole('radio',{name:'托勒密·水象变体'}));
  expect(screen.getAllByTestId('triplicity-period')).toHaveLength(2);
  expect(screen.getAllByTestId('triplicity-period')[1].textContent).toContain('月');
  fireEvent.click(screen.getByRole('radio',{name:'多罗特三主（昼/夜/共同）'}));
  chooseSelectValue('三分主星人生划分','halves');
  const cards=screen.getAllByTestId('triplicity-period');
  expect(cards).toHaveLength(3);
  expect(cards[0].textContent).toContain('0–38 岁');
  expect(cards[2].textContent).toContain('协作主星（贯穿）');
  expect(cards[2].textContent).toContain('0–75 岁');
 });
 it('读取本命体系，保存划分和小数寿命但不保存体系',()=>{
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({v:1,values:{yearBand:'greatest',triplicityDivision:'halves',triplicityLifespan:75.5}}));
  const source={...chart,params:{...chart.params,triplicity:'Ptolemaic'}};
  const view=render(<AstroTriplicityOriginalPanel chart={source}/>);
  expect(screen.getByRole('radio',{name:'托勒密二主（昼/夜）'}).getAttribute('aria-checked')).toBe('true');
  expect(screen.getByRole('combobox',{name:'三分主星人生划分'})).toHaveAttribute('data-value','halves');
  const life=screen.getByLabelText('三分主星年限') as HTMLInputElement;
  expect(life.value).toBe('75.5');expect(life.min).toBe('30');expect(life.max).toBe('120');
  fireEvent.change(life,{target:{value:'80.5'}});
  fireEvent.click(screen.getByRole('radio',{name:'多罗特三主（昼/夜/共同）'}));
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values)
   .toMatchObject({yearBand:'greatest',triplicityDivision:'halves',triplicityLifespan:80.5});
  view.unmount();render(<AstroTriplicityOriginalPanel chart={source}/>);
  expect(screen.getByRole('radio',{name:'托勒密二主（昼/夜）'}).getAttribute('aria-checked')).toBe('true');
  expect((screen.getByLabelText('三分主星年限') as HTMLInputElement).value).toBe('80.5');
 });
 it('流派镜像补缺，本命体系变更时同步而用户临时选择可保留',()=>{
  const view=render(<AstroTriplicityOriginalPanel chart={chart} tripSystem="Ptolemaic"/>);
  const pressed=(name:string)=>screen.getByRole('radio',{name}).getAttribute('aria-checked');
  expect(pressed('托勒密二主（昼/夜）')).toBe('true');
  fireEvent.click(screen.getByRole('radio',{name:'托勒密·水象变体'}));
  view.rerender(<AstroTriplicityOriginalPanel chart={{...chart}} tripSystem="Ptolemaic"/>);
  expect(pressed('托勒密·水象变体')).toBe('true');
  view.rerender(<AstroTriplicityOriginalPanel chart={{...chart,params:{...chart.params,triplicity:'Dorothean'}}} tripSystem="Ptolemaic"/>);
  expect(pressed('多罗特三主（昼/夜/共同）')).toBe('true');
  view.rerender(<AstroTriplicityOriginalPanel chart={{...chart,params:{...chart.params,triplicity:'PtolemaicWaterVariant'}}} tripSystem="Ptolemaic"/>);
  expect(pressed('托勒密·水象变体')).toBe('true');
 });
 it('寿命无效输入不写入设置，失焦后约束到可用范围',()=>{
  render(<AstroTriplicityOriginalPanel chart={chart}/>);
  const input=screen.getByLabelText('三分主星年限') as HTMLInputElement;
  fireEvent.change(input,{target:{value:'125'}});
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')||'{"values":{}}').values.triplicityLifespan).toBeUndefined();
  fireEvent.blur(input);
  expect(input.value).toBe('120');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.triplicityLifespan).toBe(120);
 });
 it('出生日期缺失仍显示阶段，不推定昼夜；换盘与快照刷新使用新资料',()=>{
  const dateLess={params:{},chart:{objects,isDiurnal:true}};
  const view=render(<AstroTriplicityOriginalPanel chart={dateLess}/>);
  expect(screen.getAllByTestId('triplicity-period')).toHaveLength(3);
  expect(screen.getAllByTestId('triplicity-period')[0].textContent).not.toContain('1990');
  view.rerender(<AstroTriplicityOriginalPanel chart={{params:{},chart:{objects}}}/>);
  expect(screen.queryByTestId('triplicity-period')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('昼夜');
  const next={params:{date:'2010-01-01',time:'12:00:00',triplicity:'PtolemaicWaterVariant'},chart:{objects,isDiurnal:false}};
  view.rerender(<AstroTriplicityOriginalPanel chart={next}/>);
  expect(screen.getByRole('radio',{name:'托勒密·水象变体'}).getAttribute('aria-checked')).toBe('true');
  const detail:{module:string;snapshotText?:string}={module:'triplicityrulers'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('2010-01-01');
  expect(loadTechniqueSnapshot('triplicityrulers')?.content).toContain('十二宫三分主星象征');
 });
 it('共享释义开关作用于阶段星体',()=>{
  render(<><ChartDisplayOptions/><AstroTriplicityOriginalPanel chart={chart}/></>);
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(screen.getAllByTestId('triplicity-period')[0]).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
 it('AI 与界面使用的同一引擎保留民用历历史日期',()=>{
  const result=buildTriplicityPeriods({params:{birth:'-0044-03-15 12:00:00'},chart:{objects,isDiurnal:true}},{system:'Dorothean',division:'thirds',lifespan:75}) as unknown as {periods:Array<{fromDate:string}>}|null;
  expect(result?.periods[0].fromDate).toBe('-0044-03-15');
 });
});
