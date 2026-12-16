import { FieldRow } from "@/components/shared/FieldLayout";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useMemo, useRef, useState } from "react";
import {
  AI_WORKSPACE_LIMITS,
  createTemplateRecord,
  formatAiTimestamp,
  type AiPromptTemplate,
} from "./aiWorkspaceStore";
import {
  TEMPLATE_VARIABLES,
  TEMPLATE_VARIABLE_LABELS,
  renderPromptTemplate,
  type AiTemplateVariable,
} from "./aiSendContext";

export interface AiTemplatesPanelProps {
  templates: AiPromptTemplate[];
  query?: string;
  activeTemplateId: string | null;
  onChangeTemplates: (next: AiPromptTemplate[]) => void;
  onChangeActiveTemplateId: (id: string | null) => void;
  /** 用于渲染预览 / 插入输入框的真实本轮变量值。 */
  previewVariables: Record<AiTemplateVariable, string>;
  onInsertIntoComposer: (text: string) => void;
}

interface TemplateDraft {
  id?: string;
  name: string;
  content: string;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "模版解析失败";
}

const formatTime = formatAiTimestamp;

export function AiTemplatesPanel({
  templates,
  query = "",
  activeTemplateId,
  onChangeTemplates,
  onChangeActiveTemplateId,
  previewVariables,
  onInsertIntoComposer,
}: AiTemplatesPanelProps) {
  const [draft, setDraft] = useState<TemplateDraft | null>(null);
  const [error, setError] = useState("");
  const [insertError, setInsertError] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const needle = query.trim().toLocaleLowerCase();
  const visibleTemplates = templates.filter(template => !needle ||
    `${template.name}\n${template.content}`.toLocaleLowerCase().includes(needle));

  const preview = useMemo(() => {
    if (!draft || !draft.content.trim()) return null;
    try {
      return { result: renderPromptTemplate(draft.content, previewVariables), error: "" };
    } catch (parseError) {
      return { result: null, error: errorMessage(parseError) };
    }
  }, [draft, previewVariables]);

  function startCreate() {
    setDraft({ name: "", content: "" });
    setError("");
    setInsertError("");
    setConfirmDeleteId(null);
  }

  function startEdit(template: AiPromptTemplate) {
    setDraft({ id: template.id, name: template.name, content: template.content });
    setError("");
    setInsertError("");
    setConfirmDeleteId(null);
  }

  function insertVariable(variable: AiTemplateVariable) {
    if (!draft) return;
    const token = `{{${variable}}}`;
    const element = textareaRef.current;
    if (!element) {
      setDraft({ ...draft, content: `${draft.content}${token}` });
      return;
    }
    const start = element.selectionStart ?? draft.content.length;
    const end = element.selectionEnd ?? start;
    const nextContent =
      draft.content.slice(0, start) + token + draft.content.slice(end);
    setDraft({ ...draft, content: nextContent });
    requestAnimationFrame(() => {
      try {
        const position = start + token.length;
        element.focus();
        element.setSelectionRange(position, position);
      } catch {
        /* jsdom / 部分浏览器不支持 selection API 时忽略 */
      }
    });
  }

  function saveDraft() {
    if (!draft) return;
    const name = draft.name.trim();
    const content = draft.content;
    if (!name) {
      setError("模版名称不能为空");
      return;
    }
    if (!content.trim()) {
      setError("模版内容不能为空");
      return;
    }
    if (name.length > AI_WORKSPACE_LIMITS.maxTemplateNameChars) {
      setError(`模版名称不能超过 ${AI_WORKSPACE_LIMITS.maxTemplateNameChars} 字`);
      return;
    }
    if (content.length > AI_WORKSPACE_LIMITS.maxTemplateChars) {
      setError(`模版内容不能超过 ${AI_WORKSPACE_LIMITS.maxTemplateChars} 字`);
      return;
    }
    const otherTotalChars = templates
      .filter((template) => template.id !== draft.id)
      .reduce((sum, template) => sum + template.content.length, 0);
    if (otherTotalChars + content.length > AI_WORKSPACE_LIMITS.maxTotalTemplateChars) {
      setError(
        `本机模版总字数不能超过 ${AI_WORKSPACE_LIMITS.maxTotalTemplateChars} 字，请删除或精简部分模版`,
      );
      return;
    }
    if (!draft.id && templates.length >= AI_WORKSPACE_LIMITS.maxTemplates) {
      setError(`最多保存 ${AI_WORKSPACE_LIMITS.maxTemplates} 个模版`);
      return;
    }

    try {
      renderPromptTemplate(content, previewVariables);
    } catch (parseError) {
      setError(errorMessage(parseError));
      return;
    }

    if (draft.id) {
      onChangeTemplates(
        templates.map((template) =>
          template.id === draft.id
            ? { ...template, name, content, updatedAt: Date.now() }
            : template,
        ),
      );
    } else {
      onChangeTemplates([createTemplateRecord({ name, content }), ...templates]);
    }
    setDraft(null);
    setError("");
  }

  function removeTemplate(template: AiPromptTemplate) {
    onChangeTemplates(templates.filter((item) => item.id !== template.id));
    if (activeTemplateId === template.id) onChangeActiveTemplateId(null);
    setConfirmDeleteId(null);
    if (draft?.id === template.id) setDraft(null);
  }

  function insertIntoComposer(template: AiPromptTemplate) {
    try {
      const rendered = renderPromptTemplate(template.content, previewVariables);
      if (rendered.text.length > AI_WORKSPACE_LIMITS.maxComposerChars) {
        setInsertError(
          `整理后共有 ${rendered.text.length} 字，超过输入框 ${AI_WORKSPACE_LIMITS.maxComposerChars} 字上限；请缩短模版或减少参考资料变量。`,
        );
        return;
      }
      setInsertError("");
      onInsertIntoComposer(rendered.text);
    } catch (parseError) {
      setInsertError(`模版语法错误：${errorMessage(parseError)}`);
    }
  }

  return (
    <section className="ai-workspace-panel" aria-label="本机提示词模版">
      <div className="ai-workspace-panel-head">
        <div>
          <h2 className="ai-workspace-title">模版</h2>
          <p className="ai-workspace-subtitle">
            变量会在发送时按当前真实资料自动填充，作为 AI 设定指令随对话一起发送。
          </p>
        </div>
        <span className="ai-workspace-badge local">仅本机</span>
      </div>

      <div className="ai-workspace-notice">
        启用后：模版会自动填入当前真实资料，作为本轮 AI 设定指令随问题发送。
        「插入输入框」只把整理后的内容预填到输入框，不会自动启用模版；若该模版已启用，
        发送时仍会按当前资料再套用一次，建议「启用模版」与「插入输入框」二选一。
        仅支持下方列出的变量，未支持的变量或格式有误会提示修改并阻止保存或发送。
      </div>

      <div className="ai-workspace-vars" aria-label="可用模版变量">
        {TEMPLATE_VARIABLES.map((variable) => (
          <span key={variable} className="ai-workspace-var-tag">
            <span>{TEMPLATE_VARIABLE_LABELS[variable]}</span>
            <small><code>{`{{${variable}}}`}</code></small>
          </span>
        ))}
      </div>

      <div className="ai-workspace-toolbar">
        <ShadcnButton type="button" variant="default" size="xs" className="ai-workspace-btn primary" onClick={startCreate}>
          新建模版
        </ShadcnButton>
        {activeTemplateId && (
          <ShadcnButton
            type="button"
            variant="outline"
            size="xs"
            className="ai-workspace-btn"
            onClick={() => onChangeActiveTemplateId(null)}
          >
            停用当前模版
          </ShadcnButton>
        )}
        <span className="ai-workspace-item-meta">
          共 {templates.length} 个 · 本轮启用：
          {templates.find((template) => template.id === activeTemplateId)?.name || "无"}
        </span>
      </div>

      {insertError && (
        <p className="ai-workspace-error" role="alert">
          {insertError}
        </p>
      )}

      {draft && (
        <div
          className="ai-workspace-editor"
          role="group"
          aria-label={draft.id ? "编辑模版" : "新建模版"}
        >
          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>模版名称</>}><ShadcnInput 
              className="ai-workspace-input"
              aria-label="模版名称"
              value={draft.name}
              onChange={(event) =>
                setDraft((current) =>
                  current ? { ...current, name: event.target.value } : current,
                )
              }
              placeholder="例如：跨流派合参分析师"
            /></FieldRow>

          <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>模版内容</>}><ShadcnTextarea 
              ref={textareaRef}
              className="ai-workspace-textarea"
              aria-label="模版内容"
              value={draft.content}
              onChange={(event) =>
                setDraft((current) =>
                  current ? { ...current, content: event.target.value } : current,
                )
              }
              placeholder={"例如：请以古典命理顾问口吻回答。\n我的问题：{{user_prompt}}\n命盘资料：{{source_context}}\n本机资料：{{retrieved_context}}"}
            /></FieldRow>

          <div className="ai-workspace-vars" aria-label="插入变量">
            {TEMPLATE_VARIABLES.map((variable) => (
              <ShadcnButton
                key={variable}
                type="button"
                variant="pill"
                size="xs"
                className="ai-workspace-var-chip"
                aria-label={`插入变量 ${TEMPLATE_VARIABLE_LABELS[variable]} {{${variable}}}`}
                onClick={() => insertVariable(variable)}
              >
                {`${TEMPLATE_VARIABLE_LABELS[variable]} {{${variable}}}`}
              </ShadcnButton>
            ))}
          </div>

          {error && (
            <p className="ai-workspace-error" role="alert">
              {error}
            </p>
          )}

          <div className="ai-workspace-preview">
            <div className="ai-workspace-preview-head">
              <strong>最终效果预览（使用当前真实资料）</strong>
              {preview?.result && <span>{preview.result.text.length} 字</span>}
            </div>
            {preview?.error ? (
              <p className="ai-workspace-error" role="alert">
                模版语法错误：{preview.error}
              </p>
            ) : preview?.result ? (
              <>
                <pre className="ai-workspace-preview-pre" data-testid="ai-template-preview">
                  {preview.result.text}
                </pre>
                <p className="ai-workspace-item-meta">
                  已使用变量：
                  {preview.result.variablesUsed.length
                    ? preview.result.variablesUsed.map((key) => `${TEMPLATE_VARIABLE_LABELS[key] || key} ({{${key}}})`).join("、")
                    : "无"}
                </p>
              </>
            ) : (
              <p className="ai-workspace-item-meta">输入模版内容后实时预览。</p>
            )}
          </div>

          <div className="ai-workspace-item-actions">
            <ShadcnButton type="button" variant="default" size="xs" className="ai-workspace-btn primary" onClick={saveDraft}>
              保存模版
            </ShadcnButton>
            <ShadcnButton
              type="button"
              variant="outline"
              size="xs"
              className="ai-workspace-btn"
              onClick={() => {
                setDraft(null);
                setError("");
              }}
            >
              取消编辑
            </ShadcnButton>
          </div>
        </div>
      )}

      {templates.length === 0 ? (
        <p className="ai-workspace-empty">
          还没有模版。新建一个模版，用变量组合命盘事实、本机资料与本轮问题。
        </p>
      ) : visibleTemplates.length === 0 ? (
        <p className="ai-workspace-empty">没有匹配的模版。</p>
      ) : (
        <div className="ai-workspace-list">
          {visibleTemplates.map((template) => {
            const isActive = template.id === activeTemplateId;
            const isConfirming = confirmDeleteId === template.id;
            return (
              <article key={template.id} className="ai-workspace-item">
                <div className="ai-workspace-item-main">
                  <strong className="ai-workspace-item-title">
                    {template.name}
                    {isActive && <span className="ai-workspace-badge local">已启用</span>}
                  </strong>
                  <span className="ai-workspace-item-meta">
                    {template.content.length} 字 · 更新 {formatTime(template.updatedAt)}
                  </span>
                  <p className="ai-workspace-item-snippet">
                    {template.content.replace(/\s+/g, " ").slice(0, 140)}
                  </p>
                </div>
                <div className="ai-workspace-item-actions">
                  <ShadcnButton
                    type="button"
                    variant={isActive ? "default" : "outline"}
                    size="xs"
                    className={`ai-workspace-btn ${isActive ? "primary" : ""}`}
                    aria-pressed={isActive}
                    aria-label={
                      isActive ? `停用模版 ${template.name}` : `启用模版 ${template.name}`
                    }
                    onClick={() => onChangeActiveTemplateId(isActive ? null : template.id)}
                  >
                    {isActive ? "已启用" : "启用"}
                  </ShadcnButton>
                  <ShadcnButton
                    type="button"
                    variant="outline"
                    size="xs"
                    className="ai-workspace-btn"
                    aria-label={`插入输入框 ${template.name}`}
                    onClick={() => insertIntoComposer(template)}
                  >
                    插入输入框
                  </ShadcnButton>
                  <ShadcnButton
                    type="button"
                    variant="outline"
                    size="xs"
                    className="ai-workspace-btn"
                    aria-label={`编辑模版 ${template.name}`}
                    onClick={() => startEdit(template)}
                  >
                    编辑
                  </ShadcnButton>
                  {isConfirming ? (
                    <>
                      <ShadcnButton
                        type="button"
                        variant="destructive"
                        size="xs"
                        className="ai-workspace-btn danger"
                        aria-label={`确认删除模版 ${template.name}`}
                        onClick={() => removeTemplate(template)}
                      >
                        确认删除
                      </ShadcnButton>
                      <ShadcnButton
                        type="button"
                        variant="outline"
                        size="xs"
                        className="ai-workspace-btn"
                        onClick={() => setConfirmDeleteId(null)}
                      >
                        取消
                      </ShadcnButton>
                    </>
                  ) : (
                    <ShadcnButton
                      type="button"
                      variant="outline"
                      size="xs"
                      className="ai-workspace-btn"
                      aria-label={`删除模版 ${template.name}`}
                      onClick={() => setConfirmDeleteId(template.id)}
                    >
                      删除
                    </ShadcnButton>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
