import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import fixture from './fixtures/taiyi-historical-v312.json';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';
import { __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';
import { buildSingleTechniqueContext, pairComputationSignature } from '../src/ai/pairContext';
import { buildSavedTaiyiContext } from '../src/ai/savedTaiyiContext';

const { listLocal, getLocal } = vi.hoisted(() => ({ listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal } }));

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); vi.resetAllMocks(); });

describe('AI 挂载已保存太乙事盘', () => {
  it('选择已保存事盘时按同一记录的盘面和保存口径生成预览', async () => {
    const params = { ...fixture.cases[0].params, date: '1990-01-01', time: '12:00:00',
      options: { style: 3, tn: 0, timeBasis: 'direct', after23NewDay: 1, gameTheory: 0 } };
    const result = { ...fixture.cases[0].result, dateStr: params.date, timeStr: params.time };
    const chart = { kind: 'taiyi', params, result, coreVersion: 'taiyi-case-v1' };
    const record = { id: 'taiyi-id', name: '合成太乙事盘', recordType: 'case', chart,
      settings: { schema: 'taiyi-case-v1', source: 'backend' } };
    listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record);
    render(<AIPanel />);
    const d1 = await openAiTechniqueDetails(false, "source");
    await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /合成太乙事盘/ });
    fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:taiyi-id' } });
    await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:taiyi-id'));
    await closeAiTechniqueDetails();
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析事盘' } });
    const preview = openAiContextPreview();
    await waitFor(() => expect(preview).toHaveTextContent('积数：8494376659'));
    expect(preview).toHaveTextContent('博弈分析：关闭');
    expect(preview).toHaveTextContent('十六宫标记');
  });

  it('参数和冻结盘面不一致时拒绝快照，不退回矛盾的原始结果', () => {
    const base = { recordType: 'case', kind: 'taiyi', coreVersion: 'taiyi-case-v1', name: '测试盘',
      params: { ...fixture.cases[0].params, date: '2001-01-01', options: { style: 3, tn: 0 } },
      result: fixture.cases[0].result, settings: { schema: 'taiyi-case-v1', aiSnapshot: '旧盘伪造文本' } };
    const outcome = buildSavedTaiyiContext(base);
    expect(outcome.status).toBe('missing');
    const context = buildSingleTechniqueContext(base, ['taiyi'], { computed: { signature: pairComputationSignature(base, null, ['taiyi']), self: { taiyi: outcome }, partner: {}, relationships: [] } });
    expect(context.missingTechniques).toContain('太乙神数十六宫');
    expect(context.fullText).not.toContain('旧盘伪造文本');
    expect(context.fullText).not.toContain('8494376659');
  });

  it('真太阳时跨日时校验原始钟表时和实际排盘时，拒绝拼接的其他盘面', () => {
    const params = { ...fixture.cases[0].params, date: '2001-02-03', time: '00:05:06',
      options: { style: 3, tn: 0, timeBasis: 'trueSolar', after23NewDay: 1, gameTheory: 0 } };
    const result = { ...fixture.cases[0].result, dateStr: '2001-02-02', timeStr: '23:36:55',
      clockTime: '2001-02-03 00:05:06', calculationTime: '2001-02-02 23:36:55', realSunTime: '2001-02-02 23:36:55' };
    const source = { recordType: 'case', kind: 'taiyi', params, result, settings: { schema: 'taiyi-case-v1', source: 'backend' } };
    expect(buildSavedTaiyiContext(source).status).toBe('ready');
    expect(buildSavedTaiyiContext({ ...source, result: { ...result, clockTime: '2001-02-04 00:05:06' } }).status).toBe('missing');
    expect(buildSavedTaiyiContext({ ...source, result: { ...result, calculationTime: '2001-02-02 22:36:55' } }).status).toBe('missing');
    expect(buildSavedTaiyiContext({ ...source, result: { ...result, clockTime: undefined } }).status).toBe('missing');
  });

  it('刷新后的事盘结果发生变化时不复用旧计算', () => {
    const original = { recordType: 'case', kind: 'taiyi', coreVersion: 'taiyi-case-v1', name: '测试盘',
      params: fixture.cases[0].params, result: fixture.cases[0].result, settings: { schema: 'taiyi-case-v1' } };
    const next = { ...original, result: { ...original.result, dateStr: '2001-01-01' } };
    const old = { signature: pairComputationSignature(original, null, ['taiyi']), self: { taiyi: { status: 'ready' as const, content: '旧事盘结果' } }, partner: {}, relationships: [] };
    expect(pairComputationSignature(next, null, ['taiyi'])).not.toBe(old.signature);
    expect(buildSingleTechniqueContext(next, ['taiyi'], { computed: old }).fullText).not.toContain('旧事盘结果');
  });
});
