import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import * as zeriTools from '../src/ai/zeriReadTools';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';

afterEach(() => vi.restoreAllMocks());
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const action = (id: string, name: string, args: unknown) => '```horosa-action\n' + JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id, name, args }],
}) + '\n```';
const weekend = { type: 'week_day', params: { values: ['六', '日'] } };

it('条件目录、搜索结果和单日解释均须逐轮批准才发给模型', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('z1', 'list_zeri_conditions', { school: 'huangli' }))
    .mockResolvedValueOnce(action('z2', 'search_zeri', { school: 'huangli', start: '2026-10-17', end: '2026-10-23', conditions: weekend }))
    .mockResolvedValueOnce(action('z3', 'explain_zeri', { school: 'huangli', at: '2026-10-17', conditions: weekend }))
    .mockResolvedValueOnce('示例回答');
  render(<AiReadOnlyToolsDialog goal="找示例周末" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  expect(await within(dialog).findByText(/黄历择日条件目录/)).toBeInTheDocument();
  expect(request).toHaveBeenCalledTimes(1);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(await within(dialog).findByText(/黄历择日搜索/)).toBeInTheDocument();
  expect(dialog).toHaveTextContent('2026-10-17');
  expect(request).toHaveBeenCalledTimes(2);
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(await within(dialog).findByText(/黄历择日单日解释/)).toBeInTheDocument();
  expect(request.mock.calls[2][0]).toEqual(preview);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  expect(await within(dialog).findByText('示例回答')).toBeInTheDocument();
});

it('停止时取消扫描并丢弃迟到数据', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  let signal: AbortSignal | undefined;
  const load = vi.spyOn(zeriTools, 'readZeriToolData').mockImplementation((_calls, s) => {
    signal = s; return new Promise(resolve => { finish = resolve; });
  });
  const request = vi.fn().mockResolvedValue(action('z1', 'search_zeri', {
    school: 'huangli', start: '2026-10-17', end: '2026-10-23', conditions: weekend,
  }));
  render(<AiReadOnlyToolsDialog goal="找示例周末" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  expect(signal?.aborted).toBe(true);
  await act(async () => finish([{ tool: 'search_zeri', label: '黄历择日搜索', content: '迟到结果' }]));
  expect(screen.queryByText('迟到结果')).toBeNull();
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
