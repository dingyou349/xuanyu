import { Button } from "@/components/ui/button";
import { useState } from 'react';

import { CheckboxField } from '../components/shared/CheckboxField';
import { TextInput } from '../components/shared/FormInputs';
import { FieldSelect } from '../components/shared/FieldSelect';
import { AiWorkspaceSection } from './AiWorkspaceCard';
import { AI_MEMORY_TEXT_LIMIT, type AiMemory, type AiMemoryRead, type AiMemorySubjectType } from './aiMemory';

type ChartIdentity = { id: string; name: string; type: 'chart' | 'case' } | null;
interface Props {
  memory: AiMemoryRead;
  chart: ChartIdentity;
  onSetInject: (value: boolean) => void;
  onSetCapture: (value: boolean) => void;
  onAdd: (text: string) => boolean;
  onConfirm: (id: string, text: string, type: AiMemorySubjectType) => boolean;
  onToggle: (id: string, enabled: boolean) => void;
  onRemove: (id: string) => void;
  canExtract: boolean; extracting: boolean; onExtract: () => void; onCancelExtract: () => void;
}

function CandidateRow({ item, chart, onConfirm, onRemove }: {
  item: AiMemory; chart: ChartIdentity;
  onConfirm: Props['onConfirm']; onRemove: Props['onRemove'];
}) {
  const [text, setText] = useState(item.text);
  const [type, setType] = useState<AiMemorySubjectType>(item.subject.type);
  const bound = (item.subject.type === 'chart' || item.subject.type === 'case') && item.subject.cid ? item.subject : null;
  const chartType = chart?.type || 'chart';
  const options: Array<{value: AiMemorySubjectType; label: string; disabled?: boolean}> = [
    { value: 'user', label: '你本人' }, { value: 'global', label: '全局' },
  ];
  if (bound) options.push({ value: bound.type, label: `${bound.type === 'case' ? '事盘' : '命主'} · ${bound.title || '已绑定档案'}` });
  if (!bound || bound.type !== chartType) options.push({ value: chartType, label: chartType === 'case' ? '当前事盘' : '当前命主', disabled: !chart?.id });
  return <div className="ai-memory-candidate">
    <FieldSelect ariaLabel="候选记忆主体" value={type} options={options} onChange={setType} />
    <TextInput aria-label="编辑候选记忆" value={text} maxLength={AI_MEMORY_TEXT_LIMIT} onChange={event => setText(event.target.value)} />
    <div className="ai-memory-actions">
      <Button variant="default" disabled={!text.trim()} onClick={() => onConfirm(item.id, text, type)} type="button">确认记忆</Button>
      <Button onClick={() => onRemove(item.id)} aria-label={`丢弃候选：${item.text}`} variant="outline" type="button">丢弃</Button>
    </div>
  </div>;
}

export function AiMemoryPanel({ memory, chart, onSetInject, onSetCapture, onAdd, onConfirm, onToggle, onRemove, canExtract, extracting, onExtract, onCancelExtract }: Props) {
  const [manual, setManual] = useState('');
  const candidates = memory.state.items.filter(item => item.status === 'candidate');
  const confirmed = memory.state.items.filter(item => item.status === 'confirmed');
  return <AiWorkspaceSection className="ai-memory-panel" ariaLabel="记忆管理" title="记忆"
    hint="仅保存在当前浏览器，同一浏览器的账号共用；启用后，已确认且开启的记忆会随对话发送给所选模型服务。与排盘数据冲突时以排盘为准。">
    {!memory.valid && <p className="ai-workspace-error" role="alert">本机记忆数据无法读取，已暂停自动附带；请检查浏览器存储，原数据未被覆盖。</p>}
    <CheckboxField label="提问时自动附带记忆" checked={memory.state.inject} disabled={!memory.valid} onChange={onSetInject} />
    <CheckboxField label="自动沉淀候选" subtitle="从新消息中在本机提取候选记忆，经你确认后才会附带给 AI。" checked={memory.state.capture} disabled={!memory.valid} onChange={onSetCapture} />
    <div className="ai-memory-actions">
      <Button disabled={!memory.valid || !canExtract || extracting} onClick={onExtract} variant="outline" type="button">从本会话提炼</Button>
      {extracting && <Button onClick={onCancelExtract} variant="outline" type="button">停止提炼</Button>}
    </div>
    <p className="ai-workspace-item-meta">点击提炼会把本会话发送给辅助模型，结果需审核；请先使用可用的大模型并打开含消息的对话。</p>
    <p className="ai-workspace-item-meta">候选 {candidates.length} 条 · 已确认 {confirmed.length} 条</p>
    {candidates.length > 0 && <div className="ai-memory-list" aria-label="候选记忆">
      {candidates.map(item => <CandidateRow key={item.id} item={item} chart={chart} onConfirm={onConfirm} onRemove={onRemove} />)}
    </div>}
    {confirmed.length > 0 && <div className="ai-memory-list" aria-label="已确认记忆">
      {confirmed.map(item => <div className="ai-memory-item" key={item.id}>
        <span className="ai-memory-subject">{item.subject.type === 'user' ? '你本人' : item.subject.type === 'global' ? '全局' : item.subject.title || (item.subject.type === 'case' ? '事盘' : '命主')}</span>
        <CheckboxField aria-label={`启用记忆：${item.text}`} checked={item.enabled} onChange={enabled => onToggle(item.id, enabled)} />
        <span className="ai-memory-text">{item.text}</span>
        <Button aria-label={`删除记忆：${item.text}`} onClick={() => onRemove(item.id)} variant="outline" type="button">删除</Button>
      </div>)}
    </div>}
    <div className="ai-memory-add">
      <TextInput aria-label="新增记忆" value={manual} maxLength={AI_MEMORY_TEXT_LIMIT} disabled={!memory.valid} onChange={event => setManual(event.target.value)} placeholder="添加关于你本人的记忆" />
      <Button variant="default" disabled={!memory.valid || !manual.trim()} onClick={() => { if (onAdd(manual)) setManual(''); }} type="button">加入记忆</Button>
    </div>
  </AiWorkspaceSection>;
}
