import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import {openAiTechniqueDetails,openAiTechniqueTab} from './helpers/aiWorkspaceNavigation';
import { beforeEach, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';

const { listLocal, build } = vi.hoisted(() => ({ listLocal: vi.fn(), build: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal } }));
vi.mock('../src/ai/horaryElectionContext', () => ({ buildHoraryElectionContext: build }));

beforeEach(() => { localStorage.clear(); vi.resetAllMocks(); listLocal.mockResolvedValue([]); });

it('判读全局设置变化后清除旧卜卦上下文并重新计算', async () => {
  let revision = 1;
  build.mockImplementation(async () => ({ status: 'ready', content: `卜卦结果口径${revision}` }));
  const chart: any = { id: 'h', name: '合成卜卦', recordType: 'case', kind: 'germany',
    params: { date: '2001-02-03', time: '04:05:06', zone: '+08:00', latitude: 31.23, longitude: 121.47 },
    result: {}, settings: { schema: 'divination-horary-v1', module: 'horary', extra: {} } };
  render(<AIPanel currentChart={chart} />);
  const dialog = await openAiTechniqueDetails();
  openAiTechniqueTab(dialog, 'preview');
  const preview = screen.getByRole('region', { name: '本轮参考资料预览' });
  await waitFor(() => expect(preview).toHaveTextContent('卜卦结果口径1'));
  openAiTechniqueTab(dialog, 'select');
  const row = screen.getByRole('checkbox', { name: '卜卦盘' }).closest('.xy-tech-dlg-card') as HTMLElement;
  expect(within(row).getByText('已就绪')).toBeVisible();
  expect(row).toHaveTextContent('按当前事盘自动计算');
  openAiTechniqueTab(dialog, 'preview');
  revision = 2;
  fireEvent(window, new CustomEvent('horosa:divination-judge-globals-changed'));
  await waitFor(() => expect(preview).toHaveTextContent('卜卦结果口径2'));
  expect(preview).not.toHaveTextContent('卜卦结果口径1');
  expect(build).toHaveBeenCalledTimes(2);
});
