import {chooseSelectValue} from './helpers/select';
import React from 'react';
import {act, fireEvent, render, screen, waitFor, within} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {AstroPersianOriginalPanel} from '../src/direction/AstroPersianOriginalPanel';
import {buildPersianHits} from '../src/direction/persianSymbolicOriginal';
import {buildPersianDirectedSnapshotText,directedAgeYears} from '../src/ai/original/astro/persianDirectedSnapshot';
import {__resetTechniqueSnapshots, resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {writeAstroMeaning} from '../src/renderers/astroSettings/astroMeaningStore';
import fixtures from './fixtures/ai-minor-fixtures.json';
import oracle from './fixtures/ai-persian-v313-oracle.json';

const api=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:api}));
const src=(fixtures as any).cases.balbillus.chartObj;
const chart={params:src.params,result:{chart:src.chart}};
const response={ageYears:36,rateKey:'persian',direction:'direct',chart:{objects:[{id:'Sun',lon:36}],aspects:[]},natalChart:{chart:{objects:[{id:'Sun',lon:10}],houses:[]}}};
const dispatch=()=>{const detail={module:'persiandirected',snapshotText:''};window.dispatchEvent(new CustomEvent('horosa:refresh-module-snapshot',{detail}));return detail;};
beforeEach(()=>{__resetTechniqueSnapshots();localStorage.clear();vi.useFakeTimers({toFake:['Date']});vi.setSystemTime(new Date('2026-10-31T00:00:00Z'));api.mockReset().mockResolvedValue(response);});
afterEach(()=>vi.useRealTimers());

it('应期日期按参考端四舍五入到民用整日，表格与快照共用',()=>{
 const c={params:{birth:'1990-05-18 00:00:00'},chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:0.142}],houses:[]}};
 const hit=buildPersianHits(c,{rateKey:'persian',direction:'direct'}).find(x=>x.promittor==='Sun'&&x.significator==='Moon'&&x.aspect===0);
 expect(hit?.date).toBe('1990-07-09');
 expect(buildPersianDirectedSnapshotText(c,{rateKey:'persian',direction:'direct',datetime:'2026-11-01 08:00:00'})).toContain('| 0.14 | 1990-07-09 |');
});

it('三种速率与顺逆在现代、改历日和跨纪元的日期与参考源一致',()=>{
 for(const c of oracle.cases){
  expect(buildPersianHits(c.chart,{rateKey:c.rate as any,direction:c.direction as any,maxYears:5})).toEqual(c.hits);
  expect(directedAgeYears(c.chart.params.birth,'0001-01-02 06:00:00')).toBeCloseTo(c.age,9);
 }
});

it('独立公元前纪元的旧档案快照与有符号出生时刻一致',()=>{
 const base={chart:{objects:[{id:'Sun',lon:0},{id:'Moon',lon:10}],houses:[]}};
 const signed={...base,params:{birth:'-0300-04-09 12:00:00'}};
 const separate={...base,params:{birth:'0300-04-09 12:00:00',ad:-1}};
 const dateTime={...base,params:{date:'0300/04/09',time:'12:00:00',options:{ad:-1}}};
 const opts={rateKey:'persian',direction:'direct',datetime:'-0290-04-09 12:00:00'};
 const expected=buildPersianDirectedSnapshotText(signed,opts);
 expect(expected).toContain('出生时间：-0300-04-09 12:00:00');
 expect(expected).toContain('当前向运年龄：');
 expect(buildPersianDirectedSnapshotText(separate,opts)).toBe(expected);
 expect(buildPersianDirectedSnapshotText(dateTime,opts)).toBe(expected);
});

it('旧公元前档案在面板切换年龄后刷新正确的快照',async()=>{
 const old={...chart,params:{...chart.params,date:'0300/04/09',time:'10:00:00',birth:'0300-04-09 10:00:00',ad:-1}};
 render(<AstroPersianOriginalPanel chart={old}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',old)).not.toBeNull());
 fireEvent.change(screen.getByLabelText('波斯向运目标年龄'),{target:{value:'1'}});
 await waitFor(()=>expect(dispatch().snapshotText).toContain('当前向运年龄：1 岁'));
 expect(dispatch().snapshotText).toContain('出生时间：-0300-04-09 10:00:00');
});

it('公元前年份不足四位时刷新及保存的目标时间采用参考端格式',async()=>{
 const session={date:'-0290-04-09',time:'12:00',step:'4m' as const,rate:'persian' as const,direction:'direct' as const,orb:1,nodeRetrograde:false,maxYears:90};
 render(<AstroPersianOriginalPanel chart={chart} savedSession={session}/>);
 await waitFor(()=>expect(api).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({datetime:'-290-04-09 12:00'})})));
 await waitFor(()=>expect(dispatch().snapshotText).toContain('按推运时间 -290-04-09 12:00:00'));
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)?.content).toBe(dispatch().snapshotText.trim());
});

it('刷新返回当前完整快照，并对更改中的参数停用旧快照',async()=>{
 render(<AstroPersianOriginalPanel chart={chart}/>);
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',chart)).not.toBeNull());
 const detail=dispatch();
 expect(detail.snapshotText).toContain('[波斯向运（Persian Directed）]');
 expect(detail.snapshotText).toContain('按推运时间 2026-11-01 08:00:00');
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)?.content).toBe(detail.snapshotText.trim());
 let finish!:(x:typeof response)=>void;
 const pending=new Promise<typeof response>(resolve=>{finish=resolve;});
 api.mockReturnValueOnce(pending);
 chooseSelectValue('波斯向运方向','converse');
 expect(resolveTechniqueSnapshotForChart('persiandirected',chart)).toBeNull();
 expect(dispatch().snapshotText).toBe('');
 await act(async()=>{finish({...response,direction:'converse'});await pending;});
 await waitFor(()=>expect(resolveTechniqueSnapshotForChart('persiandirected',chart)?.content).toContain('逆向(Converse)'));
});

it('应期表中的星体释义受全局开关控制，支持聚焦查看',async()=>{
 localStorage.setItem('globalSetup',JSON.stringify({showAstroMeaning:1}));
 render(<AstroPersianOriginalPanel chart={chart}/>);
 const table=await screen.findByRole('table',{name:'波斯向运应期年表'});
 const sun=within(table).getAllByRole('button',{name:'太阳释义'})[0];
 fireEvent.focus(sun);
 expect(screen.getByRole('tooltip').textContent).toContain('只有我，没有对立');
 act(()=>writeAstroMeaning(false));
 expect(screen.queryByRole('tooltip')).toBeNull();
 expect(within(table).queryByRole('button',{name:'太阳释义'})).toBeNull();
});

it('手机星位清单分别显示实际本命和向运星体',async()=>{
 render(<AstroPersianOriginalPanel chart={chart}/>);
 await screen.findByRole('img',{name:'波斯向运双盘：内圈本命，外圈向运'});
 const list=screen.getByLabelText('手机星体位置');
 expect(list.querySelector('[aria-label="原命盘（内圈）"]')?.textContent).toContain('白羊 10º 0′');
 expect(list.querySelector('[aria-label="波斯向运盘（外圈）"]')?.textContent).toContain('金牛 6º 0′');
});
