import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AIPanel } from '../src/AIPanel';
import { pairComputationSignature } from '../src/ai/pairContext';
import { streamChatCompletion } from '../src/aiModelService';

const { listLocal, prepareSingle } = vi.hoisted(() => ({ listLocal: vi.fn(), prepareSingle: vi.fn() }));
vi.mock('../src/archive/repository', () => ({ archiveRepository: { listLocal } }));
vi.mock('../src/ai/pairComputation', () => ({ prepareSingleTechniqueResults: prepareSingle, preparePairTechniqueResults: vi.fn(), prepareSingleDirectedFigureResults: vi.fn(),
  createTechniqueComputationCache: () => ({ get: () => undefined, set: () => {}, clear: () => {} }) }));
vi.mock('../src/aiModelService', async original => ({ ...await original<typeof import('../src/aiModelService')>(), streamChatCompletion: vi.fn(async () => '合成回答') }));

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks(); listLocal.mockResolvedValue([]);
  prepareSingle.mockImplementation(async (source, keys) => ({ signature: pairComputationSignature(source, null, keys),
    self: { natal: { status: 'ready', content: `实际计算来源：${source.params.date} ${source.params.time}` } }, partner: {}, relationships: [] }));
});

describe('AI 即时来源与发送内容', () => {
  it('自定义命盘进入真实预览和请求，旧命盘不再作为当前主体', async () => {
    render(<AIPanel />);
    fireEvent.click(screen.getByRole('button', { name: '命盘时间' }));
    const form = screen.getByRole('region', { name: '命盘时间' });
    fireEvent.change(within(form).getByLabelText('日期'), { target: { value: '2001-02-03' } });
    fireEvent.change(within(form).getByLabelText('时间'), { target: { value: '04:05:06' } });
    fireEvent.change(within(form).getByLabelText('姓名'), { target: { value: '临时甲' } });
    fireEvent.change(within(form).getByLabelText('经度'), { target: { value: '116e24' } });
    fireEvent.change(within(form).getByLabelText('纬度'), { target: { value: '39n54' } });
    expect(within(form).getByRole('button', { name: '挂载此时间' })).not.toBeDisabled();
    fireEvent.click(within(form).getByRole('button', { name: '挂载此时间' }));
    expect(within(form).queryByRole('alert')).toBeNull();
    await waitFor(() => expect(screen.getByLabelText('本人命盘')).toHaveDisplayValue(/临时甲/));
    await waitFor(() => expect(prepareSingle).toHaveBeenCalledWith(expect.objectContaining({ name: '临时甲', params: expect.objectContaining({ date: '2001-02-03' }) }), expect.anything(), expect.anything()));
    fireEvent.change(screen.getByRole('textbox', { name: '输入研判问题' }), { target: { value: '分析这张盘' } });
    fireEvent.click(within(screen.getByTestId('ai-send-context-preview')).getByRole('button', { name: '详情' }));
    await waitFor(() => expect(screen.getByTestId('ai-send-system-preview')).toHaveTextContent('实际计算来源：2001-02-03 04:05:06'));
    expect(screen.getByTestId('ai-send-system-preview')).not.toHaveTextContent('实际计算来源：1990-01-01');
    await waitFor(() => expect(screen.getByRole('button', { name: '发送消息' })).not.toBeDisabled());
    fireEvent.click(screen.getByRole('button', { name: '发送消息' }));
    await waitFor(() => expect(streamChatCompletion).toHaveBeenCalled());
    const messages = JSON.stringify(vi.mocked(streamChatCompletion).mock.calls.at(-1)![0].messages);
    expect(messages).toContain('实际计算来源：2001-02-03 04:05:06');
    expect(messages).not.toContain('实际计算来源：1990-01-01');
  });
});
