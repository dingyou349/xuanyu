import {chooseOpenValue,chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {act,cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {writePdSession} from '../src/direction/pdSettingsSession';

const native=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>true,
 invokeUniversalBackendRpc:native.invoke,
}));

const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',
 lat:'30N15',lon:'120E10'};
const chart={params,result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const result={pdlist:[[8.4,'N_Sun_0','N_Mercury_0','Z','1998-05-29 12:00:00']],
 count:1,projection:'ptolemy',limitations:[]};
function deferred<T>(){
 let resolve!:(value:T)=>void;
 const promise=new Promise<T>(r=>{resolve=r;});
 return {promise,resolve};
}
function openDrawer(){
 const ribbon=document.querySelector('.mobile-pd-compact-ribbon') as HTMLElement;
 fireEvent.click(within(ribbon).getByRole('button',{name:/参数/}));
 return within(screen.getByRole('dialog',{name:'主限法运算参数配置'}));
}

beforeEach(()=>{localStorage.clear();sessionStorage.clear();native.invoke.mockReset().mockResolvedValue(result);});
afterEach(()=>cleanup());

describe('主限法手机参数与真实计算',()=>{
 it('手机年数与桌面一样取整、限制范围并发送真实显示值',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole('button',{name:'已同步'});
  let drawer=openDrawer();
  let input=drawer.getByLabelText('手机主限年数') as HTMLInputElement;
  fireEvent.change(input,{target:{value:'12.5'}});
  expect(input.value).toBe('13');
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdYears:13})})));
  drawer=openDrawer();input=drawer.getByLabelText('手机主限年数') as HTMLInputElement;
  fireEvent.change(input,{target:{value:'0'}});fireEvent.blur(input);
  expect(input.value).toBe('1');
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdYears:1})})));
 });
 it('手机自定义时钥的越界值在失焦后按显示值计算',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole('button',{name:'已同步'});
  const drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限时间钥匙'),'User');
  const input=drawer.getByLabelText('手机主限自定义时钥每年度数') as HTMLInputElement;
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0'}});fireEvent.blur(input);
  expect(input.value).toBe('0.001');
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:0.001})})));
 });
 it('主限法盘应用的方法进入年表请求且不被本命盘旧方法覆盖',async()=>{
  const oldChart={...chart,params:{...params,pdMethod:'core_alchabitius'}};
  writePdSession(params,{pdMethod:'placidus',pdProjection:'placidus',pdFrame:'placidus'});
  render(<AstroPrimaryDirectionTable chart={oldChart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   'astro_predictive_native',expect.objectContaining({method:'primary_direction',
    params:expect.objectContaining({pdMethod:'placidus',pdProjection:'placidus',pdFrame:'placidus'})})));
 });
 it('手机可选全部计算框架和方向，换框架重置不兼容方向并按新参数计算',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledTimes(1));
  const drawer=openDrawer();
  const frame=drawer.getByLabelText('手机主限计算框架');
  const direction=drawer.getByLabelText('手机主限方向');
  fireEvent.click(frame);
  expect(screen.getAllByRole('option').map(x=>x.getAttribute('data-value'))).toEqual(['aspect','bounds','release']);
  fireEvent.click(frame);
  fireEvent.click(direction);
  expect(screen.getAllByRole('option').map(x=>x.getAttribute('data-value'))).toEqual(['0','1','4','2','3']);
  chooseOpenValue('3');
  expect(screen.getByText(/参数已变化或正在计算/)).toBeTruthy();
  chooseSelectElementValue(frame,'bounds');
  expect(direction).toHaveAttribute('data-value','0');
  fireEvent.click(direction);
  expect(screen.getByRole('option',{name:'界限顺时针（TermDirection）'})).toHaveAttribute('aria-disabled','true');
  fireEvent.click(direction);
  chooseSelectElementValue(frame,'aspect');
  chooseSelectElementValue(direction,'2');
  fireEvent.click(drawer.getByLabelText('手机主限逆推'));
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'160'}});
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   'astro_predictive_native',expect.objectContaining({method:'primary_direction',
    params:expect.objectContaining({pdFramework:'aspect',pdtype:2,pdConverse:0,pdYears:160})})));
 });

 it('手机可进入扩展及列设置，自定义时钥随请求发送',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledTimes(1));
  let drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限时间钥匙'),'User');
  fireEvent.change(drawer.getByLabelText('手机主限自定义时钥每年度数'),{target:{value:'2.5'}});
  fireEvent.click(drawer.getByRole('button',{name:'扩展设置'}));
  fireEvent.click(screen.getByRole('checkbox',{name:'映点'}));
  fireEvent.click(screen.getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   'astro_predictive_native',expect.objectContaining({params:expect.objectContaining({
    pdTimeKey:'User',pdTimeKeyCustom:2.5,pdAntiscia:1})})));
  drawer=openDrawer();
  fireEvent.click(drawer.getByRole('button',{name:'显示列设置'}));
  expect(screen.getByText('显示列')).toBeTruthy();
  fireEvent.change(screen.getByText('影响期(年)').parentElement!.querySelector('input')!,
   {target:{value:'1'}});
  expect((screen.getByText('影响期(年)').parentElement!.querySelector('input') as HTMLInputElement).value).toBe('1');
 });

 it('编辑保留上次年表但禁止事件联动，还原参数后恢复同步',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findAllByText('1998-05-29 12:00:00');
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
  const drawer=openDrawer();
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'150'}});
  fireEvent.click(drawer.getByRole('button',{name:'关闭主限参数'}));
  expect(screen.getByText(/参数已变化或正在计算/)).toBeTruthy();
  expect(screen.getAllByText('1998-05-29 12:00:00').length).toBeGreaterThan(0);
  expect(screen.getByRole('button',{name:'查看第1条主限事件法盘'})).toBeDisabled();
  expect(screen.getByLabelText('主限年龄轴真实计算上限')).toBeDisabled();
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  expect(native.invoke).toHaveBeenCalledTimes(1);
  const reopened=openDrawer();
  fireEvent.change(reopened.getByLabelText('手机主限年数'),{target:{value:'100'}});
  fireEvent.click(reopened.getByRole('button',{name:'关闭主限参数'}));
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
  expect(screen.getByRole('button',{name:'查看第1条主限事件法盘'})).toBeEnabled();
  expect(screen.getByLabelText('主限年龄轴真实计算上限')).toBeEnabled();
  expect(screen.queryByText(/参数已变化或正在计算/)).toBeNull();
  expect(native.invoke).toHaveBeenCalledTimes(1);
 });

 it('选项变更与还原都以实际已应用配置为准',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole('button',{name:'已同步'});
  let drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'1');
  fireEvent.click(drawer.getByRole('button',{name:'关闭主限参数'}));
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'0');
  fireEvent.click(drawer.getByRole('button',{name:'关闭主限参数'}));
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
  drawer=openDrawer();
  fireEvent.click(drawer.getByRole('button',{name:'扩展设置'}));
  const antiscion=screen.getByRole('checkbox',{name:'映点'});
  fireEvent.click(antiscion);
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  fireEvent.click(antiscion);
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
  expect(native.invoke).toHaveBeenCalledTimes(1);
 });

 it('急动平行只在世俗方向生效，切回黄道时隐藏选择但保留草稿',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findByRole('button',{name:'已同步'});
  let drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'1');
  fireEvent.click(drawer.getByRole('button',{name:'扩展设置'}));
  let option=screen.getByRole('checkbox',{name:'急动'});
  expect(option).not.toHaveAttribute('aria-disabled','true');fireEvent.click(option);expect(option).toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'关闭'}));
  drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'0');
  fireEvent.click(drawer.getByRole('button',{name:'扩展设置'}));
  option=screen.getByRole('checkbox',{name:'急动'});
  expect(option).toHaveAttribute('aria-disabled','true');expect(option).not.toBeChecked();
  expect(screen.getByRole('button',{name:'已同步'})).toBeDisabled();
  fireEvent.click(screen.getByRole('button',{name:'应用并重新计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdtype:0,pdRaptParallel:0})})));
  drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'1');
  fireEvent.click(drawer.getByRole('button',{name:'扩展设置'}));
  option=screen.getByRole('checkbox',{name:'急动'});
  expect(option).not.toHaveAttribute('aria-disabled','true');expect(option).toBeChecked();
 });

 it('正在计算时修改参数会丢弃迟到旧响应，直到按新参数重算',async()=>{
  const pending=deferred<typeof result>();
  native.invoke.mockReturnValueOnce(pending.promise);
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledTimes(1));
  let drawer=openDrawer();
  chooseSelectElementValue(drawer.getByLabelText('手机主限方向'),'1');
  await act(async()=>{pending.resolve(result);await pending.promise;});
  expect(screen.queryAllByText('1998-05-29 12:00:00')).toHaveLength(0);
  expect(screen.getByText(/参数已变化或正在计算/)).toBeTruthy();
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   'astro_predictive_native',expect.objectContaining({params:expect.objectContaining({pdtype:1})})));
  expect(await screen.findAllByText('1998-05-29 12:00:00')).not.toHaveLength(0);
 });

 it('重算途中再编辑时保留上次已应用表，不接受迟到结果',async()=>{
  const pending=deferred<typeof result>();
  const newer={...result,pdlist:[[9.5,'N_Moon_0','N_Sun_0','Z','1999-06-01 12:00:00']]};
  native.invoke.mockResolvedValueOnce(result).mockReturnValueOnce(pending.promise).mockResolvedValueOnce(newer);
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findAllByText('1998-05-29 12:00:00');
  let drawer=openDrawer();
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'150'}});
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledTimes(2));
  drawer=openDrawer();
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'160'}});
  fireEvent.click(drawer.getByRole('button',{name:'关闭主限参数'}));
  await act(async()=>{pending.resolve(newer);await pending.promise;});
  expect(screen.getAllByText('1998-05-29 12:00:00').length).toBeGreaterThan(0);
  expect(screen.queryAllByText('1999-06-01 12:00:00')).toHaveLength(0);
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await screen.findAllByText('1999-06-01 12:00:00');
  expect(native.invoke).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdYears:160})}));
 });

 it('重算失败后即使还原旧参数也不能将空表标记为已同步',async()=>{
  native.invoke.mockResolvedValueOnce(result).mockRejectedValueOnce(Error('服务暂不可用')).mockResolvedValueOnce(result);
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await screen.findAllByText('1998-05-29 12:00:00');
  let drawer=openDrawer();
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'150'}});
  fireEvent.click(drawer.getByRole('button',{name:'确定并计算'}));
  expect(await screen.findByRole('alert')).toHaveTextContent('服务暂不可用');
  drawer=openDrawer();
  fireEvent.change(drawer.getByLabelText('手机主限年数'),{target:{value:'100'}});
  fireEvent.click(drawer.getByRole('button',{name:'关闭主限参数'}));
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  expect(await screen.findByRole('button',{name:'已同步'})).toBeDisabled();
  expect(screen.getAllByText('1998-05-29 12:00:00').length).toBeGreaterThan(0);
 });
});
