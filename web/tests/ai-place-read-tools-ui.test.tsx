import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import * as placeTools from '../src/ai/placeReadTools';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';

afterEach(() => vi.restoreAllMocks());

it('离线地点结果在预览后经批准才发给模型', async () => {
  const action = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 'p1', name: 'resolve_place', args: { query: '北京', dateStr: '2000-01-01' } }] }) + '\n```';
  const request = vi.fn().mockResolvedValueOnce(action).mockResolvedValueOnce('请确认地点');
  render(<AiReadOnlyToolsDialog goal="查北京" source={{ sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] }}
    model="测试模型" contextBlocked={false} isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  const approve = await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('北京');
  expect(dialog).toHaveTextContent('+08:00');
  expect(request).toHaveBeenCalledTimes(1);
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(approve);
  await within(dialog).findByText('请确认地点');
  expect(request.mock.calls[1][0]).toEqual(preview);
});

it('地点库读取期间停止后，迟到的结果不会展示或发送', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  const load = vi.spyOn(placeTools, 'readPlaceToolData').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const request = vi.fn().mockResolvedValue('```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 'p1', name: 'resolve_place', args: { query: '北京' } }] }) + '\n```');
  render(<AiReadOnlyToolsDialog goal="查地点" source={{ sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] }}
    model="测试模型" contextBlocked={false} isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  await act(async () => finish([{ tool: 'resolve_place', label: '地点', content: '迟到的地点结果' }]));
  expect(screen.queryByText('迟到的地点结果')).toBeNull();
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
