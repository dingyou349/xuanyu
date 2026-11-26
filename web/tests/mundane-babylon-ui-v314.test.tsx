import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:mocks.rpc}));
import {MundaneCycleTables} from '../src/renderers/mundane/MundaneCycleTables';
import {BabylonSkyCards} from '../src/renderers/babylon/BabylonSkyCards';
import {mundaneCycleSettingsStore} from '../src/platform/mundane/mundaneCycleSettings';
import {MUNDANE_CYCLE_TABLES} from '../src/platform/mundane/mundaneCycleText';
import {clearMundaneCycleCache} from '../src/platform/mundane/mundaneCycleStore';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
const read=(name:string)=>JSON.parse(readFileSync(resolve(process.cwd(),`../rust/horosa-western/test-data/${name}-v314.json`),'utf8'));
const mundane=read('mundane-cycles'),babylon=read('babylon-tables');
const params={date:'1990/01/01',time:'12:04:37',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:3};
beforeEach(()=>{localStorage.clear();mundaneCycleSettingsStore.reset();clearMundaneCycleCache();clearBabylonSkyCache();mocks.rpc.mockReset();
  mocks.rpc.mockImplementation(async(endpoint,request)=>({Result:endpoint.endsWith('babylontables')?babylon.cases[0].result:mundane.cases.find((c:any)=>c.result.table===request.table&&c.result.variant===(request.variant||'improved'))!.result}));
});
describe('v3.14 rendered mundane tables',()=>{
  it('uses saved case choices and years without overwriting current page preferences',async()=>{
    const settings={...mundaneCycleSettingsStore.read(),cycleTable:'worldYears'};
    const onSettingsChange=vi.fn(),onYearsChange=vi.fn();
    render(<MundaneCycleTables {...{params,active:true,settings,years:{startYear:1991},onSettingsChange,onYearsChange} as any}/>);
    await screen.findByRole('table',{name:'世界年表结果'});
    expect(mocks.rpc).toHaveBeenLastCalledWith('astroextra/mundanecycles',expect.objectContaining({table:'worldYears',startYear:1991}));
    expect(mundaneCycleSettingsStore.read().cycleTable).toBe('conjunctions');
    fireEvent.change(screen.getByLabelText('年份'),{target:{value:'1992'}});
    fireEvent.keyDown(screen.getByLabelText('年份'),{key:'Enter'});
    expect(onYearsChange).toHaveBeenLastCalledWith({startYear:1992});
  });
  it('renders all fourteen real table column sets and keeps all direction rows reachable',async()=>{
    render(<MundaneCycleTables params={params} active />);
    await screen.findByRole('table',{name:'大中小合结果'});
    for(const def of MUNDANE_CYCLE_TABLES){
      act(()=>mundaneCycleSettingsStore.save({cycleTable:def.value}));
      const table=await screen.findByRole('table',{name:`${def.label}结果`});
      if(def.value==='worldYears'||def.value==='weather')expect(within(table).getAllByRole('columnheader').length).toBe(def.value==='worldYears'?20:4);
      else expect(within(table).getAllByRole('columnheader').length).toBeGreaterThan(1);
      if(def.value==='directions'){
        expect(within(table).getAllByRole('row')).toHaveLength(51);
        fireEvent.click(screen.getByRole('button',{name:'下一页'}));expect(screen.getByText(/第 51/)).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button',{name:'末页'}));expect(screen.getByRole('button',{name:'下一页'})).toBeDisabled();
      }
    }
    expect(mocks.rpc).toHaveBeenCalledTimes(14);
  });
  it('commits year edits on blur or Enter, and hides the previous table while options are pending',async()=>{
    render(<MundaneCycleTables params={params} active />);await screen.findByRole('table',{name:'大中小合结果'});
    fireEvent.change(screen.getByLabelText('起始年'),{target:{value:'-501'}});expect(mocks.rpc).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText('起始年'),{key:'Enter'});
    await waitFor(()=>expect(mocks.rpc).toHaveBeenLastCalledWith('astroextra/mundanecycles',expect.objectContaining({startYear:-501,targetTime:'12:04:37'})));
    mocks.rpc.mockImplementationOnce(()=>new Promise(()=>{}));
    act(()=>mundaneCycleSettingsStore.save({cycleTable:'worldYears'}));
    expect(screen.queryByRole('table',{name:'大中小合结果'})).not.toBeInTheDocument();expect(screen.getByRole('status')).toHaveTextContent('计算中');
  });
  it('rejects late results after a source change, provides manual retry and does no work while hidden',async()=>{
    let finish!:(v:any)=>void;mocks.rpc.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));
    const text=vi.fn();const view=render(<MundaneCycleTables params={params} active={false} onText={text} />);expect(mocks.rpc).not.toHaveBeenCalled();
    view.rerender(<MundaneCycleTables params={params} active onText={text} />);await waitFor(()=>expect(mocks.rpc).toHaveBeenCalledTimes(1));
    mocks.rpc.mockRejectedValueOnce(Error('离线'));
    view.rerender(<MundaneCycleTables params={{...params,time:'13:00:00'}} active onText={text} />);await screen.findByRole('alert');
    await act(async()=>{finish({Result:mundane.cases[0].result});await Promise.resolve();});expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button',{name:'重试周期表'}));await screen.findByRole('table');
    expect(text).toHaveBeenLastCalledWith(expect.objectContaining({text:expect.stringContaining('[世运周期表]')}));
    view.rerender(<MundaneCycleTables params={{...params,time:'13:00:00'}} active={false} onText={text} />);expect(text).toHaveBeenLastCalledWith(null);
  });
});
describe('v3.14 Babylon sky cards',()=>{
  it('shows the seven paths and 26-star clock only in graphical astronomy, and all goal/phenomena rows in the almanac',async()=>{
    const view=render(<BabylonSkyCards params={params} active section="mulapin" />);
    const paths=await screen.findByRole('table',{name:'本盘七曜所行之道(实算赤纬)'});
    expect(within(paths).getAllByRole('row')).toHaveLength(8);
    expect(within(screen.getByRole('table',{name:'本盘 ziqpu 星钟(26 星,出生时刻)'})).getAllByRole('row')).toHaveLength(27);
    view.rerender(<BabylonSkyCards params={params} active section="almanac" />);
    expect(within(await screen.findByRole('table',{name:'本盘目标年实算(回推时刻与本时刻对比)'})).getAllByRole('row')).toHaveLength(9);
    expect(screen.getByText(/本盘周期现象/)).toBeInTheDocument();expect(screen.getAllByText(/高纬推迟/).length).toBeGreaterThan(0);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);
  });
  it('keeps partial unavailability explicit and distinguishes unknown visibility from invisible',async()=>{
    const r=structuredClone(babylon.cases[0].result);r.ziqpu=null;r.goalYear=null;r.phenomena[0].visible=null;r.phenomena[0].since=null;
    mocks.rpc.mockResolvedValue({Result:r});const view=render(<BabylonSkyCards params={params} active section="mulapin" />);
    await screen.findByRole('table');expect(screen.getByText('ziqpu 星钟暂未取到')).toBeInTheDocument();
    view.rerender(<BabylonSkyCards params={params} active section="almanac" />);
    await screen.findByText('出生时可见度未算出');expect(screen.getByText('目标年取数暂未取到')).toBeInTheDocument();
  });
});
