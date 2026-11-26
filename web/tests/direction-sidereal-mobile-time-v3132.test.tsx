import React from 'react';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import {AstroSiderealProgressionPanel} from '../src/direction/AstroSiderealProgressionPanel';
import {setProgressionTime} from './helpers/progressionTime';
import {chooseSelectValue,openSelect} from './helpers/select';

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
const response = {ageDays:100,zodiacal:'Sidereal',siderealAyanamsa:'lahiri',ayanamsaValue:23,
  methods:['secondary','tertiary','minor'].map(method => ({method,label:method,jd:2450000,
    progressedDate:{date:'2000-02-01',time:'10:00:00'},
    positions:[{id:'Sun',lon:300,sign:'Aquarius',signlon:0,speed:1}],aspectsToNatal:[]}))};
const calls = () => native.invoke.mock.calls.filter(([,args]) => args?.method === 'progressions');

beforeEach(() => {
  localStorage.clear();
  native.invoke.mockReset().mockResolvedValue(response);
  native.chart.mockReset().mockResolvedValue(chart);
});

describe('手机恒星推运快捷时间', () => {
  it('快捷输入和步进按本盘时区更新目标时刻，并保留相位与岁差选项', async () => {
    render(<AstroSiderealProgressionPanel chart={chart} />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', {name:'恒星推运时间步长'})).toHaveTextContent('四分钟');
    openSelect('恒星推运时间步长');
    expect(screen.getAllByRole('option').map(option=>option.getAttribute('data-value'))).toEqual(['1y','1mo','1d','1h','4m']);
    fireEvent.keyDown(screen.getByRole('combobox',{name:'恒星推运时间步长'}),{key:'Escape'});
    expect(screen.getByLabelText('恒星推运相位容许度')).toHaveValue(1.5);
    expect(screen.getByRole('combobox', {name:'岁差制式'})).toHaveAttribute('data-value', 'lahiri');
    setProgressionTime('恒星推运', '2030-12-31', '23:58:00');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({
      targetDate:'2030-12-31',targetTime:'23:58:00',zone:'+08:00',zodiacal:1,
    }));
    const previous = calls().length;
    fireEvent.click(screen.getByRole('button', {name:'恒星推运时间向后'}));
    await waitFor(() => expect(calls()).toHaveLength(previous + 1));
    expect(calls().at(-1)?.[1].params).toMatchObject({
      targetDate:'2031-01-01',targetTime:'00:02:00',zone:'+08:00',zodiacal:1,
    });
  });

  it('切换月长和岁差后重新计算，并保留月长设置', async () => {
    const view = render(<AstroSiderealProgressionPanel chart={chart} />);
    await waitFor(() => expect(calls()).toHaveLength(1));
    expect(screen.getByRole('combobox', {name:'小推运月长算法'})).toHaveAttribute('data-slot', 'select-trigger');
    expect(screen.getByRole('combobox', {name:'岁差制式'})).toHaveAttribute('data-slot', 'select-trigger');

    chooseSelectValue('小推运月长算法', 'sidereal');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({minorVariant:'sidereal'}));
    chooseSelectValue('岁差制式', 'raman');
    await waitFor(() => expect(calls().at(-1)?.[1].params).toMatchObject({minorVariant:'sidereal',siderealAyanamsa:'raman'}));

    view.unmount();
    render(<AstroSiderealProgressionPanel chart={chart} />);
    expect(screen.getByRole('combobox', {name:'小推运月长算法'})).toHaveAttribute('data-value', 'sidereal');
  });
});
