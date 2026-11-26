import type { OrchestrationData } from './orchestration';

const statusLabel:Record<OrchestrationData['status'],string>={planning:'正在规划',running:'逐项分析中',synthesizing:'正在综合',done:'已完成',error:'未完成',stopped:'编排已停止'};
const subLabel={queued:'排队中',running:'生成中',done:'完成',error:'失败',stopped:'已停止'} as const;
const confidence={high:'一致 · 高置信',medium:'有分歧 · 可取舍',low:'依据有限'} as const;
export function AiOrchestrationPanel({data}:{data:OrchestrationData}){
  return <section className="ai-orchestration" aria-label="多技法分工">
    <div className="ai-comparison-header"><strong>多技法分工</strong><span role="status">{statusLabel[data.status]}</span></div>
    {data.plan?.note && <p>拆法：{data.plan.note}{data.plan.fallback?'（规划回落）':''}</p>}
    {data.subtasks.length>0 && <div className="ai-comparison-grid">{data.subtasks.map(item=><div className="ai-comparison-candidate" key={item.technique}>
      <div className="ai-comparison-candidate-head"><strong>{item.label}</strong><span>{subLabel[item.status]}</span></div>
      <p>{item.question}</p>
      {item.error && <p role="alert">{item.error}</p>}
      {item.text && <pre>{item.text}{item.truncated?'\n（内容已截断）':''}</pre>}
    </div>)}</div>}
    {data.synthesis && <p>{confidence[data.synthesis.confidence]}{data.synthesis.fallback?' · 综合回落，保留各项结果':''}</p>}
    <p className="ai-workspace-field-hint">本轮只使用已提供的技法数据；未执行工具操作。</p>
  </section>;
}
