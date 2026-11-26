import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,within} from '@testing-library/react';
import {balbillusV313 as oracle} from './fixtures/v313-fixtures';
import {
 BALBILLUS_YEAR_TYPES,buildBalbillusChildren,buildBalbillusContext,
 buildBalbillusRoots,buildBalbillusSnapshotText,
} from '../src/ai/original/astro/balbillus';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';
import {loadTechniqueSnapshot,__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';
import {writePlanetHouseInfo} from '../src/renderers/astroSettings/planetHouseInfoStore';
import {chooseOpenValue,chooseSelectValue,openSelect} from './helpers/select';

// The separately bundled reference uses the same isolation for these shared
// helpers. Their text has its own tests and is not part of this oracle.
vi.mock('../src/ai/original/astro/astroAiSnapshot',()=>({
 buildPredictiveBirthHeaderLines:()=>[],buildCurrentMomentLines:()=>[],buildMethodNoteLines:()=>[],
}));

const pick=(n:any)=>({key:n.key,planet:n.planet,level:n.level,startDays:n.startDays,
 durDays:n.durDays,startDate:n.startDate,durYears:n.durYears,isLeaf:n.isLeaf});
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});

describe('Balbillus 3.13 原版源码对照',()=>{
 it('逐项覆盖六种年制、两种距离、三种铺法、七个起始星和三个日期边界',()=>{
  expect(BALBILLUS_YEAR_TYPES).toEqual(oracle.yearTypes);
  for(const expected of oracle.cases){
   const chart=oracle.charts.find(c=>c.name===expected.chart)!;
   const ctx=buildBalbillusContext(chart,expected.opts);
   const roots=buildBalbillusRoots(ctx);
   const children=roots.slice(0,3).map((n:any)=>buildBalbillusChildren(ctx,n));
   const grandchildren=children[0]?.[0]?buildBalbillusChildren(ctx,children[0][0]):[];
   const id=JSON.stringify({chart:expected.chart,...expected.opts});
   expect(ctx.order,id).toEqual(expected.order);
   expect(roots.map(pick),id).toEqual(expected.roots);
   expect(children.map((nodes:any[])=>nodes.map(pick)),id).toEqual(expected.children);
   expect(grandchildren.map(pick),id).toEqual(expected.grandchildren);
   if('snapshot' in expected)expect(buildBalbillusSnapshotText(chart,expected.opts),id).toBe(expected.snapshot);
  }
 });

 it('页面切换铺法会更新子限和快照，四项设置可重新打开',()=>{
  const chart=oracle.charts[0];
  const view=render(<AstroBalbillusOriginalPanel chart={chart}/>);
  openSelect('巴尔比卢斯年制');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['solar','sidereal','hellenistic','abumashar','mashaallah','bija']);
  chooseOpenValue('solar');
  openSelect('巴尔比卢斯子限铺法');
  expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(['once','cycle','fill']);
  chooseOpenValue('once');
  const openFirst=()=>{
   const root=screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
   fireEvent.click(within(root).getByRole('button',{name:/展开 第1层 第1段/}));
   return root;
  };
  let root=openFirst();
  expect(root.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(7);
  chooseSelectValue('巴尔比卢斯子限铺法','cycle');
  root=openFirst();
  expect(root.querySelectorAll('[data-balbillus-level="2"]')).toHaveLength(13);
  expect(loadTechniqueSnapshot('balbillus')?.content).toContain('子限=循环');
  chooseSelectValue('巴尔比卢斯子限铺法','fill');
  root=openFirst();
  const nodes=root.querySelectorAll('[data-balbillus-level="2"]');
  expect(nodes).toHaveLength(7);
  expect(nodes[6].textContent).toContain('8.95 年');
  chooseSelectValue('巴尔比卢斯年制','bija');
  chooseSelectValue('巴尔比卢斯擢升距算法','forward');
  chooseSelectValue('巴尔比卢斯起运星','Moon');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({
   balbillusYearType:'bija',balbillusMode:'forward',balbillusStartPlanet:'Moon',balbillusSubRule:'fill',
  });
  expect(loadTechniqueSnapshot('balbillus')?.content).toContain('Bija 修正年');
  view.unmount();render(<AstroBalbillusOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯年制'})).toHaveAttribute('data-value','bija');
  expect(screen.getByRole('combobox',{name:'巴尔比卢斯子限铺法'})).toHaveAttribute('data-value','fill');
 });

 it('全局行星宫位开关在主限与展开的子限中实时生效',()=>{
  const source=oracle.charts[0];
  const chart={...source,chart:{...source.chart,objects:source.chart.objects.map(o=>o.id==='Sun'?{...o,house:'House1',ruleHouses:['House10']}:o)}};
  render(<AstroBalbillusOriginalPanel chart={chart}/>);
  const root=screen.getByRole('tree').querySelector('[data-balbillus-level="1"]') as HTMLElement;
  fireEvent.click(within(root).getByRole('button',{name:/展开 第1层 第1段/}));
  expect(root.textContent).not.toContain('1th; 10R');
  act(()=>writePlanetHouseInfo(true));
  expect(root.textContent?.match(/1th; 10R/g)).toHaveLength(2);
  act(()=>writePlanetHouseInfo(false));
  expect(root.textContent).not.toContain('1th; 10R');
 });
});
