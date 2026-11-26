import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import fixture from './fixtures/taiyi-historical-v312.json';
import { buildSavedTaiyiContext } from '../src/ai/savedTaiyiContext';
import { freezeTaiyiCase, taiyiCaseForArchive, taiyiSnapshotMeta } from '../src/platform/taiyi/case';
import { buildAiExportDocument } from '../src/platform/aiExport';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart, saveTechniqueSnapshot } from '../src/ai/techniqueSnapshots';
import { TaiYiNativeBoard } from '../src/renderers/taiyi/TaiYiNativeBoard';
import { applyTaiyiSchool } from '../src/platform/taiyi/taiyiSchool.js';
import { buildTaiyiSnapshotText } from '../src/platform/sanshi/taiyiSnapshotSlice.js';

const school = { jishen: 'default', wenchang: 'default', keJianChen: 'default', sanji: 'default', youshen: 'default', shijiCoord: 'default' };
function source(): any {
  return { kind: 'taiyi', name: '独立参考盘', recordType: 'case', coreVersion: 'taiyi-case-v1', calculatedAt: '2026-11-15T00:00:00Z',
    params: { ...fixture.cases[0].params, options: { style: 3, tn: 0, sex: 1, timeBasis: 'direct', after23NewDay: 1, lateZiHourUseNextDay: 1, gameTheory: 0 } },
    result: fixture.cases[0].result, settings: { schema: 'taiyi-case-v1', source: 'backend', school } };
}
beforeEach(() => { localStorage.clear(); __resetTechniqueSnapshots(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it('rejects a missing center or repeated ring palace rather than exporting a partial saved pan', () => {
  const saved = source();
  expect(buildSavedTaiyiContext(saved).status).toBe('ready');
  for (const palace16 of [saved.result.palace16.slice(0, 16), saved.result.palace16.map((row: any) => ({ ...row, palace: '子' }))]) {
    const invalid = { ...saved, result: { ...saved.result, palace16 } };
    expect(buildSavedTaiyiContext(invalid).status).toBe('missing');
    expect(buildAiExportDocument({ kind: 'taiyi', chart: invalid }).hasSnapshot).toBe(false);
  }
});

it('accepts an entered minute with omitted zero seconds while preserving the frozen reference pan', () => {
  const saved = source();
  const short = { ...saved, params: { ...saved.params, time: '12:00' } };
  expect(buildSavedTaiyiContext(short).status).toBe('ready');
  expect(buildSavedTaiyiContext(short).content).toContain('日期：1500-02-29 12:00:00');
  expect(buildSavedTaiyiContext({ ...short, params: { ...short.params, time: '12:01' } }).status).toBe('missing');
});

it('does not reuse a complete snapshot for another record or changed raw result', () => {
  const original = source();
  const frozen = freezeTaiyiCase(original, original.params, original.result, 'backend', school)!;
  expect(frozen).toBeTruthy();
  const body = buildSavedTaiyiContext(frozen).content;
  saveTechniqueSnapshot('taiyi', body, taiyiSnapshotMeta(original, frozen));
  expect(taiyiCaseForArchive(original, resolveTechniqueSnapshotForChart('taiyi', original)).result).toEqual(original.result);
  for (const different of [{ ...original, id: 'other-record' }, { ...original, result: { ...original.result, homeCal: -1 } }]) {
    expect(Boolean(resolveTechniqueSnapshotForChart('taiyi', different))).toBe(false);
    expect(() => taiyiCaseForArchive(different, resolveTechniqueSnapshotForChart('taiyi', original))).toThrow();
  }
});

it('rejects changed school metadata on a newly frozen workspace', () => {
  const original = source();
  const frozen = freezeTaiyiCase(original, original.params, original.result, 'backend', school)!;
  expect(buildSavedTaiyiContext({ ...frozen, settings: { ...frozen.settings, school: { ...school, jishen: '逆' } } }).status).toBe('missing');
});

it('keeps school overlays distinct from the frozen base chapters in the page, AI and export', () => {
  const original = source();
  const selected = { ...school, wenchang: '无重留' };
  const pan = applyTaiyiSchool(original.result, selected).pan;
  expect(pan.homeCal).not.toBe(original.result.homeCal);
  expect(pan.sections).toEqual(original.result.sections);
  expect(pan.palace16).toEqual(original.result.palace16);
  const frozen = freezeTaiyiCase(original, original.params, pan, 'backend', selected)!;
  const context = buildSavedTaiyiContext(frozen);
  expect(context.status).toBe('ready');
  expect(context.content).toContain('[流派与底盘口径]');
  expect(context.content).toContain('原始章节和十六宫标记沿用底盘');
  expect(context.content).toContain(`流派覆盖：${pan._schoolNote}`);
  expect(context.content).toContain(`主算：${pan.homeCal}`);
  const rawHome = original.result.sections.find((section: any) => section.title === '主客定算')!.rows[0].value;
  expect(context.content).toContain(`主算：${rawHome}`);
  expect(buildAiExportDocument({ kind: 'taiyi', chart: frozen }).text).toContain(context.content);
  render(<TaiYiNativeBoard chart={frozen} />);
  expect(screen.getByTestId('taiyi-school-basis')).toHaveTextContent('原始章节和十六宫标记沿用底盘');
});

it('leaves the default-school reference text unchanged', () => {
  const original = source();
  const context = buildSavedTaiyiContext(original);
  const content = buildTaiyiSnapshotText({ ...original.result, options: { styleLabel: '时计太乙', accumLabel: '太乙统宗',
    methodLabel: '太乙统宗', methodSource: '《太乙統宗寶鑑》', sexLabel: '男', timeBasisLabel: '直接时间',
    daySwitchLabel: '23点算第二天', gameTheoryLabel: '关闭' } });
  expect(context.content).toBe(content);
});

it('shows a corrupt frozen workspace as unavailable until an explicit recast, without showing its old conclusion', () => {
  const original = source();
  const frozen = freezeTaiyiCase(original, original.params, original.result, 'backend', school)!;
  const invalid = { ...frozen, params: { ...frozen.params, date: '1500-03-01' } };
  const network = vi.spyOn(globalThis, 'fetch').mockImplementation(() => new Promise<Response>(() => {}));
  render(<TaiYiNativeBoard chart={invalid} />);
  expect(Boolean(screen.queryByTestId('taiyi-backend-conclusion'))).toBe(false);
  expect(screen.getByRole('alert')).toHaveTextContent('不一致');
  expect(network.mock.calls.filter(([url]) => String(url).includes('/charts/calculate'))).toEqual([]);
});
