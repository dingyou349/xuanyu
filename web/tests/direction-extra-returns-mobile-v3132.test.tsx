import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroExtraReturnsOriginalPanel} from '../src/direction/AstroExtraReturnsOriginalPanel';

const backend=vi.hoisted(()=>({invoke:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({isTauri:()=>false,invokeUniversalBackendRpc:backend.invoke,calculateChartNative:vi.fn()}));
const chart={params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},
 result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:90}]}}};
beforeEach(()=>{
 localStorage.clear();backend.invoke.mockReset();
 backend.invoke.mockImplementation(async(_cmd,args)=>({body:args.params.body,natalLon:args.params.body==='Jupiter'?99:52,
  returns:[{which:1,date:args.params.body==='Jupiter'?'2032-05-06':'2020-03-04',time:'08:12:00',passes:[
   {pass:1,date:'2020-03-04',time:'08:12:00',retrograde:false},
   {pass:2,date:'2020-07-11',time:'19:40:00',retrograde:true},
   {pass:3,date:'2020-11-28',time:'02:05:00',retrograde:false},
  ]}]}));
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

it('手机首屏展示选中返照和每次经过，参数更改后请求并显示新结果',async()=>{
 render(<AstroExtraReturnsOriginalPanel chart={chart}/>);
 expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('第 2 过（逆）');
 expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('土星返照');
 expect(screen.queryByRole('combobox',{name:'多重回归星体'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'多重回归参数'}));
 let settings=screen.getByRole('dialog',{name:'多重回归参数'});
 chooseSelectValue('多重回归星体','Jupiter');
 chooseSelectValue('多重回归返回次数','2');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(await screen.findByLabelText('多重回归结果')).toHaveTextContent('2032-05-06');
 expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('木星返照');
 expect(screen.getByTestId('extra-returns-mobile-summary')).toHaveTextContent('前 2 回');
 await waitFor(()=>expect(backend.invoke).toHaveBeenCalledWith('astro_predictive_native',expect.objectContaining({
  method:'planetreturn',params:expect.objectContaining({body:'Jupiter',count:2})
 })));
 fireEvent.click(screen.getByRole('button',{name:'多重回归参数'}));
 settings=screen.getByRole('dialog',{name:'多重回归参数'});
 expect(within(settings).getByRole('combobox',{name:'多重回归星体'})).toHaveAttribute('data-value','Jupiter');
 expect(within(settings).getByRole('combobox',{name:'多重回归返回次数'})).toHaveAttribute('data-value','2');
});

it('没有本命数据时手机首屏提示原因而不显示虚构结果',()=>{
 render(<AstroExtraReturnsOriginalPanel/>);
 expect(screen.getByText(/需要真实本命星盘/)).toBeVisible();
 expect(screen.queryByLabelText('多重回归结果')).toBeNull();
});
