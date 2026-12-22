import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { buildLocalQimenChart } from '../src/platform/qimen/route';
import { computeQimenFull } from '../src/platform/qimen/qimenAdapter';
import { closeAiTechniqueDetails, openAiContextPreview, openAiTechniqueDetails } from './helpers/aiWorkspaceNavigation';

const { getLocal, listLocal } = vi.hoisted(() => ({ getLocal: vi.fn(), listLocal: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { getLocal, listLocal } }));
beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); });

it('AI 选择奇门事盘后，发送预览使用该档案的九宫结果', async () => {
  const params = { date: '2026-06-21', time: '23:30', zone: '+08:00', longitude: 116.4, latitude: 39.9, gender: 'male',
    options: { paiPanType: 3, qijuMethod: 'chaibu', school: '转盘' } };
  const chart = buildLocalQimenChart(params, { computeQimenFull });
  const record = { id: 'case-id', name: '奇门合成事盘', recordType: 'case', chart, settings: {} };
  listLocal.mockResolvedValue([record]); getLocal.mockResolvedValue(record);
  render(<AIPanel />);
  const d1 = await openAiTechniqueDetails(false, "source");
  await within(within(d1).getByLabelText('本人命盘')).findByRole('option', { name: /奇门合成事盘/ });
  fireEvent.change(within(d1).getByLabelText('本人命盘'), { target: { value: 'local:case-id' } });
  await waitFor(() => expect(within(d1).getByLabelText('本人命盘')).toHaveValue('local:case-id'));
  await closeAiTechniqueDetails();
  fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析奇门事盘' } });
  const preview = openAiContextPreview();
  await waitFor(() => expect(preview).toHaveTextContent('2026-06-21 23:30'));
  expect(preview).toHaveTextContent('九宫');
});
