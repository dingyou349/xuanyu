import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ publicApi: vi.fn() }));
vi.mock('../src/api', () => ({ publicApi: mocks.publicApi }));
import { COMPLETE_MODULE_DIRECTORY } from '../src/components/moduleForm/completeModuleDirectory';
import { useTechniqueCalculation } from '../src/hooks/useTechniqueCalculation';
import moduleResults from './fixtures/module-results.json';

it('印度流派等界面设置在严格接口重算后仍随命盘保留', async () => {
  const params = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 30,
    longitude: 120, gender: 'male', hsys: 3, zodiacal: 0 };
  const chart = { kind: 'india', name: '测试', params, result: {} } as any;
  mocks.publicApi.mockResolvedValue({ ...chart,result:(moduleResults as any).india,params: { ...params, options: { indiaHsys: 3, indiaAyanamsa: 'krishnamurti' } } });
  const openResult = vi.fn();
  const hook = renderHook(() => useTechniqueCalculation({
    modules: COMPLETE_MODULE_DIRECTORY, chart, activeProfile: { ...params, name: '测试' } as any,
    setKind: vi.fn(), setMobileView: vi.fn(), setShowTimeEdit: vi.fn(), setCoordinatesCollapsed: vi.fn(),
    setWorkspaceWide: vi.fn(), setNotice: vi.fn(), openResult,
  }));
  const selected = { ...params, indiaSchool: 'kp', indiaAspectParadigm: 'kp', indiaDirection: 'clockwise',
    indiaLagnaRef: 'moon' };
  act(() => hook.result.current.triggerTechnique('india', selected as any, undefined, { force: true }));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  expect(openResult.mock.calls[0][0].params).toMatchObject(selected);
});
