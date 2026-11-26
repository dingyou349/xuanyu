import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import * as xuanshiTools from '../src/ai/xuanshiReadTools';
import * as publicTools from '../src/ai/publicReadTools';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';

afterEach(() => vi.restoreAllMocks());
const source = { sourceText: '', sourceEnabled: false, materialsText: '', materialsEnabled: false, records: [] };
const action = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
  calls: [{ id: 'x1', name: 'search_xuanshi', args: { query: '周公', kind: 'events' } }] }) + '\n```';

it('玄史检索结果经过预览批准后，才以预览中的内容发送', async () => {
  vi.spyOn(xuanshiTools, 'readXuanshiToolData').mockResolvedValue([{ tool: 'search_xuanshi', label: '玄史资料检索',
    content: JSON.stringify({ source: '随包玄史资料库', items: [{ id: 'e-1', title: '周公占梦', citation: '史记·示例' }] }) }]);
  const request = vi.fn().mockResolvedValueOnce(action).mockResolvedValueOnce('找到一条资料');
  render(<AiReadOnlyToolsDialog goal="检索玄史" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  const approve = await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(dialog).toHaveTextContent('周公占梦');
  expect(dialog).toHaveTextContent('史记·示例');
  expect(request).toHaveBeenCalledTimes(1);
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(approve);
  await within(dialog).findByText('找到一条资料');
  expect(request.mock.calls[1][0]).toEqual(preview);
});

it('读取中停止时丢弃迟到结果，不向模型发送', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  const load = vi.spyOn(xuanshiTools, 'readXuanshiToolData').mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const request = vi.fn().mockResolvedValue(action);
  render(<AiReadOnlyToolsDialog goal="检索玄史" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  await act(async () => finish([{ tool: 'search_xuanshi', label: '玄史', content: '迟到结果' }]));
  expect(screen.queryByText('迟到结果')).toBeNull();
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it('在同一审核路径展示新参考工具的分页结果，批准后发送同一份内容', async () => {
  const result = { tool: 'browse_xuanshi', label: '玄史目录 · terms', content: '{"source":"玄史资料库","nextOffset":500,"content":"日食"}' } as const;
  const load = vi.spyOn(publicTools, 'readPublicToolData').mockResolvedValue([result]);
  const browse = '```horosa-action\n' + JSON.stringify({ __horosaType: 'action', __schema: 1,
    calls: [{ id: 'b1', name: 'browse_xuanshi', args: { view: 'terms', maxChars: 500 } }] }) + '\n```';
  const request = vi.fn().mockResolvedValueOnce(browse).mockResolvedValueOnce('已读术语表');
  render(<AiReadOnlyToolsDialog goal="玄史术语" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} onComplete={() => {}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  const approve = await within(dialog).findByRole('button', { name: '批准并继续' });
  expect(load).toHaveBeenCalledWith([{ id: 'b1', name: 'browse_xuanshi', args: { view: 'terms', maxChars: 500 } }], expect.any(AbortSignal));
  expect(dialog).toHaveTextContent('日食');
  expect(request).toHaveBeenCalledTimes(1);
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(approve);
  await within(dialog).findByText('已读术语表');
  expect(request.mock.calls[1][0]).toEqual(preview);
});
