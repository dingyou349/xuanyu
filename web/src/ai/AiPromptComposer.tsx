import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import React, { type ReactNode, type RefObject } from "react";
import { ArrowUp, Square } from "lucide-react";
import type { AiJob, AiPreview, ChartSummary, Session } from "../types";
import { CheckboxField } from "../components/shared";
import { AiCommandTextarea } from './AiCommandTextarea';
import { AiCard } from './AiCard';
import { AiMiniButton } from './AiMiniButton';
import type { CommandContext } from './commandSupport';
import { findCommand, parseSlashInput } from './commandSupport';
import type { MentionSourceContext } from './composerMentions';
import './ai-composer-history.css';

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
  commandContext?: CommandContext;
  mentionContext?: MentionSourceContext;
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
  mentionContext,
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
            disabled={blocked} context={commandContext} mentionContext={mentionContext} enterSends={enterSends} submitWithModifier={Boolean(canSteer)}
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
                  data-steering={canSteer || undefined}
                  disabled={!question.trim() || blocked} onClick={submitMessage}
                  title={blocked && !isStreaming ? sendDisabledReason : sendLabel} aria-label={sendLabel}>
                  <span className="ai-send-label" aria-hidden="true">{canSteer ? "补充" : "发送"}</span>
                  <ArrowUp size={16} strokeWidth={2.25} aria-hidden="true" />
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
        <span className="xy-ai-inspector-hint">
          可选择 1–4 份存档
        </span>
      }
    >
      <div className="xy-ai-inspector-list">
        {sources.map((source) => {
          const isSelected = ids.includes(source.id!);
          const disabled = busy || isJobActive || (!isSelected && ids.length >= 4);
          return (
            <label
              key={source.id}
              className={`xy-ai-inspector-source${disabled ? " is-disabled" : ""}`}
            >
              <div className="xy-ai-inspector-source-copy">
                <span className="xy-ai-inspector-source-name">{source.name}</span>
                <span className="xy-ai-inspector-source-meta">
                  {source.kind} · {source.params.date}
                </span>
              </div>
              <div>
                <CheckboxField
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
          <p className="xy-ai-inspector-empty">
            {session
              ? "暂无本人存档，排盘后点击保存即可在此多盘联合分析。"
              : "免登录状态下可直接体验内置排盘与问策，在右侧即可发起实时研判。"}
          </p>
        )}
      </div>

      {serviceConfigured === false && <p role="status" className="ai-side-hint">存档分析服务尚未配置，暂时无法提交分析。</p>}

      {parent && (
        <div className="xy-ai-inspector-parent">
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
        <div className="xy-ai-inspector-section">
          {Array.isArray(preview.sourceSummaries) &&
            preview.sourceSummaries.map((s) => (
              <div key={s.chartId} className="xy-ai-inspector-fact">
                <div className="xy-ai-inspector-fact-title">
                  {s.label} · {s.coreVersion}
                </div>
                <pre className="xy-ai-inspector-fact-pre">{s.facts}</pre>
              </div>
            ))}
          {(preview.truncated || preview.sourceSummaries?.some((s) => s.truncated)) && (
            <div className="xy-ai-inspector-warn">事实已截断</div>
          )}
          <div className="xy-ai-inspector-fact-title">
            指纹: {preview.previewHash}
          </div>
        </div>
      )}

      <div className="xy-ai-inspector-section">
        <label className="xy-ai-inspector-field">
          <span>分析问题</span>
          <ShadcnInput
            type="text"
            aria-label="分析问题"
            value={question}
            onChange={(e) => onSetQuestion(e.target.value)}
            placeholder="输入针对所选存档的分析问题..."
            className="xy-ai-inspector-input"
          />
        </label>

        <CheckboxField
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
          className="xy-ai-inspector-submit"
        >
          提交分析
        </AiMiniButton>
      </div>
    </AiCard>
  );
};
