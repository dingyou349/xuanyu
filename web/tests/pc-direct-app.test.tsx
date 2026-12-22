import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import fixture from '../../pc-contract/fixtures/complete-natal.json';

const getLocal = vi.hoisted(() => vi.fn());
const saveLocal = vi.hoisted(() => vi.fn());
vi.mock('../src/archive/repository', () => ({
  archiveRepository: { getLocal, saveLocal, listLocal: vi.fn(async () => []), updateLocal: vi.fn(), deleteLocal: vi.fn() },
  saveLocal: vi.fn(),
}));
import App from '../src/App';

beforeEach(() => {
  localStorage.clear(); sessionStorage.clear(); window.history.replaceState(null, "", "/chart/local/pc-1");
  getLocal.mockResolvedValue({ id: 'pc-1', name: fixture.name, notes: '', chart: structuredClone(fixture),
    metadata: {}, createdAt: '2026-10-17T00:00:00Z', updatedAt: '2026-10-17T00:00:00Z' });
  saveLocal.mockReset();
  vi.stubGlobal('fetch', async (url: string) => String(url).endsWith('/modules') ? Response.json([]) : Response.json({ coreConfigured: true }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); window.history.replaceState(null, "", "/"); });

it('opens an old archive route with an unavailable notice and does not save over the archive', async () => {
  render(<App/>);
  expect(await screen.findByText('旧格式本命档案暂不可查看', {}, { timeout: 30000 })).toBeInTheDocument();
  expect(saveLocal).not.toHaveBeenCalled();
  expect((await getLocal.mock.results[0].value).chart).toEqual(fixture);
});
