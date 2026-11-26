import {chooseSelectValue,openSelect} from './helpers/select';
import React from 'react';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {beforeEach,expect,it,vi} from 'vitest';
import {fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AstroZodiacalReleaseOriginalPanel} from '../src/direction/AstroZodiacalReleaseOriginalPanel';

const backend=vi.hoisted(()=>({build:vi.fn(),calculate:vi.fn()}));
vi.mock('../src/ai/original/predictive/zrSnapshot',async importOriginal=>{
 const original=await importOriginal<typeof import('../src/ai/original/predictive/zrSnapshot')>();
 return {...original,buildZrL1List:backend.build,nativeZrLevelCaller:()=>vi.fn()};
});
vi.mock('../src/platform/tauriBridge',()=>({
 isTauri:()=>false,calculateChartNative:backend.calculate,invokeUniversalBackendRpc:vi.fn(),
}));
const fixtures=JSON.parse(readFileSync(path.resolve(process.cwd(),'tests/fixtures/ai-zr-fixtures.json'),'utf8'));
const source=fixtures.chartObj;
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30,signlon:0}));
const natal={params:source.params,result:{chart:{...source.chart,houses},lots:source.lots}};
const leo=fixtures.lists['Leo/3'],aries=fixtures.lists['Aries/0'];

beforeEach(()=>{
 localStorage.clear();backend.build.mockReset();backend.calculate.mockReset();
 backend.calculate.mockResolvedValue({params:{...natal.params,hsys:0},result:{...natal.result,params:{...natal.params,hsys:0}}});
 backend.build.mockImplementation(async(_call:any,opts:any)=>opts.sign==='Aries'?aries:leo);
});

it('右栏集中基点、AI 输出与星释期，并提供全部分组基点',async()=>{
 render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
 const workspace=screen.getByLabelText('黄道星释');
 expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
 const side=within(workspace).getByRole('region',{name:'黄道星释参数区'});
 const results=within(workspace).getByRole('region',{name:'黄道星释运期区'});
 expect(side.parentElement).toBe(results.parentElement);
 expect(side.parentElement?.parentElement).toBe(workspace);
 expect(workspace.children).toHaveLength(2);
 expect(within(side).getByRole('heading',{name:'黄道星释'})).toBeTruthy();
 expect(within(side).getByText('基于福点推运').parentElement).toHaveTextContent('整宫盘');
 const point=openSelect('黄道星释推运基点');
 expect(point).toHaveAttribute('data-value','Pars Fortuna');
 expect(screen.getByText('福点 / 行星 / 四轴')).toBeTruthy();
 expect(screen.getByText('十二星座')).toBeTruthy();
 expect(screen.getAllByRole('option')).toHaveLength(23);
 fireEvent.keyDown(point,{key:'Escape'});
 expect(within(side).getByLabelText('黄道星释 AI 输出范围')).toBeTruthy();
 expect(await within(results).findByRole('tree',{name:'黄道星释运期'})).toBeTruthy();
 expect(within(results).getByText(/点一段.*高亮/)).toBeTruthy();
});

it('选择星座基点会重新计算并清除旧盘高亮',async()=>{
 render(<AstroZodiacalReleaseOriginalPanel chart={natal}/>);
 const first=await screen.findByRole('button',{name:'选择 L1 狮子 1990-04-12'});
 fireEvent.click(first);
 expect(screen.getByLabelText('黄道星释整宫盘').querySelector('[data-zr-highlight="primary"]')).toBeTruthy();
 chooseSelectValue('黄道星释推运基点','Aries');
 expect(screen.getByText('基于牡羊推运').parentElement).toHaveTextContent('整宫盘');
 await waitFor(()=>expect(backend.build).toHaveBeenCalledWith(expect.anything(),expect.objectContaining({sign:'Aries'})));
 await waitFor(()=>expect(screen.getByRole('tree',{name:'黄道星释运期'}).querySelector('[data-zr-level="1"]')).toHaveAttribute('data-zr-sign','Aries'));
 expect(screen.getByLabelText('黄道星释整宫盘').querySelector('[data-zr-highlight]')).toBeNull();
});
