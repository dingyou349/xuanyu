import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from '../src/App';
import { archiveRepository } from '../src/archive/repository';
import { saveWorkbenchView } from '../src/routes/workbenchSession';
import { COMPLETE_MODULE_DIRECTORY } from '../src/components/moduleForm/completeModuleDirectory';

vi.mock('../src/ResultPanel', () => ({ ResultPanel: ({ chart, onRecalculate }: any) => <div>
  <div data-testid="active-chart">{chart.name}</div>
  <button onClick={() => onRecalculate({ ...chart.params, guolaoLifeMode: 'yumao' })}>重算七政</button>
</div> }));
const params = { date: '2000-01-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' };
const makeChart = (name: string) => ({ kind: 'qizhengkin', name, params, result: { qizheng: { chart: {}, planets: [], houses: [], dasha: {} } },
  coreVersion: 'test', calculatedAt: '2026-01-01T00:00:00Z' } as any);

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

it('打开另一档案后，先前七政重算的迟到结果不能把工作台切回旧命盘', async () => {
  sessionStorage.clear(); localStorage.clear();
  saveWorkbenchView('race-old', { chart: makeChart('旧盘'), provenance: { origin: 'anonymous' } });
  const route = { page: 'chart', step: 'result', viewId: 'race-old', menu: 'guolao' };
  history.replaceState({ horosa: route }, '', '/#chart/result/guolao');
  vi.spyOn(archiveRepository, 'getLocal').mockResolvedValue({ id: 'race-saved', name: '新档案', chart: makeChart('新档案') } as any);
  let resolveCalculation!: (response: Response) => void;
  const calculation = new Promise<Response>(resolve => { resolveCalculation = resolve; });
  const fetchMock = vi.fn((input: string) => {
    const url = String(input);
    if (url.endsWith('/modules')) return Promise.resolve(Response.json(COMPLETE_MODULE_DIRECTORY));
    if (url.endsWith('/calculate')) return calculation;
    return Promise.resolve(Response.json([]));
  });
  vi.stubGlobal('fetch', fetchMock);
  render(<App />);
  expect(await screen.findByTestId('active-chart')).toHaveTextContent('旧盘');
  fireEvent.click(screen.getByText('重算七政'));
  await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/calculate'))).toBe(true));
  act(() => {
    history.pushState({ horosa: { page: 'chart', step: 'result', localId: 'race-saved' } }, '', '/#chart/local/race-saved');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  expect(await screen.findByTestId('active-chart')).toHaveTextContent('新档案');
  await act(async () => resolveCalculation(Response.json({ result: makeChart('迟到结果').result })));
  expect(screen.getByTestId('active-chart')).toHaveTextContent('新档案');
  expect(history.state.horosa.localId).toBe('race-saved');
});
