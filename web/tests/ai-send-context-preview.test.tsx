import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AiSendContextPreview } from '../src/ai/AiSendContextPreview';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS } from '../src/ai/aiWorkspaceStore';

function makeContext(techniqueText: string, sourceContextInjectionEnabled = true) {
  return buildAiSendContext({
    userPrompt: '请分析',
    techniqueText,
    subjectFactsText: '【已开启实况】示例实况',
    materials: [],
    template: null,
    conversationMessages: [],
    settings: { ...DEFAULT_ADVANCED_SETTINGS, sourceContextInjectionEnabled },
  });
}

describe('发送前技法预览', () => {
  it('默认显示当前技法内容的摘要，并可直接展开本轮实际来源全文', () => {
    const source = `【命盘】示例甲\n【八字】甲盘的计算结果\n${'完整正文'.repeat(150)}`;
    const context = makeContext(source);
    render(<AiSendContextPreview context={context} error={null} />);

    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText(/命盘.*技法.*\d+\s*字/)).toBeVisible();
    expect(within(preview).getByText(/甲盘的计算结果/)).toBeVisible();
    expect(within(preview).getByText(/本机资料 0\/0 份/)).toBeVisible();
    expect(within(preview).queryByTestId('ai-send-source-full')).toBeNull();

    fireEvent.click(within(preview).getByRole('button', { name: '查看命盘与技法全文' }));
    const full = within(preview).getByTestId('ai-send-source-full');
    expect(full).toHaveTextContent('甲盘的计算结果');
    expect(full.textContent).toBe(`${source}\n\n【已开启实况】示例实况`);
    expect(context.messages[0].content).toContain(full.textContent);
    const region = within(preview).getByRole('region', { name: '本轮命盘与技法上下文' });
    expect(region).toHaveAttribute('tabindex', '0');
    region.focus();
    fireEvent.keyDown(region, { key: 'Escape' });
    expect(within(preview).queryByTestId('ai-send-source-full')).toBeNull();
    expect(within(preview).getByRole('button', { name: '查看命盘与技法全文' })).toHaveFocus();
  });

  it('切盘后预览随真实发送内容更新，计算中状态明确', () => {
    const { rerender } = render(<AiSendContextPreview context={makeContext('【八字】甲盘结果')} error={null} />);
    fireEvent.click(screen.getByRole('button', { name: '查看命盘与技法全文' }));
    rerender(<AiSendContextPreview context={makeContext('【紫微】乙盘结果')} error={null} pending />);
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText(/命盘.*技法.*计算中/)).toBeVisible();
    expect(within(preview).getByTestId('ai-send-source-full')).toHaveTextContent('乙盘结果');
    expect(within(preview).getByTestId('ai-send-source-full')).not.toHaveTextContent('甲盘结果');
  });

  it('关闭来源注入时明确提示，且不显示被关闭的盘面内容', () => {
    render(<AiSendContextPreview context={makeContext('【八字】不应发送的内容', false)} error={null} />);
    const preview = screen.getByTestId('ai-send-context-preview');
    expect(within(preview).getByText('命盘与技法注入已关闭')).toBeVisible();
    expect(within(preview).queryByText(/不应发送的内容/)).toBeNull();
    expect(within(preview).queryByRole('button', { name: '查看命盘与技法全文' })).toBeNull();
  });

  it('发送预览详情可用键盘滚动，并可按 Escape 收起后返回按钮', () => {
    render(<AiSendContextPreview context={makeContext('【八字】甲盘结果')} error={null} />);
    fireEvent.click(screen.getByRole('button', { name: '详情' }));
    const details = screen.getByRole('region', { name: '发送预览详情' });
    expect(details).toHaveAttribute('tabindex', '0');
    details.focus();
    fireEvent.keyDown(details, { key: 'Escape' });
    expect(screen.queryByRole('region', { name: '发送预览详情' })).toBeNull();
    expect(screen.getByRole('button', { name: '详情' })).toHaveFocus();
  });
});
