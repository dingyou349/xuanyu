import { Button } from "@/components/ui/button";
import type { ComparisonData } from './aiComparison';
import { COMPARISON_ANGLES } from './aiComparison';


export function AiComparisonCards({comparison,busy,onAdopt,onJudge,onMerge}:{
  comparison:ComparisonData;busy:boolean;onAdopt:(id:string)=>void;onJudge:()=>void;onMerge:()=>void;
}) {
  const completed=comparison.candidates.filter(item=>item.status==='done' && item.text.trim() && item.id!=='merged');
  return <section className="ai-comparison" role="region" aria-label="多模型对比">
    <div className="ai-comparison-header"><strong>对比结果</strong><span>只有采用的回答会进入后续对话。</span></div>
    <div className="ai-comparison-grid">{comparison.candidates.map(candidate=>{
      const angle=COMPARISON_ANGLES.find(item=>item.key===candidate.angle)?.label || candidate.label;
      const reason=comparison.judge?.reasons.find(item=>item.id===candidate.id);
      return <article className="ai-comparison-candidate" key={candidate.id}>
        <div className="ai-comparison-candidate-head"><strong>{candidate.label}</strong>
          <small>{candidate.status==='streaming'?'生成中':candidate.status==='done'?'已完成':candidate.status==='stopped'?'已停止':'失败'}</small></div>
        {candidate.text&&<pre>{candidate.text}</pre>}
        {candidate.truncated&&<p>内容过长，已保留前 24000 字。</p>}
        {candidate.error&&<p role="status">{candidate.error}</p>}
        {reason&&<p>评分 {reason.score}/10：{reason.reason}</p>}
        <Button aria-label={`采用 ${angle}`} disabled={busy||!candidate.text.trim()||candidate.status==='error'} variant={comparison.adoptedId===candidate.id?"default":"outline"} onClick={()=>onAdopt(candidate.id)} type="button">{comparison.adoptedId===candidate.id?'已采用':'采用'}</Button>
      </article>;
    })}</div>
    <div className="ai-workspace-item-actions"><Button disabled={busy||completed.length<2} onClick={onJudge} variant="outline" type="button">判官打分</Button>
      <Button disabled={busy||completed.length<2} onClick={onMerge} variant="outline" type="button">合并为一稿</Button></div>
    <p className="ai-workspace-field-hint">评审和合并各会再调用一次当前模型；超过 6000 字的候选会标注截断。</p>
  </section>;
}
