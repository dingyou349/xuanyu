import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/button';
import { XQToastNotice } from '../components/xq-ui/XQToast';
import { isCurrentCustomModelIdentity, LEGACY_TASK_MODEL_MESSAGE } from './taskModelIdentity';

interface Props {
  title: string;
  disabled: boolean;
  isCurrent: () => boolean;
  loadRuntime: () => Promise<{ mode: 'server' | 'custom'; identity: string; modelLabel: string }>;
  confirm: (identity: string) => Promise<boolean>;
}

/** User explicitly reviews the current selection before an older task can be resumed. */
export function LegacyTaskModelConfirmation({ title, disabled, isCurrent, loadRuntime, confirm }: Props) {
  const [preview, setPreview] = useState<{ identity: string; modelLabel: string } | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const revision = useRef(0);
  useEffect(() => {
    revision.current++; setPreview(null); setBusy(false); setError('');
    return () => { revision.current++; };
  }, [isCurrent]);

  async function run(action: 'preview' | 'confirm') {
    if (busy || disabled || !isCurrent()) return;
    const version = ++revision.current;
    const currentSession = () => version === revision.current && isCurrent();
    setBusy(true); setError('');
    try {
      const current = await loadRuntime();
      if (!currentSession()) return;
      if (current.mode !== 'custom' || !isCurrentCustomModelIdentity(current.identity))
        throw Error('请先配置自定义模型，再确认旧任务。');
      if (action === 'preview') { setPreview({ identity: current.identity, modelLabel: current.modelLabel }); return; }
      if (!preview || preview.identity !== current.identity) {
        setPreview(null); throw Error('模型设置已变化，请重新查看并确认。');
      }
      if (!await confirm(current.identity)) throw Error('任务状态已变化，请刷新后重试。');
      if (currentSession()) setPreview(null);
    } catch (cause) { if (currentSession()) setError(cause instanceof Error ? cause.message : '无法确认模型，请重试。'); }
    finally { if (currentSession()) setBusy(false); }
  }

  return <div className="ai-task-model-confirmation">
    <XQToastNotice message={error} tone="danger" onConsumed={() => setError('')} />
    <p className="ai-side-hint">{LEGACY_TASK_MODEL_MESSAGE}</p>
    <div className="ai-side-actions"><Button unstyled type="button" disabled={busy || disabled} aria-label={`查看当前模型 ${title}`}
      onClick={() => void run('preview')}>查看当前模型</Button></div>
    {preview && <div>
      <p className="ai-side-hint">当前模型：{preview.modelLabel}。将使用当前模型设置；确认绑定不会立即运行，手动继续可能产生费用。</p>
      <div className="ai-side-actions"><Button unstyled type="button" disabled={busy || disabled} aria-label={`确认绑定 ${title}`}
        onClick={() => void run('confirm')}>确认绑定</Button></div>
    </div>}
  </div>;
}
