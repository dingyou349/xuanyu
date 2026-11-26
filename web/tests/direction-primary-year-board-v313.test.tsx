import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>true,invokeUniversalBackendRpc:native.invoke}));
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30N15',lon:'120E10'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const result={pdlist:[[8.4,'N_Sun_0','N_Mercury_0','Z','1998-05-29 12:00:00']],count:1,projection:'ptolemy',limitations:[]};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();native.invoke.mockReset().mockResolvedValue(result);});
afterEach(()=>cleanup());

it('桌面清空年数并继续输入后按实际显示值请求',async()=>{
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await screen.findByRole('button',{name:'已同步'});
 const input=document.querySelector('.horosa-pd-toolbar .pd-number-input') as HTMLInputElement;
 fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});
 expect(input.value).toBe('1');
 fireEvent.change(input,{target:{value:'12.5'}});
 expect(input.value).toBe('13');
 fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
 await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdYears:13})})));
});

it('手机年数与桌面一致归一化并发送显示值',async()=>{
 render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
 await screen.findByRole('button',{name:'已同步'});
 const ribbon=document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement;
 fireEvent.click(within(ribbon).getByRole('button',{name:/参数/}));
 const drawer=within(screen.getByRole('dialog',{name:'主限法运算参数配置'}));
 const input=drawer.getByLabelText('手机主限年数') as HTMLInputElement;
 fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});
 expect(input.value).toBe('1');
 fireEvent.change(input,{target:{value:'12.5'}});
 expect(input.value).toBe('13');
 fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
 await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdYears:13})})));
});
