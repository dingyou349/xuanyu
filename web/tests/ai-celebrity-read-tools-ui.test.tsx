import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import * as celebrities from '../src/ai/celebrityReadTools';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';

afterEach(() => vi.restoreAllMocks());
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const action = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
  calls: [{ id: 'c1', name: 'get_celebrity', args: { id: 'adb-1' } }] }) + '\n```';

it('名人详情与来源经过审核后才按预览发送，并在关闭时释放资源', async () => {
  const close = vi.fn();
  vi.spyOn(celebrities, 'createCelebrityReader').mockReturnValue({ close, read: vi.fn().mockResolvedValue([{
    tool: 'get_celebrity', label: '名人资料详情', content: JSON.stringify({ person: { name: '示例', rodden: 'AA' }, attribution: 'Astro-Databank' }),
  }]) });
  const request = vi.fn().mockResolvedValueOnce(action).mockResolvedValueOnce('找到示例人物');
  const view = render(<AiReadOnlyToolsDialog goal="检索名人" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  const approve = await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('Astro-Databank');
  expect(request).toHaveBeenCalledTimes(1);
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(approve);
  await within(dialog).findByText('找到示例人物');
  expect(request.mock.calls[1][0]).toEqual(preview);
  view.unmount();
  expect(close).toHaveBeenCalledOnce();
});

it('停止读取后不展示或发送迟到的名人资料', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  const load = vi.fn().mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  vi.spyOn(celebrities, 'createCelebrityReader').mockReturnValue({ close: vi.fn(), read: load });
  const request = vi.fn().mockResolvedValue(action);
  render(<AiReadOnlyToolsDialog goal="检索名人" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  await act(async () => finish([{ tool: 'get_celebrity', label: '名人资料', content: '迟到结果' }]));
  expect(screen.queryByText('迟到结果')).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
