import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {chooseSelectValue} from './helpers/select';
import {AstroYearSystem129OriginalPanel} from '../src/direction/AstroYearSystem129OriginalPanel';
import {AstroBalbillusOriginalPanel} from '../src/direction/AstroBalbillusOriginalPanel';

const objects=[['Sun',15],['Moon',100],['Saturn',280],['Jupiter',180],['Mars',65],['Venus',220],['Mercury',25]]
 .map(([id,lon])=>({id,lon}));
const chart={params:{birth:'2000-01-01 12:00:00'},result:{chart:{isDiurnal:true,objects}}};
beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>vi.unstubAllGlobals());

it.each([
 {name:'129年系统',tree:'129 年系统运期',select:'129年系统起始星',attr:'data-year129-level',Panel:AstroYearSystem129OriginalPanel},
 {name:'Balbillus',tree:'Balbillus 运期',select:'巴尔比卢斯起运星',attr:'data-balbillus-level',Panel:AstroBalbillusOriginalPanel},
])('$name 手机首屏可展开运期，参数改动更新结果并保留',({name,tree,select,attr,Panel})=>{
 render(<Panel chart={chart}/>);
 let period=screen.getByRole('tree',{name:tree});
 expect(period).toBeVisible();
 expect(screen.queryByRole('combobox',{name:select})).toBeNull();
 let first=period.querySelector(`[${attr}="1"]`) as HTMLElement;
 fireEvent.click(within(first).getByRole('button',{name:/展开 第1/}));
 expect(first.querySelector(`[${attr}="2"]`)).toBeTruthy();
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 const settings=screen.getByRole('dialog',{name:`${name}参数`});
 chooseSelectValue(select,'Moon');
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 period=screen.getByRole('tree',{name:tree});
 first=period.querySelector(`[${attr}="1"]`) as HTMLElement;
 expect(first.textContent).toContain('月');
 expect(first.querySelector(`[${attr}="2"]`)).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:`${name}参数`}));
 expect(screen.getByRole('combobox',{name:select})).toHaveAttribute('data-value','Moon');
});

it.each([
 {name:'129年系统',Panel:AstroYearSystem129OriginalPanel},
 {name:'Balbillus',Panel:AstroBalbillusOriginalPanel},
])('$name 缺少盘时在首屏说明',({name,Panel})=>{
 render(<Panel chart={{}}/>);
 expect(screen.getByRole('status')).toHaveTextContent('缺少真实本命行星位置');
 expect(screen.getByRole('button',{name:`${name}参数`})).toBeVisible();
});
