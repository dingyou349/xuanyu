import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroKeypointsOriginalPanel} from '../src/direction/AstroClassicalDerivedOriginalPanels';
import {ChartDisplayOptions} from '../src/renderers/astroSettings/ChartDisplayOptions';
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import {chooseSelectValue} from './helpers/select';

const objects=[['Sun',15],['Moon',100],['Mercury',160],['Venus',330],['Mars',285],['Jupiter',95],['Saturn',200]]
 .map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects,angles:[{id:'Asc',lon:180}],isDiurnal:true}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();});
afterEach(()=>vi.useRealTimers());

describe('数字相位 v3.12',()=>{
 it('显示七星位置数及完整 120 年位置／小年激活和因数',()=>{
  render(<AstroKeypointsOriginalPanel chart={chart}/>);
  const header=screen.getByRole('heading',{name:'数字相位推运 120 年关键点 · 小年因数激活'}).closest('header');
  expect(header?.contains(screen.getByLabelText('数字相位释放点'))).toBe(true);
  const positions=screen.getAllByTestId('keypoints-position');
  expect(positions).toHaveLength(7);
  expect(positions[0].textContent).toContain('第10座·小年18');
  expect(positions[1].textContent).toContain('第1座·小年13');
  const rows=screen.getAllByTestId('keypoints-row');
  expect(rows).toHaveLength(120);
  expect(rows[0].textContent).toContain('质');
  expect(rows[9].textContent).toContain('2×5');
  expect(rows[119].textContent).toContain('120');
  expect(screen.queryByLabelText('数字相位扫描年限')).toBeNull();
 });
 it('数字相位快照绑定本命来源，换盘后不继续提供旧正文',()=>{
  render(<AstroKeypointsOriginalPanel chart={chart}/>);
  expect(loadTechniqueSnapshot('keypoints')?.meta?.sourceSignature).toBe(sourceSignature(chart));
  expect(resolveTechniqueSnapshotForChart('keypoints',chart)).not.toBeNull();
  const changed={...chart,params:{...chart.params,lon:'121e16'}};
  expect(resolveTechniqueSnapshotForChart('keypoints',changed)).toBeNull();
 });
 it('身／命起点切换并保存，同时保留其他技法设置',()=>{
  localStorage.setItem('horosa.direction.settings.v1',JSON.stringify({v:1,values:{yearBand:'mean'}}));
  const view=render(<AstroKeypointsOriginalPanel chart={chart}/>);
  chooseSelectValue('数字相位释放点','body');
  expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第7座·小年18');
  expect(JSON.parse(localStorage.getItem('horosa.direction.settings.v1')!).values).toMatchObject({yearBand:'mean',keypointsMode:'body'});
  view.unmount();render(<AstroKeypointsOriginalPanel chart={chart}/>);
  expect(screen.getByRole('combobox',{name:'数字相位释放点'})).toHaveAttribute('data-value','body');
 });
 it('无出生日期或只有部分星位仍以真实数据计算；缺释放点不生成',()=>{
  const sparse={params:{},chart:{objects:[{id:'Moon',lon:100},{id:'Sun',lon:15}]}};
  const view=render(<AstroKeypointsOriginalPanel chart={sparse}/>);
  expect(screen.getAllByTestId('keypoints-position')).toHaveLength(2);
  expect(screen.getAllByTestId('keypoints-row')).toHaveLength(120);
  chooseSelectValue('数字相位释放点','body');
  expect(screen.queryByTestId('keypoints-row')).toBeNull();
  expect(screen.getByRole('status').textContent).toContain('释放点');
  view.rerender(<AstroKeypointsOriginalPanel chart={{params:{},chart:{objects:sparse.chart.objects,houseMap:{House1:{lon:180}}}}}/>);
  expect(screen.getAllByTestId('keypoints-position')).toHaveLength(2);
 });
 it('无效黄经不变成零度，仍可使用有效落座度数或上升宫头',()=>{
  const sparse={params:{},chart:{objects:[{id:'Moon',lon:'bad',sign:'Cancer',signlon:10},{id:'Sun',lon:''},{id:'Asc',lon:'bad'}],houseMap:{House1:{lon:180}}}};
  render(<AstroKeypointsOriginalPanel chart={sparse}/>);
  expect(screen.getAllByTestId('keypoints-position')).toHaveLength(1);
  expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第1座·小年13');
  chooseSelectValue('数字相位释放点','body');
  expect(screen.getAllByTestId('keypoints-position')[0].textContent).toContain('第10座·小年13');
 });
 it('当前年龄只高亮真实出生资料，换盘和刷新快照使用当前起点',()=>{
  vi.useFakeTimers();vi.setSystemTime(new Date(2026,0,1,11,0,0));
  const view=render(<AstroKeypointsOriginalPanel chart={chart}/>);
  const row=(age:string)=>screen.getAllByTestId('keypoints-row').find(e=>e.dataset.age===age)!;
  expect(row('25').className).toContain('is-current');
  expect(row('26').className).not.toContain('is-current');
  chooseSelectValue('数字相位释放点','body');
  const detail:{module:string;snapshotText?:string}={module:'keypoints'};
  window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));
  expect(detail.snapshotText).toContain('释放点=命（上升起）');
  expect(loadTechniqueSnapshot('keypoints')?.content).toContain('| 120 |');
  view.rerender(<AstroKeypointsOriginalPanel chart={{...chart,params:{}}}/>);
  expect(screen.getAllByTestId('keypoints-row').some(e=>e.className.includes('is-current'))).toBe(false);
 });
 it('星位挂钩使用共享释义设置',()=>{
  render(<><ChartDisplayOptions/><AstroKeypointsOriginalPanel chart={chart}/></>);
  fireEvent.click(screen.getByRole('checkbox',{name:'是否显示星 / 宫 / 座 / 相释义'}));
  fireEvent.focus(within(screen.getAllByTestId('keypoints-position')[0]).getByRole('button',{name:'太阳释义'}));
  expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 });
});
