import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { LiuYaoNativeBoard } from '../src/renderers/liuyao/LiuYaoNativeBoard';
import { collectMountedAiSnapshots, __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { buildSavedLiuyaoContext } from '../src/ai/savedLiuyaoContext';
import { prepareCaseTechniqueResults } from '../src/ai/caseTechniqueComputation';
import { AIPanel } from '../src/AIPanel';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); });

describe('六爻事盘从已保存的工作台参数挂载', () => {
  it('使用工作台保存的冻结卦象与流派设置，重建同一盘', async () => {
    const save = vi.fn();
    const chart = { kind: 'guazhan', name: '合成六爻', params: { date: '2026-10-17', time: '12:00:00', zone: '+08:00', longitude: 116.4, latitude: 39.9, options: { castMode: 'number', numberValue: '123' } }, result: {} };
    const view = render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
    await waitFor(() => expect(save.mock.calls.some(([value]) => value?.options?.liuyaoFrozenCast)).toBe(true));
    const saved = save.mock.calls.map(([value]) => value).find(value => value?.options?.liuyaoFrozenCast);
    const original = collectMountedAiSnapshots().find(item => item.id === 'liuyao.hexagram')!.text;
    const frozen = JSON.parse(saved.options.liuyaoFrozenCast);
    expect(frozen.lines).toHaveLength(6);
    view.unmount();
    const restored = buildSavedLiuyaoContext({ ...chart, params: saved });
    expect(restored.status).toBe('ready');
    expect(restored.sourceNote).toContain('数字卦');
    expect(restored.sourceNote).toContain('冻结卦象');
    const originalGua = original.match(/^本卦：([^（；]+)/m)?.[1];
    expect(originalGua).toBeTruthy();
    expect(restored.content).toContain(`本卦：${originalGua}`);
    expect(restored.content).toContain('2026-10-17 12:00:00');
    const mounted = await prepareCaseTechniqueResults({ ...chart, recordType: 'case', params: saved }, ['liuyao']);
    expect(mounted.self.liuyao.content).toContain(`本卦：${originalGua}`);
    frozen.lines.forEach((value: number, i: number) => {
      expect(mounted.self.liuyao.content).toContain(`第${i + 1}爻：${value ? '阳' : '阴'}爻${frozen.moving.includes(i + 1) ? '（动）' : '（静）'}`);
    });
  });

  it('冻结卦象无效或与输入不符时拒绝重新随机起卦', async () => {
    const save = vi.fn();
    const chart = { kind: 'guazhan', params: { date: '2026-10-17', time: '12:00:00', zone: '+08:00', options: { castMode: 'number', numberValue: '123' } }, result: {} };
    const view = render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
    await waitFor(() => expect(save.mock.calls.some(([value]) => value?.options?.liuyaoFrozenCast)).toBe(true));
    const saved = save.mock.calls.map(([value]) => value).find(value => value?.options?.liuyaoFrozenCast);
    view.unmount();
    expect(buildSavedLiuyaoContext({ ...chart, params: { ...saved, options: { ...saved.options, liuyaoFrozenCast: '{broken' } } }).status).toBe('missing');
    expect(buildSavedLiuyaoContext({ ...chart, params: { ...saved, options: { ...saved.options, numberValue: '987' } } }).status).toBe('missing');
    const invalid = { ...chart, recordType: 'case', params: { ...saved, options: { ...saved.options, liuyaoFrozenCast: '{broken' } } };
    const result = await prepareCaseTechniqueResults(invalid, ['liuyao']);
    expect(result.self.liuyao.status).toBe('missing');
    expect(result.self.liuyao.content).not.toContain('起卦方式：time');
  });

  it('从 AI 选择该事盘时实际发送预览采用冻结的六爻结果', async () => {
    const save = vi.fn();
    const chart = { kind: 'guazhan', name: '合成六爻', params: { date: '2026-10-17', time: '12:00:00', zone: '+08:00', options: { castMode: 'number', numberValue: '123' } }, result: {} };
    const board = render(<LiuYaoNativeBoard chart={chart} onSaveParams={save} />);
    await waitFor(() => expect(save.mock.calls.some(([value]) => value?.options?.liuyaoFrozenCast)).toBe(true));
    const saved = save.mock.calls.map(([value]) => value).find(value => value?.options?.liuyaoFrozenCast);
    const originalGua = collectMountedAiSnapshots().find(item => item.id === 'liuyao.hexagram')!.text.match(/^本卦：([^（；]+)/m)![1];
    board.unmount();
    listLocal.mockResolvedValue([{ id: 'case-id', name: '合成六爻', recordType: 'case', chart }]);
    getLocal.mockResolvedValue({ id: 'case-id', name: '合成六爻', recordType: 'case', chart: { ...chart, params: saved }, settings: {} });
    render(<AIPanel />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成六爻/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
    expect(within(d1).getByText(/事盘.*合成六爻/, { selector: 'strong' })).toBeInTheDocument();
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析保存的事盘' } });
    const preview = openAiContextPreview();
    await waitFor(() => expect(preview).toHaveTextContent(originalGua));
    expect(preview).toHaveTextContent('起盘时间：2026-10-17 12:00:00');
    expect(preview).not.toHaveTextContent('公历生辰：2026-10-17');
  });
});
