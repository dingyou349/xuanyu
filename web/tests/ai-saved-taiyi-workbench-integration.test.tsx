import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { TaiYiNativeBoard } from '../src/renderers/taiyi/TaiYiNativeBoard';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';
import fixture from './fixtures/taiyi-historical-v312.json';
import { __resetAiSnapshots } from '../src/ai/snapshotRegistry';
import { __resetTechniqueSnapshots } from '../src/ai/techniqueSnapshots';

const { api, saveLocal, listLocal, getLocal } = vi.hoisted(() => ({ api: vi.fn(), saveLocal: vi.fn(), listLocal: vi.fn(), getLocal: vi.fn() }));
vi.mock('../src/api', async original => ({ ...await original<typeof import('../src/api')>(), publicApi: api }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { saveLocal, listLocal, getLocal } }));
vi.mock('../src/renderers/taiyi/TaiYiSourceDerivedPanel', () => ({ TaiYiSourceDerivedPanel: () => null }));

beforeEach(() => { localStorage.clear(); __resetAiSnapshots(); __resetTechniqueSnapshots(); vi.resetAllMocks(); });

it('实际工作台保存后按同一记录的快照和盘面生成预览', async () => {
  const params = { ...fixture.cases[0].params, date: '1990-01-01', time: '12:00:00' };
  const result = { ...fixture.cases[0].result, dateStr: params.date, timeStr: params.time };
  api.mockResolvedValue({ result }); saveLocal.mockResolvedValue({ id: 'taiyi-id' });
  const board = render(<TaiYiNativeBoard chart={{ kind: 'taiyi', params } as any} />);
  await screen.findByLabelText('太乙概览');
  fireEvent.click(screen.getByRole('button', { name: '保存事盘' }));
  fireEvent.change(screen.getByLabelText('事盘名称'), { target: { value: '合成太乙事盘' } });
  fireEvent.click(screen.getByRole('button', { name: /^保存$/ }));
  await waitFor(() => expect(saveLocal).toHaveBeenCalledTimes(1));
  const [chart, metadata] = saveLocal.mock.calls[0];
  expect(metadata.settings.aiSnapshot).toContain('太乙');
  board.unmount(); __resetAiSnapshots(); __resetTechniqueSnapshots();
  const record = { id: 'taiyi-id', name: '合成太乙事盘', recordType: 'case', chart, settings: metadata.settings };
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
