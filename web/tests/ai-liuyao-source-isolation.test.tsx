import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { stubLiuyaoDesktop } from "./helpers/liuyaoDesktop";
beforeEach(() => { stubLiuyaoDesktop(); writeStudioViewMode("liuyao", "pro"); writeStudioPinnedSidebar("liuyao", true); });
afterEach(() => { vi.unstubAllGlobals(); });
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { LiuYaoNativeBoard } from '../src/renderers/liuyao/LiuYaoNativeBoard';
import { __resetAiSnapshots, collectMountedAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots, resolveTechniqueSnapshotForChart } from '../src/ai/techniqueSnapshots';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { extractChartTechniqueContext } from '../src/aiTechniqueContext';
import { chooseSelectValue } from './helpers/select';

beforeEach(() => { __resetAiSnapshots(); __resetTechniqueSnapshots(); });
const source = { kind: 'guazhan', name: '甲', params: { date: '2026-10-17', time: '12:00:00' }, result: {} };
const other = { kind: 'guazhan', name: '乙', params: { date: '2026-10-18', time: '12:00:00' }, result: {} };
function chooseNumberCast() {
  const trigger = screen.getByRole('combobox', { name: '六爻起卦方式' });
  if (trigger instanceof HTMLSelectElement) fireEvent.change(trigger, { target: { value: 'number' } });
  else chooseSelectValue('六爻起卦方式', 'number');
}

it('只向同一事盘提供该盘真实六爻快照，切换后旧盘不能读取新盘', async () => {
  const view = render(<LiuYaoNativeBoard chart={source} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', source)?.meta?.sourceSignature).toBe(sourceSignature(source)));
  expect(resolveTechniqueSnapshotForChart('sixyao', other)).toBeNull();
  const first = resolveTechniqueSnapshotForChart('sixyao', source)!.content;
  expect(extractChartTechniqueContext(source, ['sixyao']).fullText).toContain(first);
  expect(extractChartTechniqueContext(other, ['sixyao']).fullText).not.toContain(first);
  view.rerender(<LiuYaoNativeBoard chart={other} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', other)?.meta?.sourceSignature).toBe(sourceSignature(other)));
  expect(resolveTechniqueSnapshotForChart('sixyao', source)).toBeNull();
  view.unmount();
});

it('未同步到父盘的编辑不会冒充原盘快照', async () => {
  const view = render(<LiuYaoNativeBoard chart={source} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', source)).not.toBeNull());
  const previous = resolveTechniqueSnapshotForChart('sixyao', source)!.content;
  chooseNumberCast();
  fireEvent.change(screen.getByLabelText('六爻报数'), { target: { value: '123456' } });
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', source)).toBeNull());
  expect(collectMountedAiSnapshots(sourceSignature(source)).filter(item => item.id === 'liuyao.hexagram')).toHaveLength(0);
  expect(extractChartTechniqueContext(source, ['sixyao']).fullText).not.toContain(previous);
  view.unmount();
});

it('父盘确认编辑后，真实结果只属于已更新的事盘', async () => {
  let published: Record<string, unknown> | undefined;
  const view = render(<LiuYaoNativeBoard chart={source} onWorkspaceChange={value => { published = value; }} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', source)).not.toBeNull());
  chooseNumberCast();
  fireEvent.change(screen.getByLabelText('六爻报数'), { target: { value: '123456' } });
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', source)).toBeNull());
  expect(published).toBeDefined();
  const updated = { ...source, params: published! };
  const draftResult = resolveTechniqueSnapshotForChart('sixyao', updated);
  expect(draftResult?.content).toContain('起卦方式：number');
  expect(collectMountedAiSnapshots(sourceSignature(updated)).some(item => item.id === 'liuyao.hexagram')).toBe(true);
  view.rerender(<LiuYaoNativeBoard chart={updated} onWorkspaceChange={value => { published = value; }} />);
  await waitFor(() => expect(resolveTechniqueSnapshotForChart('sixyao', updated)?.meta?.sourceSignature).toBe(sourceSignature(updated)));
  expect(resolveTechniqueSnapshotForChart('sixyao', updated)?.content).toBe(draftResult?.content);
  expect(resolveTechniqueSnapshotForChart('sixyao', source)).toBeNull();
  expect(collectMountedAiSnapshots(sourceSignature(updated)).some(item => item.id === 'liuyao.hexagram')).toBe(true);
  view.unmount();
});
