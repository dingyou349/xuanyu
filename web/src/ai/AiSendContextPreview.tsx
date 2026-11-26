import { Button as ShadcnButton } from "@/components/ui/button";
import { useMemo, useRef, useState } from "react";
import type { AiSendContextResult } from "./aiSendContext";

export interface AiSendContextPreviewProps {
  context: AiSendContextResult | null;
  error: string | null;
  samplingSummary?: string;
  pending?: boolean;
  compact?: boolean;
  sourceAvailable?: boolean;
  toolStatus?: string;
}

/**
 * 发送前上下文预览。
 * 数据来自 buildAiSendContext，与真实发送使用同一份结果，因此预算 / 截断 /
 * 模版 / 历史条数都是本轮真实账，不是估算。
 */
export function AiSendContextPreview({ context, error, samplingSummary, pending = false, compact = false, sourceAvailable = true, toolStatus }: AiSendContextPreviewProps) {
  const [open, setOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const detailToggleRef = useRef<HTMLButtonElement>(null);
  const sourceToggleRef = useRef<HTMLButtonElement>(null);
  const sourceText = context?.sourceContextEnabled && sourceAvailable ? context.sourceText : "";
  const excerpt = useMemo(() => sourceText.replace(/\s+/g, " ").trim(), [sourceText]);

  if (!context && !error) return null;

  const material = context?.material;
  const materialStatus = material
    ? material.disabledBySetting
      ? "资料注入已在进阶关闭"
      : `本机资料 ${material.injectedCount}/${material.enabledCount} 份 · ${material.injectedChars}/${material.budgetChars} 字${
          material.truncated ? " · 已截断" : ""
        }`
    : "本机资料未构建";
  const sourceStatus = !context ? "命盘与技法未构建"
    : toolStatus ? toolStatus
    : !context.sourceContextEnabled ? "命盘与技法注入已关闭"
    : pending ? "命盘 / 技法计算中"
    : !sourceAvailable ? "未挂载案例"
    : context.techniqueChars ? `命盘 / 技法 ${context.techniqueChars} 字${context.sourceBudget && context.sourceBudget.rawChars > context.sourceBudget.text.length ? ' · 已裁剪' : ''}`
    : "未提供命盘与技法内容";
  const sourceToggle = excerpt ? (
    <ShadcnButton unstyled type="button" className="ai-send-source-toggle" ref={sourceToggleRef} aria-expanded={sourceOpen}
      onClick={() => { setSourceOpen(value => !value); setOpen(false); }}>
      {sourceOpen ? "收起命盘与技法全文" : "查看命盘与技法全文"}
    </ShadcnButton>
  ) : null;

  return (
    <div className={`ai-send-context-preview${compact ? " is-compact" : ""}`} data-testid="ai-send-context-preview">
      <div className="ai-send-context-summary">
        {!toolStatus && <span className={compact ? "ai-send-context-label" : "ai-workspace-badge local"}>发送前预览</span>}
        <span className="ai-send-source-status" role="status">{sourceStatus}</span>
        {compact && material?.truncated && <span className="ai-send-material-warning">{materialStatus}</span>}
        {!compact && <>
          <span>{materialStatus}</span>
          <span>模版：{[context?.template?.name, ...(context?.referenceTemplates || []).map(item => item.name)].filter(Boolean).join('、') || "未启用"}</span>
          <span>历史 {context?.history.count ?? 0} 条</span>
        </>}
        {compact && sourceToggle}
        <ShadcnButton unstyled
          type="button"
          className="ai-workspace-btn ai-send-context-toggle"
          ref={detailToggleRef}
          aria-expanded={open}
          onClick={() => { setOpen((value) => !value); setSourceOpen(false); }}
        >
          {open ? "收起详情" : toolStatus ? "发送详情" : "详情"}
        </ShadcnButton>
      </div>

      {!compact && excerpt && <div className="ai-send-source-preview">
        <p className="ai-send-source-excerpt">{excerpt.slice(0, 220)}{excerpt.length > 220 ? "…" : ""}</p>
        {sourceToggle}
      </div>}

      {sourceOpen && sourceText && <div className="ai-send-source-full" role="region" aria-label="本轮命盘与技法上下文"
        tabIndex={0} onKeyDown={event => { if (event.key === 'Escape') { setSourceOpen(false); sourceToggleRef.current?.focus(); } }}>
        {pending && <p role="status">所选技法仍在计算，内容会继续更新。</p>}
        <pre data-testid="ai-send-source-full">{sourceText}</pre>
      </div>}

      {error && (
        <p className="ai-workspace-error" role="alert">
          模版错误：{error}（已阻止发送）
        </p>
      )}

      {open && context && (
        <div className={`ai-send-context-detail${compact ? " ai-send-source-full" : ""}`} role="region" aria-label="发送预览详情" tabIndex={0}
          onKeyDown={event => { if (event.key === 'Escape') { setOpen(false); detailToggleRef.current?.focus(); } }}>
          <div>
            <strong>本机资料</strong>：
            {material?.disabledBySetting
              ? "进阶设置已关闭资料注入，本轮不发送任何本机资料。"
              : `启用 ${material?.enabledCount ?? 0} 份，实际注入 ${
                  material?.injectedCount ?? 0
                } 份；原始 ${material?.rawChars ?? 0} 字，实发 ${
                  material?.injectedChars ?? 0
                }/${material?.budgetChars ?? 0} 字${
                  material?.truncated ? "（已按预算截断）" : "（未超预算）"
                }${
                  material?.skippedByLimit
                    ? `；另有 ${material.skippedByLimit} 份因每轮份数上限未注入`
                    : ""
                }${material?.emptyCount ? `；${material.emptyCount} 份空资料已跳过` : ""}`}
          </div>
          {material?.items.length ? (
            <ul className="ai-send-context-material-list">
              {material.items.map((item) => (
                <li key={item.id}>
                  {item.name}：{item.injectedChars}/{item.rawChars} 字
                  {item.truncated ? "（截断 / 未注入）" : ""}
                </li>
              ))}
            </ul>
          ) : null}
          <div>
            <strong>模版</strong>：
            {context.template
              ? `${context.template.name} · 使用变量 ${
                  context.template.variablesUsed.map((key) => `{{${key}}}`).join("、") || "无"
                } · 渲染 ${context.template.renderedChars} 字`
              : "未启用"}
          </div>
          {(context.referenceTemplates || []).map(item => <div key={item.id}><strong>组合模版</strong>：{item.name} · 渲染 {item.renderedChars} 字</div>)}
          <div>
            <strong>命盘 / 技法上下文</strong>：{context.techniqueChars} 字
            {context.sourceBudget && context.sourceBudget.rawChars > context.sourceBudget.text.length && <span>（原始 {context.sourceBudget.rawChars} 字，预算 {context.sourceBudget.budgetChars} 字；
              {context.sourceBudget.clipped.length ? `已裁剪：${context.sourceBudget.clipped.join('、')}；` : ''}
              {context.sourceBudget.omitted.length ? `未纳入：${context.sourceBudget.omitted.join('、')}` : '部分内容已裁剪'}）</span>}
          </div>
          <div>
            <strong>对话历史</strong>：{context.history.count} 条 · {context.history.chars} 字
            {context.history.mode === "fixed" ? `（上限 ${context.history.limit} 条含本轮）`
              : context.history.mode === "window" ? `（估算 ${context.history.estimatedTokens}/${context.history.budget} token，含本轮；省略 ${context.history.droppedCount} 条）`
              : "（不裁剪）"}
          </div>
          <div>
            <strong>系统提示词</strong>：{context.systemChars} 字；本轮请求合计{" "}
            {context.totalChars} 字
          </div>
          {samplingSummary && <div><strong>模型采样</strong>：{samplingSummary}</div>}
          <details><summary>查看本轮实际系统提示词（含已开启实况）</summary><pre className="ai-external-code" data-testid="ai-send-system-preview">{context.systemPrompt}</pre></details>
          <p className="ai-workspace-item-meta">
            仅本机资料与设置参与上述账目；点击发送后按此状态进入请求。
          </p>
        </div>
      )}
    </div>
  );
}
