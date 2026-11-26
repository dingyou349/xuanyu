import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { type ReactNode, type RefObject } from "react";
import { ArrowUp, Square } from "lucide-react";
import type { AiJob, AiPreview, ChartSummary, Session } from "../types";
import { XQCheckbox } from "../components/xq-ui";
import { AiCommandTextarea } from './AiCommandTextarea';
import { AiCard } from './AiCard';
import { AiMiniButton } from './AiMiniButton';
import type {CommandContext} from './commandSupport';
import {findCommand,parseSlashInput} from './commandSupport';

export interface AiPromptComposerProps {
  sources: ChartSummary[];
  ids: string[];
  onToggleSource: (id: string) => void;
  busy: boolean;
  isJobActive: boolean;
  parent: AiJob | null;
  onPreparePreview: () => void;
  preview: AiPreview | null;
  consent: boolean;
  onSetConsent: (consent: boolean) => void;
  question: string;
  onSetQuestion: (q: string) => void;
  template: "general" | "focus";
  onSetTemplate: (t: "general" | "focus") => void;
  isStreaming: boolean;
  onSendStreamChat: (customPrompt?: string) => void;
  onStopStream?: () => void;
  canSubmit: boolean;
  onSubmit: () => void;
  serviceConfigured?: boolean;
  session?: Session | null;
  mode?: "floating-dock" | "inspector-full";
  /** 发送前上下文构建失败（例如模版语法错误）时阻止发送。 */
  sendDisabled?: boolean;
  sendDisabledReason?: string;
  commandContext?:CommandContext;
  modelControls?: ReactNode;
  toolControls?: ReactNode;
  enterSends?: boolean;
  steering?: { pending: boolean; onSubmit: (text: string) => void };
  inputRef?: RefObject<HTMLTextAreaElement | null>;
}

