import React from 'react';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AiCustomConfigModal } from '../src/ai/AiCustomConfigModal';
import { getDefaultCustomConfig, getStoredCustomConfig, saveStoredCustomConfig, streamChatCompletion } from '../src/aiModelService';

afterEach(() => { localStorage.removeItem('horosa.ai.custom_config'); vi.restoreAllMocks(); });

describe('AI 配置存储与零值', () => {
  it('零温度保存后回显，并按零值发送', async () => {
    const cfg = { ...getDefaultCustomConfig(), apiKey:'synthetic', temperature:0 };
    saveStoredCustomConfig(cfg);
    expect(getStoredCustomConfig().temperature).toBe(0);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n', { status:200 }));
    await streamChatCompletion({mode:'custom',customConfig:getStoredCustomConfig(),messages:[{role:'user',content:'test'}],onChunk:()=>{}});
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).temperature).toBe(0);
  });

  it('配置窗口准确说明密钥保存在本机且未加密', () => {
    render(<AiCustomConfigModal customConfig={getDefaultCustomConfig()} setCustomConfig={()=>{}} onClose={()=>{}} onSave={()=>{}} />);
    expect(screen.getByText(/未加密.*localStorage/)).toBeInTheDocument();
    expect(screen.queryByText(/仅加密保存在/)).not.toBeInTheDocument();
  });
});
