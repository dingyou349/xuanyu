import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AiCommandTextarea } from '../src/ai/AiCommandTextarea';

function Composer({ initial = '/' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return <AiCommandTextarea value={value} onChange={setValue} onSend={() => {}} disabled={false} context={{}} />;
}

describe('AI slash command accessibility', () => {
  it('exposes the active available suggestion and skips unavailable entries', () => {
    render(<Composer />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    const list = screen.getByRole('listbox', { name: '斜杠命令与参数补全' });
    expect(input).toHaveAttribute('aria-controls', list.id);
    const active = document.getElementById(input.getAttribute('aria-activedescendant') || '');
    expect(active).toHaveAttribute('aria-selected', 'true');
    expect(active).toHaveAttribute('aria-disabled', 'false');
    expect(active).toHaveTextContent('/择日');
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    const next = document.getElementById(input.getAttribute('aria-activedescendant') || '');
    expect(next).toHaveAttribute('aria-selected', 'true');
    expect(next).toHaveAttribute('aria-disabled', 'false');
    expect(next).not.toBe(active);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('/fork');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });

  it('scrolls the active suggestion into view while retaining textarea focus', () => {
    const scrollIntoView = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scrollIntoView;
    try {
      const view = render(<Composer />);
      const input = screen.getByRole('textbox', { name: '输入研判问题' });
      input.focus();
      scrollIntoView.mockClear();
      fireEvent.keyDown(input, { key: 'ArrowDown' });
      expect(input).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalled();
      view.unmount();
    } finally {
      HTMLElement.prototype.scrollIntoView = original;
    }
  });

  it('reopens suggestions when the parent clears and refills a previously completed command', () => {
    function ParentComposer() {
      const [value, setValue] = useState('/');
      return <>
        <AiCommandTextarea value={value} onChange={setValue} onSend={() => {}} disabled={false} context={{}} />
        <button type="button" onClick={() => setValue('')}>清空输入</button>
        <button type="button" onClick={() => setValue('/fork')}>从模板填入命令</button>
      </>;
    }

    render(<ParentComposer />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    fireEvent.keyDown(input, { key: 'ArrowDown' });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(input).toHaveValue('/fork');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '清空输入' }));
    fireEvent.click(screen.getByRole('button', { name: '从模板填入命令' }));
    expect(input).toHaveValue('/fork');
    expect(within(screen.getByRole('listbox', { name: '斜杠命令与参数补全' })).getByRole('option', { name: /\/fork/ })).toBeVisible();
  });

  it('preserves multiline input and IME composition without sending early', () => {
    const onSend = vi.fn();
    render(<AiCommandTextarea value="普通文本" onChange={vi.fn()} onSend={onSend} disabled={false} context={{}} />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    expect(input.tagName).toBe('TEXTAREA');
    expect(fireEvent.keyDown(input, { key: 'Enter', shiftKey: true })).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.compositionStart(input);
    expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(true);
    expect(onSend).not.toHaveBeenCalled();
    fireEvent.compositionEnd(input);
    expect(fireEvent.keyDown(input, { key: 'Enter' })).toBe(false);
    expect(onSend).toHaveBeenCalledOnce();
  });

  it('does not complete an unavailable command by pointer, Enter, or Tab', () => {
    const onChange = vi.fn();
    const onSend = vi.fn();
    render(<AiCommandTextarea value="/流年" onChange={onChange} onSend={onSend} disabled={false} context={{}} />);
    const input = screen.getByRole('textbox', { name: '输入研判问题' });
    const list = screen.getByRole('listbox', { name: '斜杠命令与参数补全' });
    const unavailable = within(list).getByRole('option', { name: /流年/ });
    expect(unavailable).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(unavailable);
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(fireEvent.keyDown(input, { key: 'Tab' })).toBe(true);
    expect(onChange).not.toHaveBeenCalled();
    expect(onSend).not.toHaveBeenCalled();
    expect(input).not.toHaveAttribute('aria-activedescendant');
  });
});
