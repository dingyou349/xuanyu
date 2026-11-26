import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Button } from "@/components/ui/button";
import { useState } from 'react';

import { XQCheckbox } from '../components/xq-ui/XQCheckbox';
import { XQSelect } from '../components/xq-ui/XQSelect';
import { XQTextArea } from '../components/xq-ui/XQInput';
import type { AiMode } from '../aiModelService';
import { COMPARISON_ANGLES, saveComparisonSettings, type ComparisonAngle, type ComparisonSettings } from './aiComparison';

export function AiComparisonSettings({settings,onChange,mode}:{settings:ComparisonSettings;onChange:(value:ComparisonSettings)=>void;mode:AiMode}) {
  const [draft,setDraft]=useState(settings);
  const [models,setModels]=useState(settings.models.join('\n'));
  const [message,setMessage]=useState('');
  const [failed,setFailed]=useState(false);
  function save() {
    try {
      const next=saveComparisonSettings({...draft,models:models.split(/\r?\n/).map(item=>item.trim()).filter(Boolean)});
      onChange(next); setMessage('对比设置已保存'); setFailed(false);
    } catch (error) { setMessage(error instanceof Error?error.message:'无法保存对比设置'); setFailed(true); }
  }
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label="多模型对比设置">
    <div className="ai-workspace-panel-head"><div><h3>多模型对比</h3>
      <p>输入 /多模型 问题后，先核对问题和请求次数，再确认发送。候选只回答，不执行工具操作；评审与合并由你另行发起。</p></div><span className="ai-workspace-badge local">仅本机</span></div>
    <XQSelect label="对比方式" value={draft.mode} options={[{value:'angles',label:'同一模型多视角'},{value:'models',label:'自定义接口的不同模型'}]}
      onChange={value=>setDraft({...draft,mode:value})} />
    {draft.mode==='angles' ? <div className="ai-comparison-angles">{COMPARISON_ANGLES.map(angle=><XQCheckbox key={angle.key} label={angle.label} checked={draft.angles.includes(angle.key)}
      onChange={checked=>setDraft({...draft,angles:checked?[...draft.angles,angle.key]:draft.angles.filter(key=>key!==angle.key) as ComparisonAngle[]})} />)}</div> :
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>模型名称，每行一个（2–4 个）</>}><XQTextArea aria-label="对比模型名称" value={models} onChange={event=>setModels(event.target.value)} placeholder={'model-a\nmodel-b'} /></FieldRow>}
    <p className="ai-workspace-field-hint">不同模型使用当前自定义接口的同一地址和凭据。服务端当前只提供一个模型，支持多视角对比。</p>
    {mode==='platform'&&<p>请先使用可用的大模型，离线规则引擎不执行多模型对比。</p>}
    <Button onClick={save} variant="outline" type="button">保存对比设置</Button>{message&&<p role={failed?'alert':'status'}>{message}</p>}
  </SharedCard>;
}
