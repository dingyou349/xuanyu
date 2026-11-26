import {readFileSync} from 'node:fs';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {VedicExtraTables} from '../src/renderers/vedic/VedicExtraTables';
import {VedicYogaRuleTable} from '../src/renderers/vedic/VedicYogaRuleTable';
import {VedicTransitEvents} from '../src/renderers/vedic/VedicTransitEvents';
import {VedicDashaDeck} from '../src/renderers/vedic/VedicDashaDeck';
import modules from './fixtures/module-results.json';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {clearIndiaTransitCache,getIndiaTransitEntry} from '../src/platform/india/indiaTransitStore';
import {buildIndiaTransitRequest} from '../src/platform/india/indiaTransit';
import {TechniqueVisibility} from '../src/pages/technique/TechniqueVisibility';
import {chooseOpenOption} from './helpers/select';

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const fixture=JSON.parse(readFileSync('../rust/horosa-india/test-data/india-tables-v314.json','utf8'));
const sample=fixture.cases[0],transit=fixture.transits[0];
const params={...transit.params,transitDate:'2024/04/05',indiaAyanamsa:'lahiri'};
const deferred=()=>{let resolve!:(v:any)=>void;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();indiaTableSettingsStore.save({transitPlanet:'Sun'});clearIndiaTransitCache();rpc.mockReset();rpc.mockResolvedValue({Result:transit.result,ResultCode:0});});
afterEach(()=>{cleanup();vi.restoreAllMocks();});

