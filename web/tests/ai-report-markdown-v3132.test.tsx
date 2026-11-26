import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AiChatStreamView } from '../src/ai/AiChatStreamView';

describe('3.13.2 AI 回复排版', () => {

  it('合并相邻粗体并保留代码中的星号，消息原文不变', () => {
    const raw = '**甲****乙**\n\n`**代码****原样**`\n\n```text\n**围栏****原样**\n```';
    const { container } = render(<AiChatStreamView chatMessages={[{ id:'1', role:'assistant', content:raw, createdAt:0 }]} isStreaming={false} streamingText='' streamingReasoning='' />);
    expect(container.querySelector('.ai-markdown-body strong')?.textContent).toBe('甲乙');
    expect(container.querySelector('.ai-markdown-body p code')?.textContent).toBe('**代码****原样**');
    expect(container.querySelector('.ai-markdown-body pre code')?.textContent?.trim()).toBe('**围栏****原样**');
    expect(raw).toContain('**甲****乙**');
  });

  it('流式半截粗体暂时闭合，完成后使用原文重新呈现', () => {
    const view = render(<AiChatStreamView chatMessages={[]} isStreaming streamingText='结论是**重点' streamingReasoning='' />);
    expect(view.container.querySelector('.streaming strong')?.textContent).toBe('重点');
    view.rerender(<AiChatStreamView chatMessages={[{ id:'2', role:'assistant', content:'结论是**重点**和后续', createdAt:0 }]} isStreaming={false} streamingText='' streamingReasoning='' />);
    expect(screen.getByText('重点').tagName).toBe('STRONG');
    expect(view.container.querySelector('.streaming')).toBeNull();
  });
});
