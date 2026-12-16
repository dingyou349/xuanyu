import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { Chart } from '../src/types';

const base = process.env.XUANYU_MOUNT_TEST_URL;
let GuiceBoard: typeof import('../src/renderers/divination/GuiceBoard').GuiceBoard;
let snapshots: typeof import('../src/ai/techniqueSnapshots');
let chart: Chart;

describe.runIf(Boolean(base))('the real Guice workspace saves its frozen reading', () => {
  beforeAll(async () => {
    window.XUANYU_API_BASE_URL = base;
    ({ GuiceBoard } = await import('../src/renderers/divination/GuiceBoard'));
    snapshots = await import('../src/ai/techniqueSnapshots');
    chart = { kind: 'guice', name: '合成轨策保存', coreVersion: 'synthetic', calculatedAt: '2026-11-15T00:00:00Z',
      params: { date: '2020-06-01', time: '12:00:00', zone: '+08:00', latitude: 30, longitude: 120, gender: 'male' }, result: {} } as Chart;
  });
  afterEach(() => { cleanup(); snapshots.__resetTechniqueSnapshots(); vi.restoreAllMocks(); });
  afterAll(() => { delete window.XUANYU_API_BASE_URL; });

  it('retains the full applied pan for archive, reopen and AI without a second cast', async () => {
    const realFetch = globalThis.fetch;
    const fetches = vi.spyOn(globalThis, 'fetch');
    render(<GuiceBoard chart={chart} />);
    const cast = () => screen.getAllByRole('button', { name: '起卦' }).find(button => !button.hasAttribute('aria-expanded'))!;
    await waitFor(() => expect(cast()).toBeEnabled(), { timeout: 15_000 });
    fireEvent.click(cast());
    await waitFor(() => expect(snapshots.resolveTechniqueSnapshotForChart('guice', chart)?.meta?.guiceWorkspace).toBeTruthy(), { timeout: 15_000 });
    const record = snapshots.resolveTechniqueSnapshotForChart('guice', chart)!;
    expect(record.content).toContain('起卦时间:2020-06-01 12:00:00(+08:00)');
    expect(record.content).toContain('农历:庚子年闰4月10日');
    expect(record.content).toContain('四柱:庚子年 辛巳月 乙亥日 壬午时');
    const { guiceCaseForArchive } = await import('../src/platform/guice/guiceCase');
    const saved = guiceCaseForArchive(chart, record);
    expect(saved.recordType).toBe('case');
    const panContext = (saved.result as any).guiceWorkspace.pan.ctx;
    expect(panContext).not.toHaveProperty('momentKey');
    expect(panContext).not.toHaveProperty('lunarYear');
    expect(panContext).not.toHaveProperty('leap');
    const { readGuiceWorkspace } = await import('../src/platform/guice/guiceCase');
    expect(readGuiceWorkspace(saved)?.snapshotText).toBe(record.content);
    const qiguaCalls = () => fetches.mock.calls.filter(([, init]) => typeof init?.body === 'string' && init.body.includes('qiGua')).length;
    expect(qiguaCalls()).toBe(1);
    cleanup(); snapshots.__resetTechniqueSnapshots();
    render(<GuiceBoard chart={saved} />);
    await waitFor(() => expect(snapshots.resolveTechniqueSnapshotForChart('guice', saved)?.content).toBe(record.content), { timeout: 15_000 });
    const { prepareCaseTechniqueResults } = await import('../src/ai/caseTechniqueComputation');
    const computed = await prepareCaseTechniqueResults(saved, ['guice']);
    expect(computed.self.guice).toEqual({ status: 'ready', content: record.content });
    const reordered = structuredClone(saved) as any;
    reordered.result.guiceWorkspace.moment = Object.fromEntries(Object.entries(reordered.result.guiceWorkspace.moment).reverse());
    expect((await prepareCaseTechniqueResults(reordered, ['guice'])).self.guice).toEqual({ status: 'ready', content: record.content });
    const wrongCourse = structuredClone(saved) as any;
    wrongCourse.result.guiceWorkspace.course.momentKey = '另一次时地';
    expect((await prepareCaseTechniqueResults(wrongCourse, ['guice'])).self.guice.status).toBe('missing');
    expect(qiguaCalls()).toBe(1);
    let releaseCalendar!: () => void;
    let waitingForCalendar = false;
    fetches.mockImplementation(async (input, init) => {
      const request = typeof init?.body === 'string' ? JSON.parse(init.body) : null;
      if (request?.kind === 'liureng-gods' && request?.params?.time === '12:04:00') {
        waitingForCalendar = true;
        await new Promise<void>(resolve => { releaseCalendar = resolve; });
      }
      return realFetch(input, init);
    });
    fireEvent.click(screen.getByRole('button', { name: '轨策时间向后' }));
    await waitFor(() => expect(waitingForCalendar).toBe(true), { timeout: 15_000 });
    expect(snapshots.resolveTechniqueSnapshotForChart('guice', saved)).toBeNull();
    releaseCalendar();
    await waitFor(() => expect(snapshots.resolveTechniqueSnapshotForChart('guice', saved)?.content)
      .toContain('起卦时间:2020-06-01 12:04:00(+08:00)'), { timeout: 15_000 });
    expect(qiguaCalls()).toBe(1);
  }, 60_000);

  it('reopens legacy saved readings without inventing time lines', async () => {
    const { savedCasesV314 } = await import('./support/savedCaseV314');
    const saved = (await savedCasesV314()).find(value => value.key === 'guice')!.chart;
    const oldText = (saved.result as any).guiceWorkspace.snapshotText;
    expect(oldText).not.toContain('起卦时间:');
    const { prepareCaseTechniqueResults } = await import('../src/ai/caseTechniqueComputation');
    expect((await prepareCaseTechniqueResults(saved, ['guice'])).self.guice).toEqual({ status: 'ready', content: oldText.trim() });
    render(<GuiceBoard chart={saved} />);
    await waitFor(() => expect(snapshots.resolveTechniqueSnapshotForChart('guice', saved)?.content).toBe(oldText.trim()), { timeout: 15_000 });
  }, 60_000);

  it('clears the previous pan when this component receives another source', async () => {
    const { savedCasesV314 } = await import('./support/savedCaseV314');
    const saved = (await savedCasesV314()).find(value => value.key === 'guice')!.chart;
    const view = render(<GuiceBoard chart={saved} />);
    await waitFor(() => expect(screen.getByText('保存的轨策问事')).toBeVisible(), { timeout: 15_000 });
    view.rerender(<GuiceBoard chart={{ ...chart, name: '另一盘', calculatedAt: '2026-11-15T01:00:00Z' }} />);
    expect(screen.queryByText('保存的轨策问事')).toBeNull();
  }, 60_000);
});

it('does not invent a lunar month when leap status is absent', async () => {
  const { guiceSnapshotTimeLines } = await import('../src/platform/guice/guiceCase');
  expect(guiceSnapshotTimeLines({ date: '2020-06-01', time: '12:00', zone: '+08:00' },
    { lunarMonth: 4, lunarDay: 10, pillars: ['庚子', '辛巳', '乙亥', '壬午'] }))
    .toEqual(['起卦时间:2020-06-01 12:00:00(+08:00)', '四柱:庚子年 辛巳月 乙亥日 壬午时']);
});
