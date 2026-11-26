import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {year129V313 as oracle} from './fixtures/v313-fixtures';
import snapshotOracle from './fixtures/ai-yearsystem129-v313-oracle.json';
import {computeYearSystem129,yearSystem129OptionsLine,buildYearSystem129SnapshotText} from '../src/ai/original/astro/yearSystem129';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {loadTechniqueSnapshot,__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';
import {chooseOpenValue,openSelect} from './helpers/select';

beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});
afterEach(()=>vi.useRealTimers());

describe('129 年系统 3.13 原版源码对照',()=>{
 it('比较年制、顺序、子限铺法、起始星及三组历法边界的完整表格',()=>{
  for(const expected of oracle.cases){
   const chart=oracle.charts.find(c=>c.name===expected.chart)!;
   const actual=computeYearSystem129(chart,expected.opts);
   const id=JSON.stringify({chart:expected.chart,...expected.opts});
   expect(actual.order,id).toEqual(expected.order);
   expect(actual.rows,id).toEqual(expected.rows);
   expect(yearSystem129OptionsLine(chart,expected.opts),id).toBe(expected.optionsLine);
  }
 });

 it('完整 AI 快照与新版源程序和冻结时间一致',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date(snapshotOracle.frozenNow));
  expect(buildYearSystem129SnapshotText(snapshotOracle.chart,snapshotOracle.opts)).toBe(snapshotOracle.expected);
 });

 it('四组控件改变结果与快照并在重新打开后保留',()=>{
  const chart=oracle.charts[0];
  const view=render(<AstroYearSystem129OriginalPanel chart={chart}/>);
  for(const [name,values,chosen] of [
   ['129年系统起始星',['sect','Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'],'sect'],
   ['129年系统次序',['zodiacal','chaldean'],'chaldean'],
   ['129年系统年制',['solar','sidereal','hellenistic','abumashar','mashaallah','bija'],'hellenistic'],
   ['129年系统子限铺法',['days','proportional','equal'],'equal'],
  ] as const){
   openSelect(name);
   expect(screen.getAllByRole('option').map(o=>o.getAttribute('data-value'))).toEqual(values);
   chooseOpenValue(chosen);
  }
  const root=screen.getByRole('tree').querySelector('[data-year129-level="1"]') as HTMLElement;
  expect(root.textContent).toContain('19.00 年');
  fireEvent.click(within(root).getByRole('button',{name:/展开 第1段 太阳/}));
  expect(root.querySelectorAll('[data-year129-level="2"]')).toHaveLength(7);
  expect(loadTechniqueSnapshot('yearsystem129')?.content).toContain('七等分');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({
   ys129StartPlanet:'sect',ys129Order:'chaldean',ys129YearType:'hellenistic',ys129SubRule:'equal',
  });
  view.unmount();render(<AstroYearSystem129OriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'129年系统起始星'})).toHaveAttribute('data-value','sect');
  expect(screen.getByRole('combobox',{name:'129年系统子限铺法'})).toHaveAttribute('data-value','equal');
 });
});
