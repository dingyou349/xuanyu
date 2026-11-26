import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { AiAdvancedPanel } from '../src/ai/AiAdvancedPanel';
import { buildAiSendContext } from '../src/ai/aiSendContext';
import { DEFAULT_ADVANCED_SETTINGS, sanitizeAdvancedSettings } from '../src/ai/aiWorkspaceStore';

describe('挂载字符预算设置', () => {
  it('留空按模型自动计算，用户可设置并清空预算', () => {
    const onChangeSettings = vi.fn();
    const { rerender } = render(<AiAdvancedPanel settings={DEFAULT_ADVANCED_SETTINGS} onChangeSettings={onChangeSettings} />);
    const input = screen.getByLabelText('命盘技法字符预算');
    expect(input).toHaveValue(null);
    fireEvent.change(input, { target: { value: '90000' } });
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ mountBudgetChars: 90000 }));
    rerender(<AiAdvancedPanel settings={{ ...DEFAULT_ADVANCED_SETTINGS, mountBudgetChars: 90000 } as typeof DEFAULT_ADVANCED_SETTINGS} onChangeSettings={onChangeSettings} />);
    fireEvent.change(input, { target: { value: '' } });
    expect(onChangeSettings).toHaveBeenLastCalledWith(expect.objectContaining({ mountBudgetChars: null }));
  });

  it('保存设置并用于实际构建，未知模型也可按用户预算发送更多内容', () => {
    const settings = sanitizeAdvancedSettings({ ...DEFAULT_ADVANCED_SETTINGS, mountBudgetChars: 90000 });
    expect((settings as typeof settings & { mountBudgetChars: number }).mountBudgetChars).toBe(90000);
    const source = '盘'.repeat(60000);
    const result = buildAiSendContext({ userPrompt: '请分析', techniqueText: source, materials: [], template: null,
      conversationMessages: [], settings, model: 'unknown-local-model' });
    expect(result.sourceText).toBe(source);
    expect(result.messages[0].content).toContain(source);
  });
});
