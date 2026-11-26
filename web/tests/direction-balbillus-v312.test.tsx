import React from 'react';
import {beforeEach,describe,expect,it} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroClassicalTimeLordsOriginalPanels';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

const objects=[['Sun',15],['Moon',100],['Saturn',280],['Jupiter',180],['Mars',65],['Venus',220],['Mercury',25]]
 .map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});

describe('Balbillus 原版选项与五级树',()=>{
 it('默认只显示一级运期，按节点逐层展开且可同时查看不同分支',()=>{
  render(<AstroBalbillusOriginalPanel chart={chart}/>);
  const tree=screen.getByRole('tree',{name:'Balbillus 运期'});
  expect(tree.querySelectorAll('[data-balbillus-level="1"]').length).toBeGreaterThan(7);
  expect(tree.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(0);
  const first=tree.querySelector('[data-balbillus-level="1"]') as HTMLElement;
  expect(first.textContent).toContain('2000-01-01');
  expect(first.textContent).toContain('17.85 年');
  fireEvent.click(within(first).getByRole('button',{name:'展开 第1层 第1段 太阳'}));
  const second=first.querySelector('[data-balbillus-level="2"]') as HTMLElement;
  expect(second).toBeTruthy();
  expect(second.textContent).toContain('1.49 年');
  for(let level=2;level<5;level++){
   const item=first.querySelector(`[data-balbillus-level="${level}"]`) as HTMLElement;
   fireEvent.click(within(item).getAllByRole('button',{name:new RegExp(`展开 第${level}层`)})[0]);
  }
  const leaf=first.querySelector('[data-balbillus-level="5"]') as HTMLElement;
  expect(leaf).toBeTruthy();
  expect(within(leaf).queryByRole('button',{name:/展开 第5层/})).toBeNull();
  const other=tree.querySelectorAll('[data-balbillus-level="1"]')[1] as HTMLElement;
  fireEvent.click(within(other).getByRole('button',{name:/展开 第1层 第2段/}));
  expect(first.querySelector('[data-balbillus-level="5"]')).toBeTruthy();
  expect(other.querySelector('[data-balbillus-level="2"]')).toBeTruthy();
 });

 it('七个起始星、六种年制和两种距离口径参与计算并保存',()=>{
  render(<AstroBalbillusOriginalPanel chart={chart}/>);
  for(const [name,values,chosen] of [
   ['巴尔比卢斯起运星',['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'],'Sun'],
   ['巴尔比卢斯年制',['solar','sidereal','hellenistic','abumashar','mashaallah','bija'],'solar'],
   ['巴尔比卢斯擢升距算法',['nearest','forward'],'nearest'],
  ] as const){
   openSelect(name);
   expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(values);
   chooseOpenValue(chosen);
  }
  expect(screen.queryByLabelText('巴尔比卢斯递归层数')).toBeNull();
  expect(screen.queryByLabelText('巴尔比卢斯最大年限')).toBeNull();
  chooseSelectValue('巴尔比卢斯擢升距算法','forward');
  const tree=screen.getByRole('tree',{name:'Balbillus 运期'});
  expect((tree.querySelector('[data-balbillus-level="1"]') as HTMLElement).textContent).toContain('0.15 年');
  chooseSelectValue('巴尔比卢斯年制','hellenistic');
  chooseSelectValue('巴尔比卢斯起运星','Moon');
  expect((tree.querySelector('[data-balbillus-level="1"]') as HTMLElement).textContent).toContain('月');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values)
   .toMatchObject({balbillusStartPlanet:'Moon',balbillusYearType:'hellenistic',balbillusMode:'forward'});
  const snapshot=loadTechniqueSnapshot('balbillus')?.content||'';
  expect(snapshot).toContain('埃及 / 希腊化年（360 日）');
  expect(snapshot).toContain('顺黄道距（forward）');
 });

 it('重新打开使用保存设置并保留其他技法选项',()=>{
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({v:1,values:{yearBand:'greatest',balbillusStartPlanet:'Mars',balbillusYearType:'hellenistic',balbillusMode:'forward'}}));
  const view=render(<AstroBalbillusOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯起运星'})).toHaveAttribute('data-value','Mars');
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯年制'})).toHaveAttribute('data-value','hellenistic');
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯擢升距算法'})).toHaveAttribute('data-value','forward');
  chooseSelectValue('巴尔比卢斯起运星','Venus');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values.yearBand).toBe('greatest');
  view.unmount();render(<AstroBalbillusOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯起运星'})).toHaveAttribute('data-value','Venus');
 });

 it('部分真实星体也能计算，缺日期不虚构日期，完全无盘不造树',()=>{
  const partial={params:{},result:{chart:{objects:[{id:'Sun',lon:15},{id:'Moon',lon:100}]}}};
  const view=render(<AstroBalbillusOriginalPanel chart={partial}/>);
  const tree=screen.getByRole('tree',{name:'Balbillus 运期'});
  expect(tree.querySelectorAll('[data-balbillus-level="1"]').length).toBeGreaterThan(1);
  expect(tree.textContent).toContain('-');
  view.rerender(<AstroBalbillusOriginalPanel chart={{}}/>);
  expect(screen.queryByRole('tree')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('本命');
 });

 it('黄经无效时使用真实落座度数，换盘后收起旧分支并刷新快照',()=>{
  const partial={params:{date:'2000-01-01',time:'12:00:00'},chart:{objects:[{id:'Sun',lon:'',sign:'Aries',signlon:15}]}};
  const view=render(<AstroBalbillusOriginalPanel chart={partial}/>);
  const first=screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
  expect(first.textContent).toContain('17.85 年');
  fireEvent.click(within(first).getByRole('button',{name:/展开 第1层/}));
  expect(first.querySelector('[data-balbillus-level="2"]')).toBeTruthy();
  const next={params:{date:'2010-01-01',time:'12:00:00'},chart:{objects:[{id:'Sun',lon:19}]}};
  view.rerender(<AstroBalbillusOriginalPanel chart={next}/>);
  const tree=screen.getByRole('tree');
  expect(tree.querySelector('[data-balbillus-level="2"]')).toBeNull();
  expect(tree.textContent).toContain('2010-01-01');
  const detail:{module:string;snapshotText?:string}={module:'balbillus'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('2010-01-01');
  expect(detail.snapshotText).not.toContain('2000-01-01');
 });

 it('每级星体符号随共享释义开关显示说明',()=>{
  render(<><ChartDisplayOptions/><AstroBalbillusOriginalPanel chart={chart}/></>);
  const tree=screen.getByRole('tree',{name:'Balbillus 运期'});
  expect(within(tree).queryByRole('button',{name:'太阳释义'})).toBeNull();
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(tree).getAllByRole('button',{name:'太阳释义'})[0]);
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
});
