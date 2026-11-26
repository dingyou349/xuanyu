import React from 'react';
import {act, render, screen, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {AstroDeclinationOriginalPanel} from '../src/direction/AstroDeclinationOriginalPanel';
import {setProgressionTime} from './helpers/progressionTime';
import {chooseSelectOption} from './helpers/select';

const api = vi.hoisted(() => ({invoke: vi.fn()}));
vi.mock('../src/platform/tauriBridge', () => ({invokeUniversalBackendRpc: api.invoke}));
const chart = {params:{date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00'},result:{chart:{objects:[{id:'Sun',lon:280}]}}};
const result = (ageDays:number) => ({ageDays,natalDeclinations:[],methods:[{method:'secondary',label:'Secondary Progression',progressedDate:{date:'1990-01-01',time:'12:00:00'},declinations:[],parallels:[]}]});
beforeEach(() => { localStorage.removeItem('horosa.direction.settings.v1'); api.invoke.mockReset().mockResolvedValue(result(10)); });

it('改变日期和月长自动重新计算，晚回的旧结果不覆盖新结果', async () => {
  let resolveOld!: (value: ReturnType<typeof result>) => void;
  const old = new Promise<ReturnType<typeof result>>((resolve) => { resolveOld = resolve; });
  api.invoke.mockReturnValueOnce(old).mockResolvedValue(result(20));
  render(<AstroDeclinationOriginalPanel chart={chart} />);
  setProgressionTime('赤纬推运', '2030-06-15');
  chooseSelectOption('月长算法', '恒星月每年');
  await waitFor(() => expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({method:'jaynesprog',params:expect.objectContaining({targetDate:'2030-06-15',minorVariant:'sidereal'})})));
  expect(await screen.findByText(/0\.05 岁/)).toBeTruthy();
  await act(async () => { resolveOld(result(10)); await old; });
  expect(screen.queryByText(/0\.03 岁/)).toBeNull();
  expect(screen.getByText(/0\.05 岁/)).toBeTruthy();
});

it('出生之前的目标日期可计算负年龄推运', async () => {
  api.invoke.mockResolvedValue(result(-365));
  render(<AstroDeclinationOriginalPanel chart={chart} />);
  setProgressionTime('赤纬推运', '1980-01-01');
  await waitFor(() => expect(api.invoke).toHaveBeenLastCalledWith('astro_predictive_native', expect.objectContaining({method:'jaynesprog',params:expect.objectContaining({targetDate:'1980-01-01',allowBackward:true})})));
  expect(await screen.findByText(/-1\.00 岁/)).toBeTruthy();
});
