import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AiReadOnlyToolsDialog } from '../src/ai/AiReadOnlyToolsDialog';
import type { ReadOnlyToolData } from '../src/ai/readOnlyTools';

const source = { sourceText: '', sourceEnabled: false, materialsText: '整篇资料正文', materialsEnabled: true, records: [] };
const action = (id: string, name: string, args: unknown = {}) => `\`\`\`horosa-action\n${JSON.stringify({
  __horosaType: 'action', __schema: 1, calls: [{ id, name, args }],
})}\n\`\`\``;
const snapshot = (text: string): ReadOnlyToolData => ({ tool: 'search_materials', label: '资料检索', content: JSON.stringify({ hits: [{ text }] }) });

it('检索快照逐轮预览后才发送，下一轮累计预算', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }))
    .mockResolvedValueOnce(action('s2', 'search_materials', { query: '行星' })).mockResolvedValueOnce('资料结论');
  const first = snapshot('合成片段一'), second = snapshot('合成片段二');
  const load = vi.fn().mockResolvedValueOnce([first]).mockResolvedValueOnce([second]);
  render(<AiReadOnlyToolsDialog goal="分析资料" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} loadMaterialData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  const dialog = await screen.findByRole('dialog', { name: '只读工具对话' });
  await within(dialog).findByText(first.content);
  expect(request).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(request.mock.calls[0][0])).not.toContain('合成片段一');
  const preview = JSON.parse(within(dialog).getByLabelText('本轮完整消息').textContent || '[]');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText(second.content);
  expect(request.mock.calls[1][0]).toEqual(preview);
  expect(load.mock.calls[1][1]).toBe(JSON.stringify(first.content).length - 2);
  expect(JSON.stringify(request.mock.calls[1][0])).not.toContain('合成片段二');
  fireEvent.click(within(dialog).getByRole('button', { name: '批准并继续' }));
  await within(dialog).findByText('资料结论');
  expect(JSON.stringify(request.mock.calls[2][0])).toContain('合成片段二');
});

it('已检索后不能再追加整篇资料，避免绕过字符预算', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }))
    .mockResolvedValueOnce(action('s2', 'read_enabled_materials'));
  const load = vi.fn().mockResolvedValue([snapshot('已批准片段')]);
  render(<AiReadOnlyToolsDialog goal="分析资料" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} loadMaterialData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await screen.findByText(snapshot('已批准片段').content);
  fireEvent.click(screen.getByRole('button', { name: '批准并继续' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('预算');
  expect(JSON.stringify(request.mock.calls)).not.toContain('整篇资料正文');
});

it('整篇资料含转义字符时，预览与发送均按实际编码长度遵守预算', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('m1', 'read_enabled_materials')).mockResolvedValueOnce('完成');
  const longSource = { ...source, materialsText: `资料开头${'"\\'.repeat(300)}资料结尾` };
  render(<AiReadOnlyToolsDialog goal="分析资料" source={longSource} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} materialBudgetChars={100} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await screen.findByRole('button', { name: '批准并继续' });
  const preview = JSON.parse(screen.getByLabelText('本轮完整消息').textContent || '[]');
  const envelope = JSON.parse(preview.at(-1).content.replace('[[__HOROSA_TOOL_RESULTS__]]', ''));
  expect(envelope.results[0].content).toContain('已截断');
  expect(JSON.stringify(envelope.results[0].content).length - 2).toBeLessThanOrEqual(100);
  expect(envelope.results[0].content).not.toContain('资料结尾');
  fireEvent.click(screen.getByRole('button', { name: '批准并继续' }));
  await screen.findByText('完成');
  expect(request.mock.calls[1][0]).toEqual(preview);
});

it('即使检索结果超出预算，界面也不会允许批准发送', async () => {
  const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
  const load = vi.fn().mockResolvedValue([snapshot('星盘' + '"\\'.repeat(100))]);
  render(<AiReadOnlyToolsDialog goal="分析资料" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} loadMaterialData={load} materialBudgetChars={100} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('预算');
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});

it('检索期间资料或账号变化，迟到片段不会展示或发送', async () => {
  let current = true, finish!: (value: ReadOnlyToolData[]) => void;
  const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
  const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
  render(<AiReadOnlyToolsDialog goal="分析资料" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => current} request={request} loadMaterialData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  current = false;
  await act(async () => finish([snapshot('旧资料片段')]));
  expect(screen.queryByText(snapshot('旧资料片段').content)).toBeNull();
  expect(screen.getByRole('alert')).toHaveTextContent('已变化');
  expect(request).toHaveBeenCalledTimes(1);
});

it('停止检索后迟到的片段不会展示或发送', async () => {
  let finish!: (value: ReadOnlyToolData[]) => void;
  const request = vi.fn().mockResolvedValueOnce(action('s1', 'search_materials', { query: '星盘' }));
  const load = vi.fn(() => new Promise<ReadOnlyToolData[]>(resolve => { finish = resolve; }));
  render(<AiReadOnlyToolsDialog goal="分析资料" source={source} model="测试模型" contextBlocked={false}
    isCurrent={() => true} request={request} loadMaterialData={load} onComplete={vi.fn()} onClose={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: '开始只读工具对话' }));
  await waitFor(() => expect(load).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: '停止' }));
  await act(async () => finish([snapshot('迟到资料')]));
  expect(screen.queryByText(snapshot('迟到资料').content)).toBeNull();
  expect(screen.queryByRole('button', { name: '批准并继续' })).toBeNull();
  expect(request).toHaveBeenCalledTimes(1);
});