export const AiPromptComposer: React.FC<AiPromptComposerProps> = ({
  sources,
  ids,
  onToggleSource,
  busy,
  isJobActive,
  parent,
  onPreparePreview,
  preview,
  consent,
  onSetConsent,
  question,
  onSetQuestion,
  template,
  onSetTemplate,
  isStreaming,
  onSendStreamChat,
  onStopStream,
  canSubmit,
  onSubmit,
  serviceConfigured,
  session,
  mode = "floating-dock",
  sendDisabled = false,
  sendDisabledReason,
  commandContext={},
  modelControls,
  toolControls,
  enterSends = true,
  steering,
  inputRef,
}) => {
  const parsed = parseSlashInput(question);
  const readOnlyCommand = Boolean(parsed && findCommand(parsed.name)?.allowWhileSending);
  const isCommand = Boolean(parsed) || question === "/";
  const canSteer = isStreaming && steering && !isCommand;
  const blocked = canSteer ? steering.pending : !readOnlyCommand && (sendDisabled || isStreaming);
  const sendLabel = canSteer ? "提交补充" : "发送消息";
  const submitMessage = () => {
    if (!question.trim() || blocked) return;
    inputRef?.current?.focus({ preventScroll: true });
    if (canSteer) steering.onSubmit(question);
    else onSendStreamChat();
  };

  if (mode === "floating-dock") {
    return (
      <div className="ai-floating-input-dock">
        <div className="ai-input-capsule-box">
          <AiCommandTextarea inputRef={inputRef} value={question} onChange={onSetQuestion} onSend={submitMessage}
            disabled={blocked} context={commandContext} enterSends={enterSends} submitWithModifier={Boolean(canSteer)}
            label={steering ? "补充要求" : undefined} placeholder={steering ? "补充本轮研判要求…" : undefined} />
          <div className="ai-composer-actions">
            {isStreaming ? (
              steering && <span className="ai-composer-steering-status" role="status">
                {steering.pending ? "补充已提交，等待下一步" : "补充将用于下一步研判"}
              </span>
            ) : (
              <>
                {modelControls}
                {toolControls}
                <AiMiniButton
                  className="ai-composer-template"
                  onClick={() => onSetTemplate(template === "general" ? "focus" : "general")}
                  title="点击切换解读模板（综合解读 / 专项聚焦）"
                >
                  {template === "general" ? "综合" : "聚焦"}
                </AiMiniButton>
              </>
            )}
            <div className="ai-composer-submit">
              {isStreaming && (
                <ShadcnButton unstyled type="button" className="ai-stop-round-btn"
                  onClick={() => { onStopStream?.(); inputRef?.current?.focus({ preventScroll: true }); }}
                  title="停止生成" aria-label="停止生成">
                  <Square size={14} fill="currentColor" aria-hidden="true" />
                </ShadcnButton>
              )}
              {(!isStreaming || steering || readOnlyCommand) && (
                <ShadcnButton unstyled type="button" className="ai-send-round-btn"
                  disabled={!question.trim() || blocked} onClick={submitMessage}
                  title={blocked && !isStreaming ? sendDisabledReason : sendLabel} aria-label={sendLabel}>
                  <ArrowUp size={17} aria-hidden="true" />
                </ShadcnButton>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // 2. 完整检查器模式 (Inspector Full Panel for Archives & Fact Sharing)
  return (
    <AiCard
      title="命盘存档共享对比"
      actions={
        <span style={{ fontSize: 11, color: "var(--xy-text-muted)" }}>
          可选择 1–4 份存档
        </span>
      }
    >

      <div style={{ display: "flex", flexDirection: "column", gap: 6, maxHeight: 180, overflowY: "auto" }}>
        {sources.map((source) => {
          const isSelected = ids.includes(source.id!);
          const disabled = busy || isJobActive || (!isSelected && ids.length >= 4);
          return (
            <label
              key={source.id}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "6px 10px",
                borderRadius: 8,
                background: "var(--xy-surface-raised)",
                border: "1px solid var(--xy-border)",
                cursor: disabled ? "not-allowed" : "pointer",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontSize: 12.5, fontWeight: 500, color: "var(--xy-text)" }}>
                  {source.name}
                </span>
                <span style={{ fontSize: 10.5, color: "var(--xy-text-muted)" }}>
                  {source.kind} · {source.params.date}
                </span>
              </div>
              <div>
                <XQCheckbox
                  aria-label={source.name}
                  checked={isSelected}
                  disabled={disabled}
                  onChange={() => onToggleSource(source.id!)}
                />
              </div>
            </label>
          );
        })}

        {!sources.length && (
          <p style={{ fontSize: 12, color: "var(--xy-text-muted)", margin: "4px 0" }}>
            {session
              ? "暂无本人存档，排盘后点击保存即可在此多盘联合分析。"
              : "免登录模式下，已为您就绪内置技法引擎，可直接在右侧发起实时研判！"}
          </p>
        )}
      </div>

      {serviceConfigured === false && <p role="status" className="ai-side-hint">存档分析服务尚未配置，暂时无法提交分析。</p>}

      {parent && (
        <div style={{ fontSize: 11.5, color: "var(--xy-gold)", padding: "4px 8px", borderRadius: 6, background: "var(--xy-term-wash)" }}>
          追问来源：{parent.question}
        </div>
      )}

      <AiMiniButton
        block
        outlined
        disabled={busy || isJobActive || ids.length < 1 || ids.length > 4}
        onClick={onPreparePreview}
      >
        预览共享事实
      </AiMiniButton>

      {/* 事实预览确认区 */}
      {preview && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--xy-border)", paddingTop: 10 }}>
          {Array.isArray(preview.sourceSummaries) &&
            preview.sourceSummaries.map((s) => (
              <div key={s.chartId} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={{ fontSize: 11.5, color: "var(--xy-text-secondary)" }}>
                  {s.label} · {s.coreVersion}
                </div>
                <pre
                  style={{
                    margin: 0,
                    padding: 8,
                    borderRadius: 6,
                    background: "var(--xy-surface-sunken)",
                    fontSize: 11,
                    whiteSpace: "pre-wrap",
                    wordBreak: "break-all",
                    maxHeight: 120,
                    overflowY: "auto",
                  }}
                >
                  {s.facts}
                </pre>
              </div>
            ))}
          {(preview.truncated || preview.sourceSummaries?.some((s) => s.truncated)) && (
            <div style={{ fontSize: 11.5, color: "var(--gold-light)" }}>事实已截断</div>
          )}
          <div style={{ fontSize: 11.5, color: "var(--xy-text-secondary)" }}>
            指纹: {preview.previewHash}
          </div>
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 8, borderTop: "1px solid var(--xy-border)", paddingTop: 10 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
          <span style={{ color: "var(--xy-text-secondary)" }}>分析问题</span>
          <ShadcnInput 
            type="text"
            aria-label="分析问题"
            value={question}
            onChange={(e) => onSetQuestion(e.target.value)}
            placeholder="输入针对所选存档的分析问题..."
            style={{
              padding: "6px 10px",
              borderRadius: 8,
              border: "1px solid var(--xy-border-strong)",
              background: "var(--xy-surface-sunken)",
              color: "var(--xy-text)",
              fontSize: 12.5,
            }}
          />
        </label>

        <XQCheckbox
          aria-label="同意将预览中的命盘数据发送给 AI 服务"
          label="同意将预览中的命盘数据发送给 AI 服务"
          checked={consent}
          disabled={!preview || busy || isJobActive}
          onChange={() => onSetConsent(!consent)}
        />

        <AiMiniButton
          block
          disabled={!canSubmit}
          onClick={onSubmit}
          style={{ background: "var(--xy-accent)", color: "var(--xy-accent-contrast)", fontWeight: 600 }}
        >
          提交分析
        </AiMiniButton>
      </div>
    </AiCard>
  );
};