describe('3.14 India additional tables',()=>{
  it('adds the seventeenth Parashari page and places the rule table below the existing Yoga list',()=>{
    const chart={...(modules as any).india,jyotish:{...(modules as any).india.jyotish,extraTables:sample.extra,yogaTable:sample.yoga}};
    const {rerender}=render(<VedicDashaDeck chartObj={chart} chartParams={params}/>);
    expect(screen.getAllByRole('tab')).toHaveLength(17);
    fireEvent.click(screen.getByRole('tab',{name:'补充表'}));
    expect(screen.getByRole('table',{name:'Sphuta'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab',{name:'Yoga'}));
    expect(screen.getByText(/Yoga 瑜伽格局/)).toBeInTheDocument();
    expect(screen.getByRole('list',{name:'Yoga 判定条目'})).toBeInTheDocument();
    rerender(<VedicDashaDeck chartObj={chart} chartParams={{...params,indiaSchool:'kp'}}/>);
    expect(screen.queryByRole('tab',{name:'补充表'})).not.toBeInTheDocument();
  });
  it('shows all four complete D1 tables and switches both Dirah variants without an astronomical request',()=>{
    render(<VedicExtraTables data={sample.extra}/>);
    expect(screen.getAllByRole('table')).toHaveLength(4);
    expect(within(screen.getByRole('table',{name:'Graha Samaya'})).getAllByRole('row')).toHaveLength(sample.extra.samaya.length+1);
    expect(within(screen.getByRole('table',{name:'Sphuta'})).getAllByRole('row')).toHaveLength(8);
    fireEvent.click(screen.getByRole('combobox',{name:'Dirah 口径'}));chooseOpenOption('经典');
    expect(indiaTableSettingsStore.read().dirahVariant).toBe('classic');
    const first=sample.extra.dirahClassic[0];
    expect(within(screen.getByRole('table',{name:'Dirah Bala'})).getAllByRole('row')[1]).toHaveTextContent(String(first.sum));
    expect(rpc).not.toHaveBeenCalled();
  });
  it('keeps all 111 rules and their original conditions, with independent variant and scope preferences',()=>{
    render(<VedicYogaRuleTable data={sample.yoga}/>);
    const hits=sample.yoga.rows.filter((r:any)=>r.hit).length;
    expect(screen.getByRole('list',{name:'Yoga 判定条目'}).children).toHaveLength(hits);
    fireEvent.click(screen.getByRole('combobox',{name:'Yoga 显示'}));chooseOpenOption('全部 111 条');
    expect(screen.getByRole('list',{name:'Yoga 判定条目'}).children).toHaveLength(111);
    fireEvent.click(screen.getByRole('combobox',{name:'Yoga 口径'}));chooseOpenOption('经典');
    const different=sample.yoga.rows.find((r:any)=>r.classicCond&&r.classicCond!==r.cond);
    if(different)expect(screen.getByText(different.classicCond)).toBeInTheDocument();
    expect(indiaTableSettingsStore.read()).toMatchObject({yogaTableVariant:'classic',yogaTableScope:'all'});
    expect(rpc).not.toHaveBeenCalled();
  });
  it('explains unavailable polar Sphuta while keeping the other three calculated tables',()=>{
    render(<VedicExtraTables data={{...sample.extra,polar:true,sphuta:[]}}/>);
    expect(screen.getAllByRole('table')).toHaveLength(3);
    expect(screen.getByText(/Sphuta 无法给出/)).toBeInTheDocument();
    expect(screen.getByText(/宫位分按 Porphyry/)).toBeInTheDocument();
  });
});

describe('India source-bound transit events',()=>{
  it('reuses a successful scan after remount and never scans while hidden',async()=>{
    const {rerender}=render(<TechniqueVisibility.Provider value={false}><VedicTransitEvents params={params}/></TechniqueVisibility.Provider>);
    expect(rpc).not.toHaveBeenCalled();
    rerender(<TechniqueVisibility.Provider value><VedicTransitEvents params={params}/></TechniqueVisibility.Provider>);
    expect(await screen.findByRole('table',{name:'穿界时刻'})).toHaveTextContent('2024-04-13 15:34');
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('astroextra/transitevents',expect.objectContaining({transitStart:'2024/04/05',transitPlanet:'Sun'}));
    rerender(<TechniqueVisibility.Provider value>{null}</TechniqueVisibility.Provider>);
    rerender(<TechniqueVisibility.Provider value><VedicTransitEvents params={params}/></TechniqueVisibility.Provider>);
    await screen.findByRole('table',{name:'穿界时刻'});expect(rpc).toHaveBeenCalledTimes(1);
    expect(getIndiaTransitEntry(buildIndiaTransitRequest(params))?.result).toEqual(transit.result);
  });
  it('removes old rows and rejects a late scan after changing birth source or range',async()=>{
    const old=deferred(),next=deferred();rpc.mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
    const {rerender}=render(<VedicTransitEvents params={params}/>);
    await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(1));
    const newParams={...params,date:'1990/01/01'};
    rerender(<VedicTransitEvents params={newParams}/>);
    await waitFor(()=>expect(rpc).toHaveBeenCalledTimes(2));
    await act(async()=>old.resolve({Result:transit.result}));
    expect(screen.queryByRole('table',{name:'穿界时刻'})).not.toBeInTheDocument();
    await act(async()=>next.resolve({Result:transit.result}));
    await screen.findByRole('table',{name:'穿界时刻'});
    fireEvent.click(screen.getByRole('combobox',{name:'穿界范围'}));chooseOpenOption('30 天');
    expect(screen.queryByRole('table',{name:'穿界时刻'})).not.toBeInTheDocument();
    expect(indiaTableSettingsStore.read().transitDays).toBe(30);
  });
  it('provides a manual retry, rejects malformed results, and never labels them as a ready table',async()=>{
    rpc.mockResolvedValueOnce({Result:{rows:[],days:90,total:3,truncated:false}});
    render(<VedicTransitEvents params={params}/>);
    expect(await screen.findByRole('alert')).toHaveTextContent('行数');
    expect(screen.queryByRole('table',{name:'穿界时刻'})).not.toBeInTheDocument();
    expect(rpc).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button',{name:'重试穿界'}));
    await screen.findByRole('table',{name:'穿界时刻'});expect(rpc).toHaveBeenCalledTimes(2);
  });
});
