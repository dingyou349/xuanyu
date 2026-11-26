import React from 'react';
import {chooseSelectValue} from './helpers/select';
import {beforeEach, describe, expect, it} from 'vitest';
import {fireEvent, render, screen, within} from '@testing-library/react';
import {AstroDecennialsOriginalPanel} from '../src/direction/AstroDecennialsOriginalPanel';

const objects = [['Sun',15],['Moon',100],['Mercury',25],['Venus',220],['Mars',65],['Jupiter',180],['Saturn',290]]
  .map(([id,lon])=>({id,lon}));
const chart = {params:{birth:'2000-01-01 12:00:00',zone:'+08:00'},result:{chart:{isDiurnal:true,objects}}};

beforeEach(()=>localStorage.clear());

describe('3.13.2 十年大运右栏',()=>{
  it('将当前起运、算法和 AI 选择放在运期树之前，并能重算及展开树',()=>{
    render(<AstroDecennialsOriginalPanel chart={chart}/>);
    const workspace=screen.getByLabelText('瓦伦斯十年大运四级系统');
    expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
    const side=within(workspace).getByRole('region',{name:'十年大运参数区'});
    const results=within(workspace).getByRole('region',{name:'十年大运运期区'});
    expect(side.parentElement).toBe(results.parentElement);
    expect(side.parentElement?.parentElement).toBe(workspace);
    expect(workspace.children).toHaveLength(2);
    const title=within(side).getByRole('heading',{name:'十年大运'});
    const start=within(side).getByLabelText('十年大运起始主星') as HTMLSelectElement;
    const output=within(side).getByLabelText('十年大运 AI 输出范围');
    const tree=within(results).getByRole('tree',{name:'十年大运运期'});
    expect(title.compareDocumentPosition(start)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(start.compareDocumentPosition(output)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(output.compareDocumentPosition(tree)&Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(side).getByText(/当前实际起运：太阳/)).toBeTruthy();
    expect(within(side).getByText(/显示具体日期/)).toBeTruthy();
    chooseSelectValue('十年大运历法长度','calendar_365_25');
    expect(within(side).getByText(/显示：365.25天\/年/)).toBeTruthy();
    chooseSelectValue('十年大运起始主星','Moon');
    expect(within(side).getByText(/当前实际起运：月亮/)).toBeTruthy();
    expect(tree.querySelector('[data-decennial-level="1"]')?.getAttribute('data-decennial-planet')).toBe('Moon');
    const firstMonth=tree.querySelector('[data-decennial-level="2"]') as HTMLElement;
    fireEvent.click(within(firstMonth).getByRole('button',{name:/展开 第2层 第1段/}));
    expect(firstMonth.querySelectorAll('[data-decennial-level="3"]')).toHaveLength(7);
  });

  it('缺少出生资料时仍能访问右栏设置，并给出缺失提示',()=>{
    render(<AstroDecennialsOriginalPanel/>);
    const workspace=screen.getByLabelText('瓦伦斯十年大运四级系统');
    expect(workspace).toHaveAttribute('data-workbench-columns','chart-side');
    const side=within(workspace).getByRole('region',{name:'十年大运参数区'});
    const results=within(workspace).getByRole('region',{name:'十年大运运期区'});
    expect(side.parentElement).toBe(results.parentElement);
    expect(side.parentElement?.parentElement).toBe(workspace);
    expect(within(side).getByLabelText('十年大运起始主星')).toBeTruthy();
    expect(within(results).getByText(/当前没有真实本命星盘及出生时间/)).toBeTruthy();
    expect(within(results).queryByRole('tree')).toBeNull();
  });
});
