import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {setTimedMoment} from './helpers/timedPredictive';

const rpc=vi.hoisted(()=>vi.fn());
const saveSnapshot=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/minorSnapshotPersist',()=>({saveMinorSnapshot:saveSnapshot}));
const chart={params:{birth:'2000-02-29 06:34:00',date:'2000-02-29',time:'06:34:00',zone:'+08:00',lat:'40n43',lon:'74w00'},result:{chart:{objects:[{id:'Sun',lon:10},{id:'Moon',lon:70}],houses:[],angles:[]}}};
function setMoment(year:string,month:string,day:string,hour:string,minute:string){
 setTimedMoment('波斯向运',year,month,day,hour,minute);
}
async function expectTime(datetime:string){
 await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime})})));
}
beforeEach(()=>{
 localStorage.clear();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-29T16:15:37Z'));
 saveSnapshot.mockReset();rpc.mockReset().mockResolvedValue({ageYears:26,rateKey:'persian',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:{objects:[{id:'Sun',lon:10}]}}});
});
afterEach(()=>vi.useRealTimers());

describe('波斯向运步进边界',()=>{
 it.each([
  ['+08:00','2000','2','29','6','38','2000-02-29 06:34','6','28','2000-02-29 06:32'],
  ['-05:00','2000','2','28','17','38','2000-02-28 17:34','17','28','2000-02-28 17:32'],
  ['+05:30','2000','2','29','4','8','2000-02-29 04:04','3','58','2000-02-29 04:02'],
 ])('%s 的减号允许到达出生边界但不能再退；更早时刻仍可编辑并向后推进',async(zone,year,month,day,hour,minute,boundary,earlyHour,earlyMinute,forward)=>{
  render(<AstroPersianOriginalPanel chart={{...chart,params:{...chart.params,zone}}}/>);
  setMoment(year,month,day,hour,minute);
  chooseSelectValue('波斯向运步长','4m');
  fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
  await expectTime(boundary);
  const count=rpc.mock.calls.length;
  fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
  expect(rpc.mock.calls.length).toBe(count);
  expect(screen.getByRole('button',{name:'波斯向运时间选择'})).toHaveTextContent(boundary);
  setMoment(year,month,day,earlyHour,earlyMinute);
  await expectTime(`${year}-${month.padStart(2,'0')}-${day.padStart(2,'0')} ${earlyHour.padStart(2,'0')}:${earlyMinute.padStart(2,'0')}`);
  fireEvent.click(screen.getByLabelText('波斯向运向后一步'));
  await expectTime(forward);
 });
 it('从 1583 年按年后退进入改历缺失日时落在十月二十日',async()=>{
  const natal={...chart,params:{...chart.params,birth:'1500-01-01 12:00:00',date:'1500-01-01',time:'12:00:00'}};
  render(<AstroPersianOriginalPanel chart={natal}/>);
  setMoment('1583','10','10','23','59');
  chooseSelectValue('波斯向运步长','1y');
  fireEvent.click(screen.getByLabelText('波斯向运向前一步'));
  await expectTime('1582-10-20 23:59');
 });
});
