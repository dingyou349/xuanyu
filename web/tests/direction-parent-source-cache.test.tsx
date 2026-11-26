import {act, renderHook, waitFor} from '@testing-library/react';
import {beforeEach, expect, it, vi} from 'vitest';
import {DEFAULT_PROFILES} from '../src/profile/profileManager';
import {directionProfileKey} from '../src/direction/useDirectionRadix';
import {COMPLETE_MODULE_DIRECTORY} from '../src/components/moduleForm/completeModuleDirectory';
import {useTechniqueCalculation} from '../src/hooks/useTechniqueCalculation';

const api = vi.hoisted(() => ({publicApi: vi.fn()}));
vi.mock('../src/api', async (original) => ({...(await original<typeof import('../src/api')>()), publicApi:api.publicApi}));

beforeEach(() => api.publicApi.mockReset());

it('associates real calculations with the requested profile and never attributes a cross-profile cache hit to the new profile', async () => {
  const first = DEFAULT_PROFILES[0];
  const second = {...first, id:'same-birth-other', name:'同生辰好友'};
  const publish = vi.fn();
  const openResult = vi.fn();
  const noop = vi.fn();
  const props = {modules:COMPLETE_MODULE_DIRECTORY, chart:null, activeProfile:first,
    setKind:noop, setMobileView:noop, setShowTimeEdit:noop, setCoordinatesCollapsed:noop,
    setWorkspaceWide:noop, setNotice:noop, openResult, onResultProfile:publish};
  api.publicApi.mockImplementation(async (_path, _method, body = {}) => ({
    kind:body.kind, name:body.name, params:body.params, coreVersion:'test',
    calculatedAt:'2026-11-02T00:00:00Z', result:{chart:{objects:[{id:'Sun'}]}}}));
  const hook = renderHook((input) => useTechniqueCalculation(input), {initialProps:props});
  act(() => hook.result.current.triggerTechnique('astrology'));
  await waitFor(() => expect(openResult).toHaveBeenCalledTimes(1));
  expect(publish.mock.calls[0][1]).toBe(directionProfileKey(first));
  act(() => hook.result.current.triggerTechnique('astrology'));
  expect(publish.mock.calls[1][1]).toBe(directionProfileKey(first));
  hook.rerender({...props, activeProfile:second});
  act(() => hook.result.current.triggerTechnique('astrology'));
  expect(api.publicApi).toHaveBeenCalledTimes(1);
  expect(publish.mock.calls[2][1]).toBeNull();
});
