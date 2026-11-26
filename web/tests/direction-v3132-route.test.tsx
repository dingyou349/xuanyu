import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import App from '../src/App';
import { normalizePrimaryDirectionSubTabKey } from '../src/ai/original/astro/primaryDirectionSync';

vi.mock('../src/platform/tauriBridge', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/platform/tauriBridge')>()),
  isTauri: () => false,
  invokeUniversalBackendRpc: vi.fn(async () => ({})),
  calculateChartNative: vi.fn(() => new Promise(() => {})),
}));

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  history.replaceState(null, '', '/#chart/direction');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([])));
});
afterEach(() => vi.unstubAllGlobals());

it.each([
  ['neroman', 'Néroman 对数弧演进'],
  ['bezzafigure', 'Bezza 真太阳弧与世俗时位'],
  ['jayprofection', 'Jay 周日运动一年一宫'],
  ['michon', '回归与恒星黄道叠合及守护星谐波族'],
])('重开星运时恢复 %s，并保留 AI 的子页键', async (key, title) => {
  sessionStorage.setItem('horosa.direction.currentTab', key);
  render(<App />);
  expect(await screen.findByTitle(title, {}, { timeout: 30000 })).toHaveClass('active');
  expect(normalizePrimaryDirectionSubTabKey(key)).toBe(key);
}, 60000);
