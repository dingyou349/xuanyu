import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { pairComputationSignature } from '../src/ai/pairContext';
import { writeOnlyRulerExaltReception } from '../src/renderers/astroSettings/astroInfoDisplayStore';
import { saveLabSnapshot } from '../src/renderers/auxiliary/labSnapshot';
import { saveZodiacSettings } from '../src/renderers/auxiliary/zodiac/zodiacSettings';
import { sourceSignature } from '../src/ai/sourceIdentity';

const { listLocal, prepareSingle } = vi.hoisted(() => ({ listLocal: vi.fn(), prepareSingle: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal, getLocal: vi.fn() } }));
vi.mock('../src/ai/pairComputation', async original => ({
  ...await original<typeof import('../src/ai/pairComputation')>(),
  prepareSingleTechniqueResults: prepareSingle,
}));

const chart = { id: 'derived-refresh', name: '合成盘', kind: 'astrology', result: {},
  params: { date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4 } } as any;

beforeEach(() => { localStorage.clear(); vi.clearAllMocks(); listLocal.mockResolvedValue([]); });

describe('派生盘预览刷新', () => {
  it('工作台锁定来源时，黄道设置变化会重新校验页面快照', async () => {
    const signature = sourceSignature(chart);
    saveLabSnapshot('zodiacsystems', '黄道制旧快照正文', chart.params, signature);
    render(<AIPanel currentChart={chart} requiredSourceSignature={signature} />);
    fireEvent.click(screen.getByRole('button', { name: '打开技法与命盘设置' }));
    const dialog = screen.getByRole('dialog', { name: '技法与排盘设置' });
    const select = within(dialog).getByRole('combobox', { name: '选择命盘技法' });
    fireEvent.mouseDown(select);
    fireEvent.click(select);
    fireEvent.click(screen.getByRole('option', { name: /^十三分盘 \/ 派生盘/ }));
    fireEvent.keyDown(select, { key: 'Escape' });
    const preview = within(dialog).getByRole('region', { name: '本轮挂载上下文预览' });
    expect(preview).toHaveTextContent('黄道制旧快照正文');
    await act(async () => saveZodiacSettings({ version: 'z14' }));
    expect(preview).not.toHaveTextContent('黄道制旧快照正文');
    expect(prepareSingle).not.toHaveBeenCalled();
  });

  it('页面口径变化后取消旧计算，预览只显示新设置的结果', async () => {
    const pending: Array<{ keys: string[]; signal: AbortSignal; signature: string; resolve: (value: any) => void }> = [];
    prepareSingle.mockImplementation((source, keys, { signal }) => new Promise(resolve => {
      pending.push({ keys, signal, signature: pairComputationSignature(source, null, keys), resolve });
    }));
    render(<AIPanel currentChart={chart} />);
    await waitFor(() => expect(pending.length).toBeGreaterThan(0));
    fireEvent.click(screen.getByRole('button', { name: '打开技法与命盘设置' }));
    const dialog = screen.getByRole('dialog', { name: '技法与排盘设置' });
    fireEvent.click(within(dialog).getByRole('button', { name: /选择挂载技法下拉列表|选择技法详情与扩展选项/ }));
    fireEvent.click(within(dialog).getByRole('checkbox', { name: '十三分盘' }));
    await waitFor(() => expect(pending.some(item => item.keys.includes('hellenastro'))).toBe(true));
    const previous = [...pending].reverse().find(item => item.keys.includes('hellenastro'))!;
    act(() => writeOnlyRulerExaltReception(true));
    await waitFor(() => expect(pending.filter(item => item.keys.includes('hellenastro')).length).toBeGreaterThan(1));
    const current = [...pending].reverse().find(item => item.keys.includes('hellenastro'))!;
    expect(previous.signal.aborted).toBe(true);
    expect(current.signature).not.toBe(previous.signature);
    const result = (item: typeof current, content: string) => ({ signature: item.signature,
      self: { hellenastro: { status: 'ready', content } }, partner: {}, relationships: [] });
    await act(async () => current.resolve(result(current, '新口径十三分盘')));
    await act(async () => previous.resolve(result(previous, '旧口径迟到结果')));
    const preview = within(dialog).getByRole('region', { name: '本轮挂载上下文预览' });
    expect(preview).toHaveTextContent('新口径十三分盘');
    expect(preview).not.toHaveTextContent('旧口径迟到结果');
  });
});
