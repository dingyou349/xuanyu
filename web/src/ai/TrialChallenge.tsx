import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface TurnstileApi {
  render(target: HTMLElement, options: Record<string, unknown>): string;
  remove(id: string): void;
}
declare global { interface Window { turnstile?: TurnstileApi } }

const SCRIPT_URL = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let loading: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loading) return loading;
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    let timer = window.setTimeout(() => fail(), 15_000);
    const fail = () => { window.clearTimeout(timer); script.remove(); loading = null; reject(new Error('verification unavailable')); };
    script.onload = () => { window.clearTimeout(timer); if (window.turnstile) resolve(window.turnstile); else fail(); };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return loading;
}

export function TrialChallenge({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const host = useRef<HTMLDivElement>(null);
  const callback = useRef(onToken);
  callback.current = onToken;
  const [attempt, setAttempt] = useState(0);
  const [widgetSize, setWidgetSize] = useState<'compact' | 'flexible'>('flexible');
  const [status, setStatus] = useState<'loading' | 'ready' | 'expired' | 'error'>('loading');
  useLayoutEffect(() => {
    const element = host.current;
    if (!element) return;
    const measure = () => {
      const width = element.getBoundingClientRect().width;
      if (width > 0) setWidgetSize(width < 300 ? 'compact' : 'flexible');
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);
  useEffect(() => {
    let alive = true, widget: string | undefined, api: TurnstileApi | undefined;
    callback.current(null);
    setStatus('loading');
    void loadTurnstile().then((loaded) => {
      if (!alive || !host.current) return;
      api = loaded;
      widget = loaded.render(host.current, {
        sitekey: siteKey, action: 'ai_trial', theme: 'auto', size: widgetSize,
        callback: (token: unknown) => {
          if (!alive || typeof token !== 'string' || !token || token.length > 2048) return;
          callback.current(token); setStatus('ready');
        },
        'expired-callback': () => { if (alive) { callback.current(null); setStatus('expired'); } },
        'error-callback': () => { if (alive) { callback.current(null); setStatus('error'); } },
      });
    }).catch(() => { if (alive) { callback.current(null); setStatus('error'); } });
    return () => { alive = false; if (widget && api) api.remove(widget); };
  }, [siteKey, attempt, widgetSize]);
  return <div className="ai-trial-challenge">
    <p>免登录试用最多 5 次；同一网络可能共用次数。每次发送都需要验证，单次内容最多 64000 个字符，回复长度也受限制。</p>
    <div ref={host} aria-label="试用人机验证" />
    <p role="status">{status === 'loading' ? '正在进行人机验证…' : status === 'ready' ? '验证完成，可以发送。'
      : status === 'expired' ? '验证已过期，请重新验证。' : '验证暂不可用，请检查网络后重试。'}</p>
    {(status === 'expired' || status === 'error') && <ShadcnButton unstyled type="button" onClick={() => setAttempt(value => value + 1)}>重新验证</ShadcnButton>}
  </div>;
}
