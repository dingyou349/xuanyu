import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrialChallenge } from '../src/ai/TrialChallenge';

describe('trial human verification', () => {
  afterEach(() => { delete (window as any).turnstile; vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it('provides a fresh single-use token and clears it on expiry or unmount', async () => {
    let settings: any;
    const remove = vi.fn();
    (window as any).turnstile = { render: vi.fn((_element, options) => { settings = options; return 'widget-1'; }), remove };
    const onToken = vi.fn();
    const view = render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    expect(settings.action).toBe('ai_trial');
    act(() => settings.callback('one-use-token'));
    expect(onToken).toHaveBeenLastCalledWith('one-use-token');
    act(() => settings['expired-callback']());
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByText(/验证已过期/)).toBeInTheDocument();
    view.unmount();
    expect(remove).toHaveBeenCalledWith('widget-1');
    act(() => settings.callback('late-token'));
    expect(onToken).not.toHaveBeenCalledWith('late-token');
  });

  it('shows a retry control rather than granting trial access when verification fails', async () => {
    let settings: any;
    (window as any).turnstile = { render: vi.fn((_element, options) => { settings = options; return 'widget-2'; }), remove: vi.fn() };
    const onToken = vi.fn();
    render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    act(() => settings['error-callback']());
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(screen.getByRole('button', { name: '重新验证' })).toBeInTheDocument();
  });

  it('uses a compact challenge on narrow layouts and clears the old token when its size changes', async () => {
    let width = 259, notify = () => {};
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ width } as DOMRect));
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { notify = callback; }
      observe() {}
      disconnect() {}
    });
    const remove = vi.fn();
    const renderWidget = vi.fn((_element, _options) => `widget-${renderWidget.mock.calls.length}`);
    (window as any).turnstile = { render: renderWidget, remove };
    const onToken = vi.fn();
    render(<TrialChallenge siteKey="synthetic-site-key" onToken={onToken} />);
    await act(async () => {});
    expect(renderWidget.mock.lastCall?.[1]).toMatchObject({ size: 'compact' });
    act(() => (renderWidget.mock.lastCall?.[1] as any).callback('old-token'));
    width = 400;
    await act(async () => { notify(); });
    expect(remove).toHaveBeenCalled();
    expect(onToken).toHaveBeenLastCalledWith(null);
    expect(renderWidget.mock.lastCall?.[1]).toMatchObject({ size: 'flexible' });
  });
});
