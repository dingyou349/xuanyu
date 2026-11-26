import React from 'react';
import {beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroMichonPanel} from '../src/direction/AstroMichonPanel';
import fixture from '../../rust/horosa-western/test-data/directed-figures-v3132.json';
import {chooseSelectValue} from './helpers/select';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc',()=>({invokeAstroPredictiveNative:rpc}));
vi.mock('../src/ai/techniqueSnapshots',()=>({saveTechniqueSnapshot:vi.fn(),invalidateTechniqueSnapshot:vi.fn()}));
const params={date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:'40n43',lon:'73w45',hsys:1,zodiacal:0};
const chart={kind:'astrology',params,result:{chart:{objects:[{id:'Sun',lon:280}],houses:[]},params}};
const result=fixture.cases.find(c=>c.name==='michon_default')!.expected;
beforeEach(()=>{localStorage.clear();rpc.mockReset().mockResolvedValue(result);});

it('将叠合和互动作为独立结果卡，标记有族叠合并按原版分组',async()=>{
 render(<AstroMichonPanel chart={chart}/>);
 const region=screen.getByRole('complementary',{name:'双黄道设置与结果'});
 const superpositions=await within(region).findByRole('table',{name:'双黄道叠合'});
 const ring=screen.getByRole('img',{name:'双黄道图'});
 expect(ring.querySelector('.michon-inner-orbit')).toHaveAttribute('r','80');
 expect(within(region).getByText(/有族叠合.*\/ 12/)).toBeInTheDocument();
 expect(within(region).getByText('口径说明')).toBeInTheDocument();
 const hit=result.superpositions!.find(s=>s.family!=='no')!;
 const row=within(superpositions).getByRole('row',{name:new RegExp(`^${hit.n} `)});
 expect(row).toHaveClass('michon-family-hit');
 expect(within(row).getByTitle(/谐/)).toBeInTheDocument();
 const interactions=within(region).getByRole('table',{name:'双黄道互动'});
 expect(within(interactions).getAllByRole('columnheader')).toHaveLength(3);
 expect(within(interactions).getByRole('columnheader',{name:'回归守护 · 族'})).toBeInTheDocument();
 const count=within(interactions).getAllByRole('row').length;
 chooseSelectValue('双黄道互动表','all');
 await waitFor(()=>expect(within(interactions).getAllByRole('row')).toHaveLength(67));
 expect(count).toBeLessThan(67);
 expect(rpc).toHaveBeenCalledTimes(1);
});
