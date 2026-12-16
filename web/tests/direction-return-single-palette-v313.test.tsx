import {changeReturnViewAfterReady} from './helpers/returnV3132';
import {chooseSelectValue} from './helpers/select';
import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AstroSolarLunarReturnOriginalPanel } from '../src/direction/AstroSolarLunarReturnOriginalPanel';
import { AstroGivenYearOriginalPanel } from '../src/direction/AstroGivenYearOriginalPanel';
import { writeAstroWheelVisualStyle } from '../src/renderers/astro/astroWheelVisualStore';

const rpc = vi.hoisted(() => vi.fn());
vi.mock('../src/direction/astroPredictiveNativeRpc', () => ({ invokeAstroPredictiveNative: rpc }));
const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const chart = {
  kind: 'astrology',
  params: { date: '1990/01/01', time: '12:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' },
  result: { chart: { objects: [{ id: 'Sun', lon: 10 }, { id: 'Moon', lon: 70 }], houses }, lots: [] },
};
const result = {
  date: '2026-01-01 12:00:00', pos: { lat: 30, lon: 120 },
  dirParams: { date: '2026-01-01', time: '12:00:00', zone: '+08:00' },
  chart: { objects: [{ id: 'Sun', lon: 20 }, { id: 'Moon', lon: 80 }], aspects: [] },
  dirChart: { chart: { objects: [{ id: 'Sun', lon: 20 }, { id: 'Moon', lon: 80 }], houses }, lots: [] },
};

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  writeAstroWheelVisualStyle('classical');
  rpc.mockReset().mockResolvedValue({ ...result, secLuneReturn: result });
});

it.each([
  ['solar', ['返照盘', '原命盘']],
  ['lunar', ['返照盘', '原命盘', '第二返照盘']],
  ['givenyear', ['天象盘', '原命盘']],
] as const)('%s single wheels use the natal theme palette', async (technique, views) => {
  if (technique === 'givenyear') render(<AstroGivenYearOriginalPanel chart={chart} chartParams={chart.params} />);
  else render(<AstroSolarLunarReturnOriginalPanel type={technique} chart={chart} />);

  for (const view of views) {
    if (technique === 'givenyear') {
      await screen.findByLabelText('流年显示');
      chooseSelectValue('流年显示',view === '天象盘' ? 'singlechart' : 'nautalchart');
      await waitFor(() => expect(document.querySelector(`.direction-return-wheel[aria-label="${view}"] svg > circle`))
        .toHaveAttribute('stroke', 'var(--theme-ring-stroke, #C6A772)'));
    } else {
      await changeReturnViewAfterReady(view);
      const outerRing = document.querySelector('.direction-return-wheel svg > circle');
      expect(outerRing).toHaveAttribute('stroke', 'var(--theme-ring-stroke, #C6A772)');
    }
  }
});
