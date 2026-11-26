import {chooseSelectValue} from './helpers/select';
import {chooseSelectElementValue} from './helpers/select';
import React from 'react';
import {beforeEach,describe,expect,it,vi} from 'vitest';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroPrimaryDirectionTable} from '../src/direction/AstroPrimaryDirectionTable';
import {PdColumnModal} from '../src/direction/components/PdModals';

const rpc=vi.hoisted(()=>vi.fn());
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:rpc}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30N00',lon:'120E00'},
 result:{chart:{objects:[{id:'Sun',lon:15}]}}};
const response={pd:[[8.5,'N_Saturn_0','N_Sun_0','Z','1998-07-01 12:00:00']]};

beforeEach(()=>{cleanup();localStorage.clear();rpc.mockReset().mockResolvedValue(response);});
describe('主限表格设置与原版一致',()=>{
 it('桌面年数取整并限制范围，显示与实际计算一致',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const input=document.querySelector('.horosa-pd-toolbar .pd-number-input') as HTMLInputElement;
  fireEvent.change(input,{target:{value:'12.5'}});
  expect(input.value).toBe('13');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdYears:13})})));
  fireEvent.change(input,{target:{value:'0'}});fireEvent.blur(input);
  expect(input.value).toBe('1');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdYears:1})})));
 });
 it('桌面自定义时钥在失焦后收敛到参考端范围并按显示值计算',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await screen.findByRole('button',{name:'已同步'});
  const group=[...document.querySelectorAll('.horosa-pd-toolbar .pd-tool-group')]
   .find(e=>e.querySelector('label')?.textContent?.trim()==='度数Key')!;
  chooseSelectElementValue(screen.getByRole('combobox',{name:'主限时间钥匙'}),'User');
  const input=screen.getByLabelText('主限自定义时钥每年度数') as HTMLInputElement;
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'31'}});
  expect(input.value).toBe('31');fireEvent.blur(input);expect(input.value).toBe('30.00');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdTimeKey:'User',pdTimeKeyCustom:30})})));
  fireEvent.focus(input);fireEvent.change(input,{target:{value:'0.0001'}});fireEvent.blur(input);
  expect(input.value).toBe('0.001');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdTimeKeyCustom:0.001})})));
  fireEvent.focus(input);fireEvent.change(input,{target:{value:''}});fireEvent.blur(input);
  expect(input.value).toBe('1.00');
  fireEvent.click(screen.getByRole('button',{name:'重新计算'}));
  await waitFor(()=>expect(rpc).toHaveBeenLastCalledWith('astro_predictive_native',
   expect.objectContaining({params:expect.objectContaining({pdTimeKeyCustom:undefined})})));
 });
 it('列、影响期和每页条数切换后能在重新进入时恢复，并允许原版最大 10 年',async()=>{
  const view=render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy());
  fireEvent.click(screen.getByRole('button',{name:'列'}));
  const modal=screen.getByText('显示列').closest('.pd-modal-dialog') as HTMLElement;
  fireEvent.click(within(modal).getByRole('checkbox',{name:'影响期'}));
  const orb=within(modal).getByRole('spinbutton');
  fireEvent.change(orb,{target:{value:'7.5'}});
  expect((orb as HTMLInputElement).value).toBe('7.5');
  fireEvent.click(within(modal).getByRole('button',{name:'✕'}));
  chooseSelectValue('每页显示条数','100');
  const table=screen.getByRole('region',{name:'主限推运数据表格'});
  expect(within(table).getByText('影响期(±7.5年)')).toBeTruthy();
  view.unmount();
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy());
  expect(screen.getByRole('combobox',{name:'每页显示条数'})).toHaveAttribute('data-value','100');
  expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('影响期(±7.5年)')).toBeTruthy();
  fireEvent.click(screen.getByRole('button',{name:'列'}));
  expect((within(screen.getByText('显示列').closest('.pd-modal-dialog') as HTMLElement).getByRole('spinbutton') as HTMLInputElement).value).toBe('7.5');
 });
 it('桌面和手机都不能关闭最后一个向运方向',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy());
  const direct=screen.getByRole('checkbox',{name:'顺'});
  const converse=screen.getByRole('checkbox',{name:'逆'});
  fireEvent.click(converse);fireEvent.click(direct);
  expect(direct).toBeChecked();expect(converse).not.toBeChecked();
  fireEvent.click(screen.getByRole('button',{name:'参数'}));
  const mobileDirect=screen.getByRole('checkbox',{name:'手机主限顺推'});
  fireEvent.click(mobileDirect);
  expect(mobileDirect).toBeChecked();
 });
 it('影响期小数可逐字编辑，失焦时才将越界或空值收敛至允许范围',()=>{
  function Controls(){
   const [orb,setOrb]=React.useState(2.5);
   return <><output aria-label="已应用影响期">{orb}</output>
    <PdColumnModal isOpen onClose={()=>{}} visibleCols={['orb']} setVisibleCols={()=>{}} orbYears={orb} setOrbYears={setOrb}/></>;
  }
  render(<Controls/>);
  const input=screen.getByRole('spinbutton') as HTMLInputElement;
  const applied=screen.getByLabelText('已应用影响期');
  fireEvent.change(input,{target:{value:'0'}});
  expect(input.value).toBe('0');expect(applied.textContent).toBe('2.5');
  fireEvent.change(input,{target:{value:'0.5'}});
  expect(input.value).toBe('0.5');expect(applied.textContent).toBe('0.5');
  fireEvent.change(input,{target:{value:'11'}});
  expect(input.value).toBe('11');expect(applied.textContent).toBe('0.5');
  fireEvent.blur(input);
  expect(input.value).toBe('10');expect(applied.textContent).toBe('10');
  fireEvent.change(input,{target:{value:''}});fireEvent.blur(input);
  expect(input.value).toBe('0.25');expect(applied.textContent).toBe('0.25');
 });
 it('桌面列设置依附按钮，重复点击、点击外部和 Escape 都能收起',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy());
  const trigger=screen.getByRole('button',{name:'列'});
  vi.spyOn(trigger,'getBoundingClientRect').mockReturnValue({x:600,y:100,left:600,top:100,right:652,bottom:132,width:52,height:32,toJSON(){}});
  fireEvent.click(trigger);
  let panel=screen.getByRole('dialog',{name:'显示列'});
  expect(panel.closest('.pd-column-desktop')).toBeTruthy();
  expect(panel.style.left).toBe('447px');expect(panel.style.top).toBe('151px');
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.pointerDown(trigger,{pointerType:'mouse'});fireEvent.pointerUp(trigger,{pointerType:'mouse'});fireEvent.click(trigger);
  expect(screen.queryByRole('dialog',{name:'显示列'})).toBeNull();
  fireEvent.click(trigger);fireEvent.pointerDown(document.body,{pointerType:'mouse'});fireEvent.pointerUp(document.body,{pointerType:'mouse'});fireEvent.click(document.body);
  expect(screen.queryByRole('dialog',{name:'显示列'})).toBeNull();
  fireEvent.click(trigger);panel=screen.getByRole('dialog',{name:'显示列'});
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog',{name:'显示列'})).toBeNull();
 });
 it('桌面扩展面板依附按钮，修改草稿不自动重算并可收起',async()=>{
  render(<AstroPrimaryDirectionTable chart={chart}/>);
  await waitFor(()=>expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy());
  const trigger=screen.getByRole('button',{name:/^扩展/});
  vi.spyOn(trigger,'getBoundingClientRect').mockReturnValue({x:600,y:100,left:600,top:100,right:652,bottom:132,width:52,height:32,toJSON(){}});
  fireEvent.click(trigger);
  let panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  expect(within(panel).getAllByRole('button',{name:'全选'})).toHaveLength(2);
  expect(within(panel).getAllByRole('button',{name:'清空'})).toHaveLength(2);
  expect(panel.closest('.pd-extension-desktop')).toBeTruthy();
  expect(panel.style.left).toBe('266px');expect(panel.style.top).toBe('151px');
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  fireEvent.click(within(panel).getByRole('checkbox',{name:'下降 DSC'}));
  expect(screen.getByRole('button',{name:'重新计算'})).toBeEnabled();
  expect(within(screen.getByRole('region',{name:'主限推运数据表格'})).getByText('1998-07-01 12:00:00')).toBeTruthy();
  expect(rpc).toHaveBeenCalledTimes(1);
  fireEvent.pointerDown(trigger,{pointerType:'mouse'});fireEvent.pointerUp(trigger,{pointerType:'mouse'});fireEvent.click(trigger);
  expect(screen.queryByRole('dialog',{name:'主限应星与迫星扩展'})).toBeNull();
  fireEvent.click(trigger);fireEvent.pointerDown(document.body,{pointerType:'mouse'});fireEvent.pointerUp(document.body,{pointerType:'mouse'});fireEvent.click(document.body);
  expect(screen.queryByRole('dialog',{name:'主限应星与迫星扩展'})).toBeNull();
  fireEvent.click(trigger);panel=screen.getByRole('dialog',{name:'主限应星与迫星扩展'});
  fireEvent.keyDown(document,{key:'Escape'});
  expect(screen.queryByRole('dialog',{name:'主限应星与迫星扩展'})).toBeNull();
 });
});
