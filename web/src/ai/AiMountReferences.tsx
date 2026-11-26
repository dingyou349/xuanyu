import { FieldRow } from "@/components/shared/FieldLayout";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useState } from 'react';
import type { AiLocalMaterial, AiWorkspaceBundle } from './aiWorkspaceStore';

export function AiMountReferences({ materials, bundles, selected, prompt, disabled, missing, onChange, onPromptChange, onPromptBlur, onOpenLibrary }: {
  materials: AiLocalMaterial[]; bundles: AiWorkspaceBundle[]; selected: Set<string>; prompt: string; disabled: boolean; missing: string[];
  onChange: (ids: string[]) => void; onPromptChange: (text: string) => void; onPromptBlur: () => void; onOpenLibrary: () => void;
}) {
  const [query, setQuery] = useState('');
  const needle = query.trim().toLocaleLowerCase();
  const visibleBundles = bundles.filter(item => item.name.toLocaleLowerCase().includes(needle));
  const visibleMaterials = materials.filter(item => item.name.toLocaleLowerCase().includes(needle));
  function toggle(id: string) {
    const next = new Set(selected);
    if (next.has(id)) next.delete(id); else next.add(id);
    onChange([...next]);
  }
  return <section className="ai-reference-mount-references" aria-label="参考组合与资料">
    <strong>参考组合 / 资料（多选）</strong>
    <ShadcnInput  className="ai-workspace-input" aria-label="搜索组合或资料" placeholder="搜索组合或资料" value={query} onChange={event => setQuery(event.target.value)} />
    <div className="ai-reference-mount-options">
      {visibleBundles.length > 0 && <fieldset><legend>组合</legend>{visibleBundles.map(item => <label key={item.id}>
        <Checkbox aria-label={`组合 ${item.name}`} checked={selected.has(`bundle:${item.id}`)} disabled={disabled} onCheckedChange={() => toggle(`bundle:${item.id}`)} />{item.name}
      </label>)}</fieldset>}
      {visibleMaterials.length > 0 && <fieldset><legend>资料</legend>{visibleMaterials.map(item => <label key={item.id}>
        <Checkbox aria-label={`资料 ${item.name}`} checked={selected.has(`material:${item.id}`)} disabled={disabled} onCheckedChange={() => toggle(`material:${item.id}`)} />{item.name}
      </label>)}</fieldset>}
      {!visibleBundles.length && !visibleMaterials.length && <p>{needle ? '没有匹配的组合或资料。' : '还没有组合或资料。'}</p>}
    </div>
    <ShadcnButton unstyled type="button" className="ai-workspace-btn" disabled={disabled || selected.size === 0} onClick={() => onChange([])}>清空参考</ShadcnButton>
    <p className="ai-workspace-field-hint">所选组合会附带其资料、模版和组合提示；资料注入仍受进阶设置的开关和预算限制。</p>
    <p className="ai-workspace-field-hint">系统提示和组合模版用于普通对话、模型对比与追问；计划、工具及多技法协作使用各自的数据审核流程。</p>
    {missing.map(item => <p key={item} role="status" className="ai-workspace-field-hint">{item}，未纳入发送。</p>)}
    <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={onOpenLibrary}>管理资料与组合</ShadcnButton>
    <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>本轮系统提示</>}><ShadcnTextarea  className="ai-workspace-textarea" aria-label="本轮系统提示" value={prompt} maxLength={6000} disabled={disabled}
        onChange={event => onPromptChange(event.target.value)} onBlur={onPromptBlur} placeholder="可留空；用于当前对话的系统提示" /></FieldRow>
  </section>;
}
