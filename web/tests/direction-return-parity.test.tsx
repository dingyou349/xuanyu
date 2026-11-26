import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {AstroReturnTimelineOriginalPanel} from '../src/direction/AstroReturnTimelineOriginalPanel';
const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'}};
function response(year:number,count:number){return {rows:Array.from({length:count},(_,i)=>({year:year+i,solarReturn:{datetime:`${year+i}-01-01 10:00:00`},lunarReturn:{datetime:`${year+i}-01-15 10:00:00`},solarAsc:{id:'Asc',lon:7.23},lunarAsc:{id:'Asc',lon:52.83}}))};}
beforeEach(()=>{rpc.mockReset().mockImplementation(async(_endpoint,args)=>response(args.params.startYear,args.params.count));});
describe('回归轴参考端行为',()=>{
 it('按命盘时区的当前年份自动生成，格式为十进制度',async()=>{
  vi.useFakeTimers({shouldAdvanceTime:true});vi.setSystemTime(new Date('2025-12-31T18:00:00Z'));
  try{
   render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
   await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
   expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({startYear:2026,count:12})}));
   expect(screen.getAllByText('牡羊 7.23°').length).toBe(12);
   expect(screen.getByRole('heading',{name:/回归轴/})).toBeTruthy();
   expect(screen.queryByRole('button',{name:'生成时间轴'})).toBeNull();
  }finally{vi.useRealTimers()}
 });
 it('换盘和输入变更期间，旧请求晚回不能覆盖新结果',async()=>{
  const pending:Array<{year:number,resolve:(x:any)=>void}>=[];
  rpc.mockImplementation((_endpoint,args)=>new Promise(resolve=>pending.push({year:args.params.startYear,resolve})));
  render(<AstroReturnTimelineOriginalPanel chart={chart}/>);
  await waitFor(()=>expect(pending.length).toBe(1));
  fireEvent.change(screen.getByLabelText('回归轴起始年'),{target:{value:'2024'}});
  await waitFor(()=>expect(pending.length).toBe(2));
  pending[1].resolve(response(2024,12));
  await screen.findByText('2024-01-01 10:00:00');
  pending[0].resolve(response(pending[0].year,12));
  await waitFor(()=>expect(screen.getByText('2024-01-01 10:00:00')).toBeTruthy());
 });
});
