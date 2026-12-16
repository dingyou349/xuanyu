import { useState } from 'react';
import { FieldRow } from '../components/shared/FieldLayout';
import { Input } from '../components/ui/input';
import { RadioSegmentedControl } from '../components/shared';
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
  return <section style={{ display: 'grid', gap: 'var(--xy-space-2)' }} aria-label="排盘计算来源">
    <h3 className="xy-field-label" style={{ margin: 0 }}>排盘计算来源</h3>
    <RadioSegmentedControl label="排盘计算来源" value={settings.provider}
      options={[{ value: 'native' as const, label: '本机计算（默认）' }, { value: 'horosa-skill' as const, label: '远程兼容服务（实验性）' }]}
      onChange={commit} />
    <p style={{ margin: 0, fontSize: 'var(--xy-text-xs)', color: 'var(--xy-text-muted)', lineHeight: 1.6 }}>
      仅限实验测试：支持本命星盘、八字、太阳返照和日子馆。开启后将把本次排盘资料发送至你指定的兼容服务；已排好的命盘保持不变，下次排盘时生效。
    </p>
    {settings.provider === 'horosa-skill' && <FieldRow label="远程服务地址" htmlFor="technique-service-origin" hint="留空则使用默认通道；如需连接其他设备上的服务，请填写 HTTPS 地址。">
      <Input id="technique-service-origin" value={origin} placeholder="留空使用默认通道" onChange={event => setOrigin(event.target.value)}
        onBlur={() => commit(settings.provider)} onKeyDown={event => { if (event.nativeEvent.isComposing || event.keyCode === 229) return; if (event.key === 'Enter') commit(settings.provider); }} />
    </FieldRow>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
