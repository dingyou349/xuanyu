import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { IDBFactory } from 'fake-indexeddb';

const base = process.env.XUANYU_MOUNT_TEST_URL;
let AIPanel: typeof import('../src/AIPanel').AIPanel;
let snapshots: typeof import('../src/ai/techniqueSnapshots');
let cases: Awaited<ReturnType<typeof import('./support/savedCaseV314').savedCasesV314>>;

describe.runIf(Boolean(base))('the real AI workspace opens saved manual cases', () => {
  beforeAll(async () => {
    localStorage.clear(); sessionStorage.clear();
    window.XUANYU_API_BASE_URL = base;
    vi.stubGlobal('indexedDB', new IDBFactory());
    ({ AIPanel } = await import('../src/AIPanel'));
    snapshots = await import('../src/ai/techniqueSnapshots');
    const { savedCasesV314 } = await import('./support/savedCaseV314');
    cases = await savedCasesV314();
  }, 120_000);
  beforeEach(() => { localStorage.clear(); snapshots.__resetTechniqueSnapshots(); });
  afterEach(() => { cleanup(); vi.restoreAllMocks(); });
  afterAll(() => { delete window.XUANYU_API_BASE_URL; vi.unstubAllGlobals(); });

  it.each(['tongshefa', 'suzhan', 'tianxing', 'qimenzeri', 'geomancy', 'tarot', 'lingqi', 'guice'])('%s selects its own technique and previews the saved body', async key => {
    const item = cases.find(value => value.key === key)!;
    const chart = structuredClone(item.chart);
    const fetches = vi.spyOn(globalThis, 'fetch');
    render(<AIPanel currentChart={chart} />);
    const toolbar = screen.getByRole('region', { name: '案例与技法选择' });
    await waitFor(() => expect(within(toolbar).getAllByRole('button', { name: /^移除技法 / })).toHaveLength(1));
    fireEvent.click(within(toolbar).getByRole('button', { name: '关联设置 (1)' }));
    const sheet = await screen.findByRole('dialog', { name: '关联设置' });
    const preview = within(sheet).getByRole('region', { name: '本轮参考资料预览' });
    await waitFor(() => expect(preview).toHaveTextContent(item.includes.replace(/\s+/g, ' ')), { timeout: 20_000 });
    expect(preview).toHaveTextContent('已就绪');
    expect(preview).not.toHaveTextContent('未提供：');
    // Previewing an archive must not call an external model or send a message.
    expect(fetches.mock.calls.some(([url]) => /\/ai\/chat|\/chat\/completions|\/responses(?:\?|$)/.test(String(url)))).toBe(false);
  }, 40_000);
});
