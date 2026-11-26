import React from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {SwissProgressionPanel} from '../src/direction/AstroSwissOriginalPanels';
import {setProgressionTime} from './helpers/progressionTime';
import {chooseSelectOption} from './helpers/select';

const native = vi.hoisted(() => ({invoke:vi.fn(), chart:vi.fn()}));
vi.mock('../src/platform/tauriBridge', () => ({
  isTauri:() => true, invokeUniversalBackendRpc:native.invoke, calculateChartNative:native.chart,
}));
vi.mock('../src/direction/AstroReturnComparisonWheel', () => ({
  AstroReturnComparisonWheel:() => <div aria-label="推运双盘" />,
}));
vi.mock('../src/direction/ReturnMobilePositions', () => ({ReturnMobilePositions:() => null}));

const chart = {params:{date:'2000/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:1},
  result:{chart:{objects:[{id:'Sun',lon:280},{id:'Moon',lon:120}]}}};
const response = {ageDays:100,methods:['secondary','tertiary','minor'].map(method => ({method,label:method,jd:2450000,
  progressedDate:{date:'2000-02-01',time:'10:00:00'},
  positions:[{id:'Sun',lon:300,sign:'Aquarius',signlon:0,speed:1}],aspectsToNatal:[]}))};
const calls = () => native.invoke.mock.calls.filter(([,args]) => args?.method === 'progressions');

beforeEach(() => {
  localStorage.clear();
  native.invoke.mockReset().mockResolvedValue(response);
  native.chart.mockReset().mockResolvedValue(chart);
});

describe('手机普通推运快捷时间', () => {
  it('按本盘时区快捷输入并跨年步进，同时保留年龄定位与推运设置', async () => {
    render(<SwissProgressionPanel chart={chart} chartParams={chart.params} initialTargetMode="date" />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', {name:'推运时间步长'})).toHaveTextContent('四分钟');
    expect(screen.getByLabelText('次限相位容许度')).toHaveValue(1.5);
    setProgressionTime('推运', '2030-12-31', '23:58:00');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({
      targetDate:'2030-12-31',targetTime:'23:58:00',zone:'+08:00',
    }));
    const previous = calls().length;
    fireEvent.click(screen.getByRole('button', {name:'推运时间向后'}));
    await waitFor(() => expect(calls()).toHaveLength(previous + 1));
    expect(calls().at(-1)?.[1].params).toMatchObject({
      targetDate:'2031-01-01',targetTime:'00:02:00',zone:'+08:00',
    });
    const beforeRetry = calls().length;
    fireEvent.click(screen.getByRole('button', {name:'重算'}));
    await waitFor(() => expect(calls()).toHaveLength(beforeRetry + 1));
    expect(screen.queryByText(/本页重算操作/)).toBeNull();
    chooseSelectOption('推运目标定位方式', '按整数目标年龄');
    fireEvent.change(screen.getByLabelText('次限目标年龄'), {target:{value:'33'}});
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({targetAge:33}));
    expect(screen.queryByRole('button', {name:'推运目标时间'})).toBeNull();
    chooseSelectOption('推运目标定位方式', '按目标日期时间');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({
      targetDate:'2031-01-01',targetTime:'00:02:00',zone:'+08:00',
    }));
  });
});
