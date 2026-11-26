import React from 'react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,within} from '@testing-library/react';
import {AstroTriplicityOriginalPanel} from '../src/direction/AstroTriplicityOriginalPanel';

const objects=[
 {id:'Sun',lon:15,house:1},{id:'Moon',lon:100,house:2},{id:'Mercury',lon:160,house:3},
 {id:'Venus',lon:330,house:4},{id:'Mars',lon:285,house:5},
 {id:'Jupiter',lon:95,house:7},{id:'Saturn',lon:200,house:12},
];
const chart={params:{birth:'1990-01-01 12:00:00'},result:{chart:{objects,isDiurnal:true}}};
beforeEach(()=>{
 localStorage.clear();
 vi.stubGlobal('matchMedia',(query:string)=>({media:query,matches:query==='(max-width: 767px)',
  addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
});
afterEach(()=>vi.unstubAllGlobals());

it('手机优先展示阶段，参数修改更新结果，逐宫说明与选择保持',()=>{
 render(<AstroTriplicityOriginalPanel chart={chart}/>);
 expect(screen.getAllByTestId('triplicity-period')).toHaveLength(3);
 expect(screen.getAllByTestId('triplicity-period')[0]).toHaveTextContent('0–25 岁');
 expect(screen.queryByRole('spinbutton',{name:'三分主星年限'})).toBeNull();
 fireEvent.click(screen.getByRole('button',{name:'三分主星参数'}));
 let settings=screen.getByRole('dialog',{name:'三分主星参数'});
 fireEvent.change(within(settings).getByRole('spinbutton',{name:'三分主星年限'}),{target:{value:'90'}});
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(screen.getAllByTestId('triplicity-period')[0]).toHaveTextContent('0–30 岁');
 fireEvent.click(screen.getByRole('button',{name:'三分主星逐宫说明'}));
 const details=screen.getByRole('dialog',{name:'三分主星逐宫说明'});
 expect(within(details).getAllByTestId('triplicity-house-signification')).toHaveLength(12);
 fireEvent.click(within(details).getByRole('button',{name:'关闭'}));
 fireEvent.click(screen.getByRole('button',{name:'三分主星参数'}));
 settings=screen.getByRole('dialog',{name:'三分主星参数'});
 expect(within(settings).getByRole('spinbutton',{name:'三分主星年限'})).toHaveValue(90);
 fireEvent.click(within(settings).getByRole('radio',{name:'托勒密二主（昼/夜）'}));
 fireEvent.click(within(settings).getByRole('button',{name:'关闭'}));
 expect(screen.getAllByTestId('triplicity-period')).toHaveLength(2);
 expect(screen.getAllByTestId('triplicity-period')[0]).toHaveTextContent('0–45 岁');
});

it('缺少昼夜判定时首屏显示真实缺失信息',()=>{
 render(<AstroTriplicityOriginalPanel chart={{}}/>);
 expect(screen.getByRole('status')).toHaveTextContent('缺少真实昼夜盘判定');
 expect(screen.queryByRole('button',{name:'三分主星逐宫说明'})).toBeNull();
});
