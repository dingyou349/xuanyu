import { useState } from 'react';
import { FieldRow } from '../components/shared/FieldLayout';
import { Input } from '../components/ui/input';
import { XQSegmentedControl } from '../components/xq-ui';
import { readTechniqueProvider, useTechniqueProviderFingerprint, writeTechniqueProvider } from './settings';

/** Existing global preferences own the interaction; this adds no new workflow. */
export function TechniqueProviderSettings() {
  useTechniqueProviderFingerprint();
  const settings = readTechniqueProvider();
  const [origin, setOrigin] = useState(settings.serviceOrigin);
  const [error, setError] = useState('');
  function commit(provider: 'native' | 'horosa-skill') {
    try { writeTechniqueProvider({ provider, serviceOrigin: origin }); setError(''); }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); }
  }
  return <section style={{ display: 'grid', gap: 'var(--xy-space-2)' }} aria-label="技法计算来源">
    <h3 className="xy-field-label" style={{ margin: 0 }}>技法计算来源</h3>
    <XQSegmentedControl label="试点计算来源" value={settings.provider}
      options={[{ value: 'native' as const, label: '本机计算' }, { value: 'horosa-skill' as const, label: 'Horosa Skill 试点' }]}
      onChange={commit} />
    <p style={{ margin: 0, fontSize: 'var(--xy-text-xs)', color: 'var(--xy-text-muted)', lineHeight: 1.6 }}>
      试点覆盖本命星盘、八字、太阳返照和日子馆。使用 Skill 服务时会发送本次排盘资料，需要服务可用；已排好的命盘保留原计算版本，下次排盘生效。
    </p>
    {settings.provider === 'horosa-skill' && <FieldRow label="技法服务地址" htmlFor="technique-service-origin" hint="留空使用应用网关；其他设备请填写已部署的 HTTPS 服务地址。">
      <Input id="technique-service-origin" value={origin} placeholder="使用应用网关" onChange={event => setOrigin(event.target.value)}
        onBlur={() => commit(settings.provider)} onKeyDown={event => { if (event.key === 'Enter') commit(settings.provider); }} />
    </FieldRow>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
