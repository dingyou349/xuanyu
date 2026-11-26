import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import type { RecordToolData } from '../src/ai/readOnlyTools';

const id = 'local:00000000-0000-4000-8000-000000000001';
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const action = (callId: string, name: string, args: object = {}) => `\`\`\`horosa-action\n${JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id: callId, name, args }],
})}\n\`\`\``;
const list = { tool: 'list_records' as const, label: '档案目录', content: JSON.stringify({ items: [{ recordId: id, title: '合成档案' }] }), recordIds: [id] };
const detail = { tool: 'get_record_detail' as const, label: '单条档案详情', content: '合成私人备注' };

it('目录批准后才能读取详情；详情和实际发送使用同一预览', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('a', 'list_records'))
    .mockResolvedValueOnce(action('b', 'get_record_detail', { recordId: id })).mockResolvedValueOnce('完成');
  const load = vi.fn().mockResolvedValueOnce([list]).mockResolvedValueOnce([detail]);
  render(<AiReadOnlyToolsDialog goal="查看档案" source={source} model="测试模型" contextBlocked={false} isCurrent={() => true}
    request={request} loadRecordData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText(list.content);
  expect(request).toHaveBeenCalledTimes(1);
  expect(load.mock.calls[0][1]).toEqual([]);
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('合成私人备注');
  expect(load.mock.calls[1][1]).toEqual([id]);
  expect(request).toHaveBeenCalledTimes(2);
  expect(JSON.stringify(request.mock.calls[1][0])).not.toContain('合成私人备注');
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('完成');
  expect(request.mock.calls[2][0]).toEqual(preview);
  expect(JSON.stringify(request.mock.calls[2][0])).toContain('合成私人备注');
});

it('未经批准目录的猜测 ID 不会触发任何档案读取', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('a', 'get_record_detail', { recordId: id }));
  const load = vi.fn();
  render(<AiReadOnlyToolsDialog goal="查看档案" source={source} model="测试模型" contextBlocked={false} isCurrent={() => true}
    request={request} loadRecordData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('目录');
  expect(load).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledTimes(1);
});

it('读取过程中切换账号会丢弃迟到结果', async () => {
  let current = true, finish!: (value: RecordToolData[]) => void;
  const request = vi.fn().mockResolvedValueOnce(action('a', 'list_records'));
  const load = vi.fn(() => new Promise<RecordToolData[]>(resolve => { finish = resolve; }));
  render(<AiReadOnlyToolsDialog goal="查看档案" source={source} model="测试模型" contextBlocked={false} isCurrent={() => current}
    request={request} loadRecordData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  current = false;
  await act(async () => finish([list]));
  expect(screen.queryByText(list.content)).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('已变化');
  expect(request).toHaveBeenCalledTimes(1);
});
