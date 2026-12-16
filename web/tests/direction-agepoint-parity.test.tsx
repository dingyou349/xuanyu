import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import {AstroAgePointOriginalPanel} from '../src/direction/AstroAgePointOriginalPanel';

const native=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:native}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
const objects=['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Uranus','Neptune','Pluto','North Node','Pars Fortuna','Asc','MC','Desc','IC'].map((id,i)=>({id,lon:10+i}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects}}};
beforeEach(()=>{localStorage.clear();native.mockReset().mockResolvedValue({asc:22,kochCusps:[],maxAge:72,points:[{age:0,apLon:22,sign:'Aries',signlon:22,house:1,cuspCrossing:true}],crossings:[]});});
describe('年龄推进点桌面原版和本命来源',()=>{
 it('桌面显示新版设置和表格，默认请求72年',async()=>{
  render(<AstroAgePointOriginalPanel chart={chart}/>);
  await screen.findByRole('table');
  expect(native).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({apMaxAge:72,apEvents:'full'})}));
  expect(screen.getByRole('heading',{name:/年龄推进点/})).toBeTruthy();
  expect(screen.getByLabelText('年龄推进点年限')).toBeTruthy();
  expect(screen.queryByLabelText('Huber 目标年龄')).toBeNull();
  expect(screen.queryByLabelText('Huber 扫描年限')).toBeNull();
  expect(screen.getByText('0 岁')).toBeTruthy();
 });
 it('出生参数改变但本命尚未重算时，不使用旧本命七星发起计算',async()=>{
  render(<AstroAgePointOriginalPanel chart={chart} chartParams={{date:'1991/01/01'}}/>);
  expect(await screen.findByRole('status')).toHaveTextContent('本命出生日期与当前星盘不一致，需重新排盘');
  await waitFor(()=>expect(native).not.toHaveBeenCalled());
 });
});
