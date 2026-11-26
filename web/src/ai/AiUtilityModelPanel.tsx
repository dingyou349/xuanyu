import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import type {AiMode,CustomApiConfig} from '../aiModelService';

export function AiUtilityModelPanel({config,onChange,mode,enabled,draft,onAdopt,onDiscard}:{
  config:CustomApiConfig;onChange:(config:CustomApiConfig)=>void;mode:AiMode;enabled:boolean;draft:string;onAdopt:()=>void;onDiscard:()=>void;
}){
  const slot=config.utility||{};
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label="按任务用模型：辅助">
    <SharedSectionHeader title={<>按任务用模型 · 辅助</>} titleAs="h3" />
    <p>压缩对话、生成个人口径和审阅回答等短调用只在你主动执行时发起。</p>
    {!enabled&&<p role="status">请先登录并配置服务端模型，或填写自定义 API；本机规则引擎不生成摘要。</p>}
    {mode==='server'&&<p>短调用使用服务端配置的当前模型，密钥由服务端保管。</p>}
    {mode==='custom'&&<><p>辅助槽留空时跟随当前模型；上方任务路由为辅助或审阅单独指定参数时优先生效。</p><div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>辅助模型</>}><ShadcnInput  aria-label="辅助模型" value={slot.model||''} placeholder={`跟随 ${config.model||'当前模型'}`} onChange={event=>onChange({...config,utility:{...slot,model:event.target.value}})}/></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>辅助温度</>}><ShadcnInput  type="number" aria-label="辅助温度" min={0} max={2} step={0.1} value={slot.temperature??''} onChange={event=>onChange({...config,utility:{...slot,temperature:event.target.value===''?undefined:Number(event.target.value)}})}/></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>辅助输出上限</>}><ShadcnInput  type="number" aria-label="辅助输出上限" min={1} max={200000} value={slot.maxTokens??''} onChange={event=>onChange({...config,utility:{...slot,maxTokens:event.target.value===''?undefined:Number(event.target.value)}})}/></FieldRow>
    </div><p>使用当前服务商与凭据，实际模型可单独设置。主回答继续使用当前主模型。</p></>}
    {draft&&<div><h4>个人口径草稿 · 尚未采用</h4><pre className="ai-external-code">{draft}</pre><ShadcnButton unstyled type="button" onClick={onAdopt}>采用个人口径</ShadcnButton><ShadcnButton unstyled type="button" onClick={onDiscard}>丢弃草稿</ShadcnButton></div>}
  </SharedCard>;
}
