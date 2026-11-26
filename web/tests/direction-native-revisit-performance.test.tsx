import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroGivenYearOriginalPanel} from '../src/direction/AstroGivenYearOriginalPanel';
import {AstroSolarLunarReturnOriginalPanel} from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import {AstroProfectionOriginalPanel} from '../src/direction/AstroProfectionOriginalPanel';
import {AstroSolarArcOriginalPanel} from '../src/direction/AstroSolarArcOriginalPanel';
import {AstroReturnTimelineOriginalPanel} from '../src/direction/AstroReturnTimelineOriginalPanel';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {setDirectionCalculationCacheSource} from '../src/direction/directionCalculationCache';
import {chooseSelectValue} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/renderers/AstroWheel',()=>({AstroWheel:()=> <div>结果星盘</div>}));
vi.mock('../src/direction/AstroReturnComparisonWheel',()=>({AstroReturnComparisonWheel:()=> <div>结果星盘</div>}));
vi.mock('../src/direction/ReturnMobilePositions',()=>({ReturnMobilePositions:()=>null}));
const sourceId='revisit-natal';
const natal:any={calculationId:sourceId,kind:'astrology',params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:320}],houses:[]}}};
const result={date:'2026-01-01 12:00:00',pos:{lat:30,lon:120},
 chart:{objects:[{id:'Sun',lon:281}],aspects:[]},
 dirParams:{date:'2026-01-01',time:'12:00:00',zone:'+08:00'},
 dirChart:{chart:{objects:[{id:'Sun',lon:281}],houses:[]},lots:[]}};
type Kind='solar_arc'|'profection'|'transits'|'solar'|'lunar';
function panel(kind:Kind,chart:any,session:any,onSessionChange:(session:any)=>void){
 const props={chart,chartParams:chart.params,savedSession:session,onSessionChange};
 if(kind==='solar_arc')return <AstroSolarArcOriginalPanel {...props}/>;
 if(kind==='profection')return <AstroProfectionOriginalPanel {...props}/>;
 if(kind==='transits')return <AstroGivenYearOriginalPanel {...props}/>;
 return <AstroSolarLunarReturnOriginalPanel {...props} type={kind}/>;
}
const cases:Kind[]=['solar_arc','profection','transits','solar','lunar'];
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();
 setDirectionCalculationCacheSource(null);setDirectionCalculationCacheSource(sourceId);
 rpc.mockReset().mockResolvedValue(result);
});
afterEach(()=>setDirectionCalculationCacheSource(null));

it.each(cases)('%s 切走再回来时展示计算结果并复用同一请求',async kind=>{
 let session:any;
 const save=(value:any)=>{session=value;};
 const first=render(panel(kind,natal,undefined,save));
 await screen.findByText('结果星盘');
 expect(rpc).toHaveBeenCalledTimes(1);
 expect(session).toBeTruthy();
 first.unmount();
 render(panel(kind,natal,session,save));
 await screen.findByText('结果星盘');
 expect(rpc).toHaveBeenCalledTimes(1);
});

it('太阳弧更改参数、主动确定和切换本命代次都使用新计算',async()=>{
 let session:any;
 const save=(value:any)=>{session=value;};
 const view=render(panel('solar_arc',natal,undefined,save));
 await screen.findByText('结果星盘');
 chooseSelectValue('太阳弧相位容许度','3');
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
 expect(rpc.mock.calls[1][1].params.asporb).toBe(3);
 fireEvent.click(screen.getByRole('button',{name:'确定'}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(3));
 view.unmount();
 const next={...natal,calculationId:'new-natal'};
 setDirectionCalculationCacheSource(next.calculationId);
 render(panel('solar_arc',next,session,save));
 await screen.findByText('结果星盘');
 expect(rpc).toHaveBeenCalledTimes(4);
});

it('太阳弧失败的结果不复用，重新进入可重试',async()=>{
 rpc.mockResolvedValueOnce({chart:{}}).mockResolvedValue(result);
 let session:any;
 const save=(value:any)=>{session=value;};
 const first=render(panel('solar_arc',natal,undefined,save));
 expect(await screen.findByRole('alert')).toHaveTextContent('计算结果缺少星体位置');
 first.unmount();
 render(panel('solar_arc',natal,session,save));
 await screen.findByText('结果星盘');
 expect(rpc).toHaveBeenCalledTimes(2);
});

it('太阳弧空星体结果不会在再次进入时被当作有效缓存',async()=>{
 rpc.mockResolvedValueOnce({...result,chart:{objects:[],aspects:[]}}).mockResolvedValue(result);
 let session:any;
 const save=(value:any)=>{session=value;};
 const first=render(panel('solar_arc',natal,undefined,save));
 await screen.findByText('结果星盘');
 first.unmount();
 render(panel('solar_arc',natal,session,save));
 await screen.findByText('结果星盘');
 expect(rpc).toHaveBeenCalledTimes(2);
});

it('回归轴切走再回来时复用完整年表，改变年数时计算新范围',async()=>{
 rpc.mockImplementation(async(_endpoint,request)=>({rows:Array.from({length:request.params.count},(_,i)=>{
  const year=request.params.startYear+i;
  return {year,solarReturn:{datetime:`${year}-01-01 10:00:00`},lunarReturn:{datetime:`${year}-01-15 10:00:00`},
   solarAsc:{id:'Asc',lon:7.23},lunarAsc:{id:'Asc',lon:52.83}};
 })}));
 const first=render(<AstroReturnTimelineOriginalPanel chart={natal}/>);
 await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
 expect(rpc).toHaveBeenCalledTimes(1);
 first.unmount();
 render(<AstroReturnTimelineOriginalPanel chart={natal}/>);
 const table=await screen.findByRole('table',{name:'太阳月亮返照时间轴'});
 expect(table.querySelectorAll('tbody tr')).toHaveLength(12);
 expect(rpc).toHaveBeenCalledTimes(1);
 fireEvent.change(screen.getByLabelText('回归轴年数'),{target:{value:'2'}});
 await waitFor(()=>expect(table.querySelectorAll('tbody tr')).toHaveLength(2));
 expect(rpc).toHaveBeenCalledTimes(2);
});

it('主限法切走再回来时复用事件表，修改流派后重新计算',async()=>{
 rpc.mockResolvedValue({pdlist:[[8.4,'N_Sun_0','N_Mercury_0','Z','1998-05-29 12:00:00']],
  count:1,projection:'ptolemy',limitations:[]});
 const first=render(<AstroPrimaryDirectionTable chart={natal} chartParams={natal.params}/>);
 await screen.findAllByText('1998-05-29 12:00:00');
 expect(rpc).toHaveBeenCalledTimes(1);
 first.unmount();
 render(<AstroPrimaryDirectionTable chart={natal} chartParams={natal.params}/>);
 await screen.findAllByText('1998-05-29 12:00:00');
 expect(rpc).toHaveBeenCalledTimes(1);
 chooseSelectValue('主限流派','hellenistic');
 fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
 await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
});
