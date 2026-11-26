import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { AiAgentRun, type AiAgentActivity } from '../src/ai/AiAgentRun';

const preview = '  启用资料\n<strong>完整原文</strong>\n' + '长'.repeat(300) + '\n';

const awaiting: AiAgentActivity = {
  phase: 'approval',
  steps: [
    { id: 'prepare', label: '准备命盘', state: 'preparing' },
    { id: 'tool-one', label: '读取启用资料', state: 'approval', preview },
    { id: 'tool-two', label: '读取对话记忆', state: 'approval', preview: '记忆正文' },
  ],
};

it('lets the user review exact outbound content, then approve or deny the corresponding step', () => {
  const onDecision = vi.fn();
  const { rerender } = render(<AiAgentRun activity={awaiting} onDecision={onDecision} />);
  const steps = within(screen.getByRole('list', { name: '工具步骤' })).getAllByRole('listitem');
  expect(steps[0]).toHaveTextContent('准备中');
  expect(steps[1]).toHaveTextContent('待确认');
  const outbound = within(steps[1]).getByRole('region', { name: '将发送给模型的内容' });
  expect(outbound.textContent).toBe(preview);
  expect(outbound.querySelector('strong')).toBeNull();

  const approve = within(steps[1]).getByRole('button', { name: '允许发送' });
  approve.focus();
  fireEvent.click(approve);
  expect(onDecision).toHaveBeenCalledWith('tool-one', true);

  rerender(<AiAgentRun activity={{ ...awaiting, steps: [awaiting.steps[0], { ...awaiting.steps[1], state: 'approved' }, awaiting.steps[2]] }} onDecision={onDecision} />);
  expect(steps[1]).toHaveTextContent('已允许');
  expect(steps[1]).toContainElement(document.activeElement as HTMLElement);
  expect(within(steps[1]).queryByRole('button', { name: '允许发送' })).toBeNull();
  const history = within(steps[1]).getByRole('button', { name: '查看内容' });
  expect(history).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(history);
  expect(within(steps[1]).getByRole('region', { name: '内容预览' }).textContent).toBe(preview);

  fireEvent.click(within(steps[2]).getByRole('button', { name: '拒绝' }));
  expect(onDecision.mock.calls).toEqual([['tool-one', true], ['tool-two', false]]);
  rerender(<AiAgentRun activity={{ ...awaiting, phase: 'working', steps: [awaiting.steps[0], { ...awaiting.steps[1], state: 'approved' }, { ...awaiting.steps[2], state: 'denied' }] }} onDecision={onDecision} />);
  expect(steps[2]).toHaveTextContent('已拒绝');
});

it('displays late errors and removes actionable approval and steering from terminal runs', () => {
  render(<AiAgentRun
    activity={{ phase: 'stopped', steps: [{ ...awaiting.steps[0], state: 'error', detail: '计算资料读取失败。' }, ...awaiting.steps.slice(1)] }}
    onDecision={vi.fn()}
  />);
  expect(screen.getByRole('status')).toHaveTextContent('已停止');
  expect(screen.getByText('计算资料读取失败。')).toBeVisible();
  expect(screen.getByText('失败')).toBeVisible();
  expect(screen.queryByRole('button', { name: '允许发送' })).toBeNull();
  expect(screen.queryByRole('textbox', { name: '补充要求' })).toBeNull();
});
