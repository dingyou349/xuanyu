import React from 'react';
import {beforeEach,expect,it,vi} from 'vitest';
import {render,screen,waitFor} from '@testing-library/react';
import {PrimaryDirChartPanel} from '../src/direction/AstroPrimarySkyOriginalPanels';
import {readOriginalPdSettings} from '../src/direction/pdOriginalSettings';
import {writePdSession} from '../src/direction/pdSettingsSession';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/original/astro/primaryDirChartPersist',()=>({savePrimaryDirChartSnapshotFor:vi.fn()}));
const objects=[{id:'Asc',lon:10},{id:'Sun',lon:90}];
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},chart:{objects,houses},predictives:{primaryDirection:[]}};
beforeEach(()=>{sessionStorage.clear();localStorage.clear();rpc.mockReset().mockResolvedValue({arc:10,date:'1990-01-02 12:00:00',chart:{objects,houses}});});

it('主限表未指定自定义速率进入法盘时显示默认一度并保持同步',async()=>{
 const settings={...readOriginalPdSettings(chart,{},false),pdTimeKey:'User',pdTimeKeyCustom:null};
 writePdSession(chart.params,settings,1);
 expect(readOriginalPdSettings(chart,{}).pdTimeKeyCustom).toBeNull();
 render(<PrimaryDirChartPanel chart={chart}/>);
 expect((await screen.findByLabelText('自定义每年度数') as HTMLInputElement).value).toBe('1.00');
 expect(await screen.findByRole('button',{name:'已同步'})).toBeDisabled();
 await waitFor(()=>expect(rpc).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
  method:'primary_directed_chart',params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:1})})));
});
