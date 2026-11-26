import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/button';
import { Checkbox } from '../components/ui/checkbox';
import { XQToastNotice } from '../components/xq-ui/XQToast';
import { browserDesktopNotificationEnvironment, DESKTOP_TASK_PREF_EVENT, desktopTaskNotificationsEnabled,
  sendDesktopTestNotification, setDesktopTaskNotifications, type DesktopNotificationEnvironment } from './desktopTaskNotifications';

interface Props {
  owner: string;
  isCurrent?: () => boolean;
  environment?: DesktopNotificationEnvironment;
}

export function TaskDesktopSettings({ owner, isCurrent, environment }: Props) {
  const env = useMemo(() => environment || browserDesktopNotificationEnvironment(() => !isCurrent || isCurrent()), [environment, isCurrent]);
  const [enabled, setEnabled] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const epoch = useRef(0);
  useEffect(() => {
    epoch.current++; setBusy(false); setError('');
    const refresh = () => {
      if (!env) { setEnabled(false); return; }
      try { setEnabled(desktopTaskNotificationsEnabled(owner, env)); }
      catch { setEnabled(false); setError('无法读取系统通知设置，请检查本机存储。'); }
    };
    refresh(); window.addEventListener(DESKTOP_TASK_PREF_EVENT, refresh); window.addEventListener('storage', refresh);
    return () => { epoch.current++; window.removeEventListener(DESKTOP_TASK_PREF_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, [owner, env]);
  async function change(next: boolean) {
    if (!env || busy || (isCurrent && !isCurrent())) return;
    const ticket = epoch.current;
    const current = () => epoch.current === ticket && env.isCurrent() && (!isCurrent || isCurrent());
    const scoped = { ...env, isCurrent: current };
    setBusy(true); setError('');
    try {
      const changed = await setDesktopTaskNotifications(owner, next, scoped);
      if (!current()) return;
      if (!changed && next) setError('浏览器未授予系统通知权限。');
      setEnabled(desktopTaskNotificationsEnabled(owner, scoped));
    } catch { if (current()) setError('系统通知设置未保存，请检查本机存储。'); }
    finally { if (current()) setBusy(false); }
  }
  async function test() {
    if (!env || busy || (isCurrent && !isCurrent())) return;
    const ticket = epoch.current;
    const current = () => epoch.current === ticket && env.isCurrent() && (!isCurrent || isCurrent());
    const scoped = { ...env, isCurrent: current };
    setBusy(true); setError('');
    try { if (!await sendDesktopTestNotification(owner, scoped) && current()) setError('请先开启系统通知。'); }
    catch { if (current()) setError('无法显示系统通知，请检查浏览器权限。'); }
    finally { if (current()) setBusy(false); }
  }
  return <div className="ai-desktop-notice-settings">
    <XQToastNotice message={error} tone="danger" onConsumed={() => setError('')} />
    <label className="ai-task-toggle"><Checkbox className="ai-task-checkbox" aria-label="系统通知" checked={enabled} disabled={!env || busy}
      onCheckedChange={checked => void change(checked === true)} />系统通知</label>
    <Button unstyled type="button" disabled={!env || !enabled || busy} onClick={() => void test()}>测试通知</Button>
    <p className="ai-side-hint">默认关闭；应用打开时提醒任务状态，系统通知可能显示在锁屏，不包含盘面或回答。</p>
    {!env && <p className="ai-side-hint">当前环境不支持系统通知或跨窗口协调。</p>}
  </div>;
}
