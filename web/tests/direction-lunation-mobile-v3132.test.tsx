import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroLunationPhasePanel} from '../src/direction/AstroLunationPhasePanel';

const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{objects:[{id:'Sun',lon:15},{id:'Moon',lon:90}]}}};
beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>vi.unstubAllGlobals());

it('手机先展示本命、当前月相和时间轴，通过底部查看八相说明',()=>{
 render(<AstroLunationPhasePanel chart={chart}/>);
 expect(screen.getByTestId('lunation-natal')).toHaveTextContent('娥眉月');
 expect(screen.getByTestId('lunation-current')).toBeVisible();
 expect(screen.getByRole('table',{name:'推运相位时间轴'})).toBeVisible();
 expect(screen.queryByRole('table',{name:'八相循环'})).toBeNull();
 expect(screen.queryByRole('button',{name:'月相推运参数'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'月相推运八相说明'}));
 const dialog=screen.getByRole('dialog',{name:'月相推运八相说明'});
 expect(within(dialog).getAllByTestId('lunation-phase')).toHaveLength(8);
 expect(within(dialog).getByText(/出生后第 N 天真实/)).toBeVisible();
 fireEvent.click(within(dialog).getByRole('button',{name:'关闭'}));
 expect(screen.getByRole('table',{name:'推运相位时间轴'})).toBeVisible();
});

it('缺日月数据时显示错误而不提供空说明',()=>{
 render(<AstroLunationPhasePanel chart={{}}/>);
 expect(screen.getByRole('status')).toHaveTextContent('缺日月黄经数据');
 expect(screen.queryByRole('button',{name:'月相推运八相说明'})).toBeNull();
});
