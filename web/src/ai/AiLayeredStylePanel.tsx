import { Button } from "@/components/ui/button";
import { useEffect, useRef, useState } from 'react';

import { XQSelect } from '../components/xq-ui/XQSelect';
import { XQSegmentedControl } from '../components/xq-ui/XQSegmentedControl';
import { XQTextArea } from '../components/xq-ui/XQInput';
import { AiWorkspaceSection } from './AiWorkspaceCard';
import { PERSONAL_LAYER_LIMIT, PERSONAL_SESSION_LIMIT, type PersonalStyleLayersRead } from './personalStyleLayers';

type Scope = 'subject' | 'technique' | 'session';
interface Props {
  layers: PersonalStyleLayersRead;
  enabled: boolean;
  chart: { key: string; title: string } | null;
  techniques: Array<{ key: string; name: string }>;
  selectedTechniques: string[];
  session: { id: string; title: string; text: string } | null;
  onSaveLayer: (scope: 'subject' | 'technique', id: string, text: string) => boolean;
  onSaveSession: (text: string) => boolean;
}
function LayerEditor({ scope, value, limit, onSave }: { scope: Scope; value: string; limit: number; onSave: (text: string) => boolean }) {
  const [draft, setDraft] = useState(value);
  const savedRef = useRef(value);
  useEffect(() => { setDraft(current => current === savedRef.current ? value : current); savedRef.current = value; }, [value]);
  const label = scope === 'subject' ? '命主口径' : scope === 'technique' ? '技法口径' : '会话口径';
  return <>
    <XQTextArea aria-label={label} value={draft} maxLength={limit} onChange={event => setDraft(event.target.value)} placeholder="填写这一层的补充口径；留空可清除。" />
    <div className="ai-workspace-field-row">
      <Button variant="default" disabled={draft.trim() === value} onClick={() => { if (onSave(draft)) setDraft(draft.trim().slice(0, limit)); }} type="button">保存{label}</Button>
      <span className="ai-workspace-field-hint">{draft.trim() === value ? '已保存的内容用于下一次发送。' : '修改尚未保存。'}</span>
    </div>
  </>;
}
export function AiLayeredStylePanel({ layers, enabled, chart, techniques, selectedTechniques, session, onSaveLayer, onSaveSession }: Props) {
  const [scope, setScope] = useState<Scope>('subject');
  const [techniqueKey, setTechniqueKey] = useState(selectedTechniques[0] || techniques[0]?.key || '');
  const activeTechnique = techniques.find(item => item.key === techniqueKey);
  const value = scope === 'subject' ? (chart ? layers.layers.bySubject[chart.key] || '' : '')
    : scope === 'technique' ? layers.layers.byTechnique[techniqueKey] || '' : session?.text || '';
  const available = scope === 'subject' ? Boolean(chart && layers.valid) : scope === 'technique' ? Boolean(activeTechnique && layers.valid) : Boolean(session);
  const identity = scope === 'subject' ? chart?.key : scope === 'technique' ? techniqueKey : session?.id;
  return <AiWorkspaceSection ariaLabel="分层个人口径" title="分层个人口径"
    hint="按全局、命主、已选技法、会话的顺序叠加；统一受“启用个人口径注入”控制。命主和技法口径保存在此浏览器；会话口径随对话保存，登录后随对话同步。">
    {!enabled && <p className="ai-workspace-field-hint">当前总开关关闭，各层保存后仍不会发送。</p>}
    {!layers.valid && <p className="ai-workspace-error" role="alert">本机分层口径无法读取，命主和技法口径已停止注入，原数据未被覆盖；全局和会话口径仍受总开关控制。</p>}
    <XQSegmentedControl ariaLabel="口径层级" value={scope} onChange={setScope} options={[
      { value: 'subject', label: '命主' }, { value: 'technique', label: '技法' }, { value: 'session', label: '会话' },
    ]} />
    {scope === 'technique' && <XQSelect ariaLabel="选择口径技法" value={techniqueKey} onChange={setTechniqueKey} searchable
      options={techniques.map(item => ({ value: item.key, label: item.name }))} />}
    {scope === 'subject' && chart && <p className="ai-workspace-item-meta">当前档案：{chart.title || '未命名'}</p>}
    {scope === 'technique' && activeTechnique && !selectedTechniques.includes(techniqueKey) && <p className="ai-workspace-field-hint">此技法尚未挂载，只有选中后才会注入该口径。</p>}
    {scope === 'session' && session && <p className="ai-workspace-item-meta">当前对话：{session.title || '未命名'}</p>}
    {!available && <p className="ai-workspace-field-hint">{!layers.valid && scope !== 'session' ? '请检查本机存储。' : scope === 'subject' ? '请先选择已保存的命盘或事盘。' : scope === 'session' ? '请先开始或打开一个对话。' : '暂无可选技法。'}</p>}
    {available && <LayerEditor key={`${scope}:${identity}`} scope={scope} value={value} limit={scope === 'session' ? PERSONAL_SESSION_LIMIT : PERSONAL_LAYER_LIMIT}
      onSave={text => scope === 'session' ? onSaveSession(text) : onSaveLayer(scope, identity!, text)} />}
  </AiWorkspaceSection>;
}
