import React from 'react';
import {fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {AstroDirectBoard} from '../src/direction/AstroDirectBoard';
import {calculateChartNative} from '../src/platform/tauriBridge';

vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,invokeUniversalBackendRpc:vi.fn(async()=>({})),calculateChartNative:vi.fn(),
}));
vi.mock('../src/direction/AstroPrimaryDirectionTable',()=>({
 AstroPrimaryDirectionTable:({chart}:any)=><div data-testid="primary-source">{chart?.name}</div>,
}));
vi.mock('../src/direction/AstroSolarLunarReturnOriginalPanel',()=>({
 AstroSolarLunarReturnOriginalPanel:({chart}:any)=><div data-testid="return-source">{chart?.name}</div>,
}));

const chart={kind:'astrology',name:'当前真实基准',calculationId:'calculation-1',
 params:{date:'1990-01-01',time:'12:00:00',zone:'+08:00',lat:30,lon:120,
  hsys:1,zodiacal:0,gender:'male'},
 result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const recalculate=vi.fn(async()=>true);
const controller=(overrides:Record<string,unknown>={})=>({
 profileKey:'profile-1',requestId:1,status:'ready',chart,params:chart.params,error:'',recalculate,...overrides,
} as any);

beforeEach(()=>{recalculate.mockClear();vi.mocked(calculateChartNative).mockReset();
 vi.mocked(calculateChartNative).mockImplementation(()=>new Promise(()=>{}));});
afterEach(()=>vi.clearAllMocks());

it('只使用宿主提供的最新根盘，并在下一请求加载时阻断技法',async()=>{
 const view=render(<AstroDirectBoard radix={controller()} currentTab="primarydirect" onActiveTechniqueChange={()=>{}} />);
 expect(await screen.findByTestId('primary-source')).toHaveTextContent('当前真实基准');
 expect(calculateChartNative).not.toHaveBeenCalled();
 view.rerender(<AstroDirectBoard radix={controller({status:'loading',chart:null,requestId:2})} currentTab="primarydirect" onActiveTechniqueChange={()=>{}} />);
 expect(screen.queryByTestId('primary-source')).toBeNull();
 expect(screen.getByRole('status')).toHaveTextContent('正在计算本命盘');
 expect(calculateChartNative).not.toHaveBeenCalled();
});

it.each(['zodialrelease','persiandirected','planetaryarc'])(
 '源加载时 %s 只呈现一次当前状态',tab=>{
  render(<AstroDirectBoard radix={controller({status:'loading',chart:null})} currentTab={tab} onActiveTechniqueChange={()=>{}} />);
  expect(screen.getByRole('status')).toHaveTextContent('正在计算本命盘');
 });

it('本命编辑提交交给同一控制器；错误状态仍允许修正重试',async()=>{
 const view=render(<AstroDirectBoard radix={controller()} currentTab="solarreturn" onActiveTechniqueChange={()=>{}} />);
 expect(await screen.findByTestId('return-source')).toHaveTextContent('当前真实基准');
 fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
 fireEvent.click(screen.getByRole('button',{name:'设定本命基准'}));
 fireEvent.change(screen.getByPlaceholderText('经度：116.4 或 116e24'),{target:{value:'121'}});
 fireEvent.click(screen.getByRole('button',{name:'重排并保存基准盘'}));
 await waitFor(()=>expect(recalculate).toHaveBeenCalledWith(expect.objectContaining({
  lat:'30',latitude:30,lon:'121',longitude:121,
 })));
 expect(calculateChartNative).not.toHaveBeenCalled();
 view.rerender(<AstroDirectBoard radix={controller({status:'error',chart:null,error:'原生计算失败'})} currentTab="solarreturn" onActiveTechniqueChange={()=>{}} />);
 fireEvent.click(screen.getByRole('button',{name:'星运工具（桌面）'}));
 expect(screen.getByRole('button',{name:'设定本命基准'})).toBeEnabled();
 fireEvent.click(screen.getByRole('button',{name:'设定本命基准'}));
 expect(screen.getByPlaceholderText('经度：116.4 或 116e24')).toBeInTheDocument();
});

it('技法页签由宿主控制，离开 AI 返回时恢复宿主选择',async()=>{
 const change=vi.fn();
 const view=render(<AstroDirectBoard radix={controller()} currentTab="primarydirect" onActiveTechniqueChange={change} />);
 await screen.findByTestId('primary-source');
 fireEvent.click(screen.getByTitle('太阳重返本命黄经返照盘'));
 expect(change).toHaveBeenCalledWith('solarreturn');
 expect(screen.getByTestId('primary-source')).toBeInTheDocument();
 expect(screen.queryByTestId('return-source')).toBeNull();
 view.rerender(<AstroDirectBoard radix={controller()} currentTab="solarreturn" onActiveTechniqueChange={change} />);
 expect(screen.queryByTestId('primary-source')).toBeNull();
 expect(await screen.findByTestId('return-source')).toHaveTextContent('当前真实基准');
});
