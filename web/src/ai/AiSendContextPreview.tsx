import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import type { AiSendContextResult } from "./aiSendContext";
import { deriveContextInspection, formatContextStatusBadge } from "./AiContextInspectorDrawer";
import type { ContextLayerSummary } from "./provenanceContracts";

export interface AiSendContextPreviewProps {
  context: AiSendContextResult | null;
  error: string | null;
  samplingSummary?: string;
  pending?: boolean;
  compact?: boolean;
  sourceAvailable?: boolean;
  toolStatus?: string;
  onOpenMountSettings?: () => void;
  contextLayers?: readonly ContextLayerSummary[];
  onOpenInspector?: () => void;
}

function formatCompactChars(n: number): string {
  if (n >= 10000) return `${(n / 1000).toFixed(1)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

/**
 * 发送前上下文预览。
 * 数据来自 buildAiSendContext，与真实发送使用同一份结果，因此预算 / 截断 /
 * 模版 / 历史条数都是本轮真实账，不是估算。
 */
export function AiSendContextPreview({ context, error, samplingSummary, pending = false, compact = false, sourceAvailable = true, toolStatus, onOpenMountSettings, contextLayers, onOpenInspector }: AiSendContextPreviewProps) {
  const [open, setOpen] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const detailToggleRef = useRef<HTMLButtonElement>(null);
  const sourceToggleRef = useRef<HTMLButtonElement>(null);
  const sourceText = context?.sourceContextEnabled && sourceAvailable ? context.sourceText : "";
  const excerpt = useMemo(() => sourceText.replace(/\s+/g, " ").trim(), [sourceText]);
  const inspection = useMemo(
    () => deriveContextInspection(context, { externalLayers: contextLayers }),
    [context, contextLayers],
  );

  useEffect(() => {
    if ((!sourceOpen && !open) || typeof window === "undefined") return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (sourceOpen) {
        setSourceOpen(false);
        sourceToggleRef.current?.focus();
      } else if (open) {
        setOpen(false);
        detailToggleRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, sourceOpen]);

  if (!context && !error) return null;

  const material = context?.material;
  const materialStatus = material
    ? material.disabledBySetting
      ? "已在设置中关闭附带本机资料"
      : `本机资料 ${material.injectedCount}/${material.enabledCount} 份 · ${material.injectedChars}/${material.budgetChars} 字${
          material.truncated ? " · 已截断" : ""
        }`
    : "本机资料尚未就绪";
  const sourceStatus = !context ? "命盘与技法尚未就绪"
    : toolStatus ? toolStatus
    : !context.sourceContextEnabled ? "已关闭自动附带命盘与技法"
    : pending ? "命盘 / 技法计算中"
    : !sourceAvailable ? "未关联案例"
    : context.techniqueChars ? `命盘 / 技法 ${context.techniqueChars} 字${context.sourceBudget && context.sourceBudget.rawChars > context.sourceBudget.text.length ? ' · 已精简' : ''}`
    : "未提供命盘与技法内容";
  const statusTone = error
    ? "error"
    : pending
      ? "pending"
      : context && (toolStatus || (context.sourceContextEnabled && sourceAvailable && context.techniqueChars > 0))
        ? "ready"
        : "idle";
  const sourceToggleLabel = sourceOpen ? "收起命盘与技法全文" : "查看命盘与技法全文";
  const sourceToggle = excerpt ? (
    <ShadcnButton unstyled type="button" className="ai-send-source-toggle" ref={sourceToggleRef}
      aria-expanded={sourceOpen} aria-label={sourceToggleLabel} title={sourceToggleLabel}
      onClick={() => { setSourceOpen(value => !value); setOpen(false); }}>
      {compact ? (sourceOpen ? "收起全文" : "查看全文") : sourceToggleLabel}
    </ShadcnButton>
  ) : null;
  const detailToggle = (
    <ShadcnButton unstyled
      type="button"
      className="ai-workspace-btn ai-send-context-toggle"
      ref={detailToggleRef}
      aria-expanded={open}
      onClick={() => { setOpen((value) => !value); setSourceOpen(false); }}
    >
      {open ? "收起详情" : toolStatus ? "发送详情" : "详情"}
    </ShadcnButton>
  );

  const sourceBudget = context?.sourceBudget;
  const budgetClippedCount = sourceBudget?.clipped.length ?? 0;
  const budgetOmittedCount = sourceBudget?.omitted.length ?? 0;
  const budgetTone = budgetOmittedCount > 0 ? "danger" : budgetClippedCount > 0 ? "warn" : "normal";
  const budgetChip = compact && !toolStatus && context?.sourceContextEnabled && sourceAvailable && sourceBudget && sourceBudget.budgetChars > 0 ? (
    <ShadcnButton
      type="button"
      variant="ghost"
      size="xs"
      className={`ai-send-telemetry-chip max-md:hidden is-${budgetTone}`}
      title={`当前关联 ${sourceBudget.text.length} 字 / 字数上限 ${sourceBudget.budgetChars} 字${sourceBudget.rawChars > sourceBudget.text.length ? `（原始 ${sourceBudget.rawChars} 字，已按段边界精简）` : ''}${budgetOmittedCount ? `；${budgetOmittedCount} 层超限未附带` : ''}；点击调整关联与分段`}
      onClick={() => {
        if (onOpenMountSettings) onOpenMountSettings();
        else { setOpen(value => !value); setSourceOpen(false); }
      }}
    >
      <span>预算 {formatCompactChars(sourceBudget.text.length)}/{formatCompactChars(sourceBudget.budgetChars)}</span>
      {budgetOmittedCount > 0 && <span className="ai-send-telemetry-alert">未纳入{budgetOmittedCount}</span>}
      {budgetOmittedCount === 0 && budgetClippedCount > 0 && <span className="ai-send-telemetry-alert">裁剪{budgetClippedCount}</span>}
    </ShadcnButton>
  ) : null;

  const isIdle = compact
    && !error
    && !pending
    && !toolStatus
    && !sourceAvailable
    && (!material || material.injectedCount === 0);

  return (
    <div
      className={`ai-send-context-preview${compact ? " is-compact" : ""}`}
      data-idle={isIdle ? "true" : undefined}
      data-testid="ai-send-context-preview"
    >
      <div className="ai-send-context-summary">
        {!toolStatus && <span className={compact ? "ai-send-context-label" : "ai-workspace-badge local"}>发送前预览</span>}
        {compact && <span className="ai-send-status-dot" data-status={statusTone} aria-hidden="true" />}
        <span className="ai-send-source-status" role="status">{sourceStatus}</span>
        {budgetChip}
        {compact && context && context.history.count > 0 && !toolStatus && (
          <span className="ai-send-telemetry-meta">历史 {context.history.count} 条</span>
        )}
        {compact && material?.truncated && <span className="ai-send-material-warning">{materialStatus}</span>}
        {!compact && <>
          <span>{materialStatus}</span>
          <span>模版：{[context?.template?.name, ...(context?.referenceTemplates || []).map(item => item.name)].filter(Boolean).join('、') || "未启用"}</span>
          <span>历史 {context?.history.count ?? 0} 条</span>
        </>}
        {compact ? (
          <span className="ai-send-compact-actions">
            {sourceToggle}
            {onOpenInspector && (
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="ai-send-context-toggle"
                onClick={onOpenInspector}
              >
                查看发送内容
              </ShadcnButton>
            )}
            {detailToggle}
          </span>
        ) : (
          <>
            {onOpenInspector && (
              <ShadcnButton
                type="button"
                variant="ghost"
                size="xs"
                className="ai-send-context-toggle"
                onClick={onOpenInspector}
              >
                查看发送内容
              </ShadcnButton>
            )}
            {detailToggle}
          </>
        )}
      </div>

      {!compact && excerpt && <div className="ai-send-source-preview">
        <p className="ai-send-source-excerpt">{excerpt.slice(0, 220)}{excerpt.length > 220 ? "…" : ""}</p>
        {sourceToggle}
      </div>}

      {(() => {
        const compactBackdrop = compact && (sourceOpen || open) ? (
          <div
            className="ai-send-sheet-backdrop"
            aria-hidden="true"
            onClick={() => {
              if (sourceOpen) {
                setSourceOpen(false);
                sourceToggleRef.current?.focus();
              } else if (open) {
                setOpen(false);
                detailToggleRef.current?.focus();
              }
            }}
          />
        ) : null;

        const sourcePanel = sourceOpen && sourceText ? (
          <div
            className={compact ? "ai-send-sheet-dialog" : "ai-send-source-full"}
            role={compact ? "dialog" : "region"}
            aria-modal={compact ? "true" : undefined}
            aria-label="本轮命盘与技法参考资料"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setSourceOpen(false);
                sourceToggleRef.current?.focus();
              }
            }}
          >
            {compact && (
              <div className="ai-send-sheet-head">
                <strong>本轮命盘与技法参考资料</strong>
                <ShadcnButton type="button" variant="ghost" size="xs" motionPreset="none" aria-label="关闭命盘全文" onClick={() => { setSourceOpen(false); sourceToggleRef.current?.focus(); }}>
                  <span>关闭</span>
                  <X className="size-3.5" aria-hidden="true" />
                </ShadcnButton>
              </div>
            )}
            {pending && <p role="status">所选技法仍在计算，内容会继续更新。</p>}
            <pre data-testid="ai-send-source-full">{sourceText}</pre>
          </div>
        ) : null;

        const detailPanel = open && context ? (
          <div
            className={compact ? "ai-send-sheet-dialog" : "ai-send-context-detail"}
            role={compact ? "dialog" : "region"}
            aria-modal={compact ? "true" : undefined}
            aria-label="发送预览详情"
            tabIndex={0}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                setOpen(false);
                detailToggleRef.current?.focus();
              }
            }}
          >
            {compact && (
              <div className="ai-send-sheet-head">
                <strong>发送预览详情</strong>
                <ShadcnButton type="button" variant="ghost" size="xs" motionPreset="none" aria-label="关闭发送预览详情" onClick={() => { setOpen(false); detailToggleRef.current?.focus(); }}>
                  <span>关闭</span>
                  <X className="size-3.5" aria-hidden="true" />
                </ShadcnButton>
              </div>
            )}
            <div>
              <strong>本机资料</strong>：
              {material?.disabledBySetting
                ? "进阶设置已关闭附带本机资料，本轮不发送任何本机资料。"
                : `启用 ${material?.enabledCount ?? 0} 份，实际附带 ${
                    material?.injectedCount ?? 0
                  } 份；原始 ${material?.rawChars ?? 0} 字，实发 ${
                    material?.injectedChars ?? 0
                  }/${material?.budgetChars ?? 0} 字${
                    material?.truncated ? "（已按字数上限精简）" : "（未超上限）"
                  }${
                    material?.skippedByLimit
                      ? `；另有 ${material.skippedByLimit} 份因每轮份数上限未附带`
                      : ""
                  }${material?.emptyCount ? `；${material.emptyCount} 份空资料已跳过` : ""}`}
            </div>
            {material?.items.length ? (
              <ul className="ai-send-context-material-list">
                {material.items.map((item) => (
                  <li key={item.id}>
                    {item.name}：{item.injectedChars}/{item.rawChars} 字
                    {item.truncated ? "（精简 / 未附带）" : ""}
                  </li>
                ))}
              </ul>
            ) : null}
            <div>
              <strong>模版</strong>：
              {context.template
                ? `${context.template.name} · 已套用模板（生成 ${context.template.renderedChars} 字）`
                : "未启用"}
            </div>
            {(context.referenceTemplates || []).map((item) => (
              <div key={item.id}><strong>组合模版</strong>：{item.name} · 生成 {item.renderedChars} 字</div>
            ))}
            <div>
              <strong>命盘与技法资料</strong>：{context.techniqueChars} 字
              {context.sourceBudget && context.sourceBudget.rawChars > context.sourceBudget.text.length && (
                <span>（原始 {context.sourceBudget.rawChars} 字，上限 {context.sourceBudget.budgetChars} 字；
                  {context.sourceBudget.clipped.length ? `已精简：${context.sourceBudget.clipped.join("、")}；` : ""}
                  {context.sourceBudget.omitted.length ? `未附带：${context.sourceBudget.omitted.join("、")}` : "部分内容已精简"}）</span>
              )}
            </div>
            <div>
              <strong>对话历史</strong>：{context.history.count} 条 · {context.history.chars} 字
              {context.history.mode === "fixed"
                ? `（上限 ${context.history.limit} 条含本轮）`
                : context.history.mode === "window"
                  ? `（预计篇幅 ${context.history.estimatedTokens}/${context.history.budget}，含本轮；省略 ${context.history.droppedCount} 条）`
                  : "（不精简）"}
            </div>
            <div>
              <strong>AI 设定指令</strong>：{context.systemChars} 字（含基础设定、命盘资料与分段标头）；加上本轮提问合计{" "}
              {context.totalChars} 字
            </div>
            {inspection.rows.length > 0 && (
              <div className="mt-1 flex flex-col gap-1 border-t border-xy-hairline pt-1.5">
                <strong>本轮发送清单</strong>
                {inspection.rows
                  .filter((row) => row.sentChars > 0 || row.rawChars > 0 || row.status === "disabled")
                  .map((row) => {
                    const statusBadge = formatContextStatusBadge(row.status);
                    return (
                      <div key={row.id} className="flex items-center justify-between gap-2 text-xs">
                        <span>
                          {row.title} · {statusBadge.label}
                        </span>
                        <span className="xy-telemetry-num">
                          {row.sentChars}
                          {row.rawChars > row.sentChars ? `/${row.rawChars}` : ""} 字
                        </span>
                      </div>
                    );
                  })}
              </div>
            )}
            {samplingSummary && <div><strong>模型设置</strong>：{samplingSummary}</div>}
            <details><summary>查看本轮完整设定与资料（含已开启实况）</summary><pre className="ai-external-code" data-testid="ai-send-system-preview">{context.systemPrompt}</pre></details>
            <p className="ai-workspace-item-meta">
              仅本机资料与设置参与上述清单；点击发送后按此状态进入请求。
            </p>
          </div>
        ) : null;

        const overlayContent = (
          <>
            {compactBackdrop}
            {sourcePanel}
            {detailPanel}
          </>
        );

        return (
          <>
            {error && (
              <p className="ai-workspace-error" role="alert">
                模版错误：{error}（已阻止发送）
              </p>
            )}
            {compact && typeof document !== "undefined" && (sourcePanel || detailPanel)
              ? createPortal(overlayContent, document.body)
              : overlayContent}
          </>
        );
      })()}
    </div>
  );
}
