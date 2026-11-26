import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const response={pd:[[8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00']]};
beforeEach(()=>{localStorage.clear();sessionStorage.clear();rpc.mockReset().mockResolvedValue(response);});
afterEach(()=>cleanup());

async function desktopRate(){
 render(<AstroPrimaryDirectionTable chart={chart}/>);
 await screen.findByRole('button',{name:'已同步'});
 const group=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')]
  .find(e=>e.querySelector('label')?.textContent?.trim()==='度数Key')!;
 chooseSelectElementValue(screen.getByRole('combobox',{name:'主限时间钥匙'}),'User');
 return screen.getByLabelText('主限自定义时钥每年度数') as HTMLInputElement;
}

describe('主限自定义时钥 3.13',()=>{
 it('可逐字输入小数，失焦时限制范围并按显示值计算',async()=>{
  const input=await desktopRate();
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0'}});
  fireEvent.change(input,{target:{value:'0.'}});expect(input.value).toBe('0.');
  fireEvent.change(input,{target:{value:'0.25'}});fireEvent.blur(input);expect(input.value).toBe('0.25');
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'31'}});expect(input.value).toBe('31');
  fireEvent.blur(input);expect(input.value).toBe('30.00');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:30})})));
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0.0001'}});fireEvent.blur(input);
  expect(input.value).toBe('0.001');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({pdTimeKeyCustom:0.001})})));
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  fireEvent.focus(input);fireEvent.keyDown(input,{key:'ArrowUp'});expect(input.value).toBe('2.51');
  fireEvent.keyDown(input,{key:'ArrowDown'});expect(input.value).toBe('2.50');
 });
 it('清空已指定速率时显示默认值，发送未指定；继续输入 3 得到 13',async()=>{
  const input=await desktopRate();
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});expect(input.value).toBe('1');
  fireEvent.blur(input);expect(input.value).toBe('1.00');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:undefined})})));
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});expect(input.value).toBe('1');
  fireEvent.change(input,{target:{value:'13'}});fireEvent.blur(input);expect(input.value).toBe('13.00');
  fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});expect(input.value).toBe('1');
  fireEvent.change(input,{target:{value:''}});expect(input.value).toBe('');
  fireEvent.keyDown(input,{key:'ArrowUp'});expect(input.value).toBe('1.01');
  fireEvent.change(input,{target:{value:'31'}});fireEvent.keyDown(input,{key:'ArrowDown'});expect(input.value).toBe('1.00');
  fireEvent.change(input,{target:{value:'0'}});fireEvent.keyDown(input,{key:'ArrowUp'});expect(input.value).toBe('1.01');
  fireEvent.change(input,{target:{value:'-'}});fireEvent.keyDown(input,{key:'ArrowUp'});expect(input.value).toBe('1.02');
 });
 it('桌面自定义速率紧随度数 Key，Shift 方向键以 0.1 步进',async()=>{
  const input=await desktopRate();
  expect(input.closest('.pd-tool-group')?.querySelector('label')?.textContent).toBe('度数Key');
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  fireEvent.focus(input);fireEvent.keyDown(input,{key:'ArrowUp',shiftKey:true});expect(input.value).toBe('2.60');
  fireEvent.keyDown(input,{key:'ArrowDown',shiftKey:true});expect(input.value).toBe('2.50');
  fireEvent.change(input,{target:{value:'0.02'}});fireEvent.keyDown(input,{key:'ArrowDown',shiftKey:true});expect(input.value).toBe('0.001');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdTimeKeyCustom:0.001})})));
 });
 it('鼠标步进以最后有效速率为基准，限制上下边界',async()=>{
  const input=await desktopRate();
  const up=screen.getByRole('button',{name:'增加主限自定义时钥每年度数'});
  const down=screen.getByRole('button',{name:'减少主限自定义时钥每年度数'});
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'31'}});
  fireEvent.pointerDown(up,{button:0,pointerId:1});fireEvent.pointerUp(up,{button:0,pointerId:1});expect(input.value).toBe('2.51');
  fireEvent.change(input,{target:{value:'0'}});
  fireEvent.pointerDown(down,{button:0,pointerId:2});fireEvent.pointerUp(down,{button:0,pointerId:2});expect(input.value).toBe('2.50');
  fireEvent.change(input,{target:{value:'0.001'}});fireEvent.blur(input);expect(down).toBeDisabled();
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'30'}});fireEvent.blur(input);expect(up).toBeDisabled();
 });
 it('高精度速率步进不丢弃原有小数位',async()=>{
  const input=await desktopRate();
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0.123456789123'}});
  fireEvent.keyDown(input,{key:'ArrowUp'});expect(input.value).toBe('0.133456789123');
  fireEvent.keyDown(input,{key:'ArrowUp',shiftKey:true});expect(input.value).toBe('0.233456789123');
  const down=screen.getByRole('button',{name:'减少主限自定义时钥每年度数'});
  fireEvent.pointerDown(down,{button:0,pointerId:1});fireEvent.pointerUp(down,{button:0,pointerId:1});
  expect(input.value).toBe('0.223456789123');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdTimeKeyCustom:0.223456789123})})));
 });
 it('按住步进后松开会停止重复',async()=>{
  const input=await desktopRate();
  const up=screen.getByRole('button',{name:'增加主限自定义时钥每年度数'});
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'2.5'}});fireEvent.blur(input);
  vi.useFakeTimers();
  try{
   fireEvent.pointerDown(up,{button:0,pointerId:1});expect(input.value).toBe('2.51');
   act(()=>vi.advanceTimersByTime(600));expect(input.value).toBe('2.52');
   act(()=>vi.advanceTimersByTime(200));expect(input.value).toBe('2.53');
   fireEvent.pointerUp(up,{button:0,pointerId:1});
   act(()=>vi.advanceTimersByTime(1000));expect(input.value).toBe('2.53');
  }finally{vi.useRealTimers();}
 });
 it('手机参数面板按相同范围处理并提交',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  fireEvent.click(within(document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement).getByRole('button',{name:'参数'}));
  const drawer=within(screen.getByRole('dialog',{name:'主限法运算参数配置'}));
  chooseSelectElementValue(drawer.getByLabelText('手机主限时间钥匙'),'User');
  const input=drawer.getByLabelText('手机主限自定义时钥每年度数') as HTMLInputElement;
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0'}});fireEvent.blur(input);
  expect(input.value).toBe('0.001');
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',expect.objectContaining({
   params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:0.001})})));
 });
});
