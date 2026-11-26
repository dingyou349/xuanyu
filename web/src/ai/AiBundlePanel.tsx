import { FieldRow } from "@/components/shared/FieldLayout";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useState } from "react";
import {
  AI_WORKSPACE_LIMITS, createAiWorkspaceId, loadBundles, saveBundles,
  type AiWorkspaceBundle, type AiLocalMaterial, type AiPromptTemplate,
} from "./aiWorkspaceStore";
import { XQToastNotice } from "../components/xq-ui/XQToast";

type Snapshot = Omit<AiWorkspaceBundle, "id" | "name" | "createdAt" | "systemPrompt">;

interface Props {
  query?: string;
  snapshot: Snapshot;
  materials: AiLocalMaterial[];
  templates: AiPromptTemplate[];
  techniques: { key: string; label: string }[];
  onApply: (bundle: AiWorkspaceBundle) => string | null;
}

const modeNames = { platform: "本机规则", server: "服务端模型", custom: "自定义接口" };

export function AiBundlePanel({ query = "", snapshot, materials, templates, techniques, onApply }: Props) {
  const [bundles, setBundles] = useState(loadBundles);
  const [name, setName] = useState<string | null>(null);
  const [systemPrompt, setSystemPrompt] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const needle = query.trim().toLocaleLowerCase();
  const visibleBundles = bundles.filter(bundle => !needle ||
    `${bundle.name}\n${bundle.systemPrompt}`.toLocaleLowerCase().includes(needle));

  function save() {
    const trimmed = name?.trim() || "";
    if (!trimmed) { setError("请填写组合名称。"); return; }
    if (trimmed.length > AI_WORKSPACE_LIMITS.maxTemplateNameChars) { setError("组合名称过长。"); return; }
    if (bundles.length >= AI_WORKSPACE_LIMITS.maxBundles) { setError("已达到组合数量上限。"); return; }
    const next = [{ ...snapshot, id: createAiWorkspaceId("bundle"), name: trimmed, systemPrompt: systemPrompt.trim(), createdAt: Date.now() }, ...bundles];
    if (!saveBundles(next)) { setError("组合保存失败，请检查本机存储空间。"); return; }
    setBundles(next);
    setName(null);
    setError("");
    setNotice("组合已保存");
  }

  function remove(id: string) {
    const next = bundles.filter((bundle) => bundle.id !== id);
    if (!saveBundles(next)) { setError("组合删除失败，请检查本机存储空间。"); return; }
    setBundles(next);
    setConfirmDelete(null);
    setError("");
    setNotice("组合已删除");
  }

  return (
    <section className="ai-workspace-panel" aria-label="组合">
      <XQToastNotice message={notice} tone="success" onConsumed={() => setNotice("")} />
      <div className="ai-workspace-panel-head">
        <div><h2 className="ai-workspace-title">组合</h2>
          <p className="ai-workspace-subtitle">保存当前的资料、模版、技法、模型接入方式和上下文设置，以便一键恢复。</p></div>
        <span className="ai-workspace-badge local">仅本机</span>
      </div>
      <p className="ai-workspace-item-meta">组合引用现有资料和模版，不保存接口密钥；套用时会替换当前选择。</p>
      <div className="ai-workspace-toolbar">
        <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={() => { setName(""); setSystemPrompt(""); setError(""); }}>保存当前组合</ShadcnButton>
      </div>
      {name !== null && <div className="ai-workspace-editor">
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>组合名称</>}><ShadcnInput  className="ai-workspace-input" aria-label="组合名称" value={name} maxLength={AI_WORKSPACE_LIMITS.maxTemplateNameChars} onChange={(event) => setName(event.target.value)} /></FieldRow>
        <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>组合系统提示词（可选）</>}><ShadcnTextarea  className="ai-workspace-textarea" aria-label="组合系统提示词" value={systemPrompt} maxLength={AI_WORKSPACE_LIMITS.maxBundlePromptChars} onChange={(event) => setSystemPrompt(event.target.value)} placeholder="例如：请按古典口径说明判断依据" /></FieldRow>
        <div className="ai-workspace-item-actions">
          <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" onClick={save}>保存组合</ShadcnButton>
          <ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => { setName(null); setError(""); }}>取消</ShadcnButton>
        </div>
      </div>}
      {error && <p className="ai-workspace-error" role="alert">{error}</p>}
      {bundles.length === 0 ? <p className="ai-workspace-empty">还没有保存的组合。</p> : visibleBundles.length === 0 ? <p className="ai-workspace-empty">没有匹配的组合。</p> : <div className="ai-workspace-list">
        {visibleBundles.map((bundle) => {
          const materialNames = bundle.materialIds.map((id) => materials.find((item) => item.id === id)?.name || "已删除的资料");
          const templateName = bundle.templateId ? templates.find((item) => item.id === bundle.templateId)?.name || "已删除的模版" : "无";
          const techniqueNames = bundle.techniqueKeys.map((key) => techniques.find((item) => item.key === key)?.label || `不可用：${key}`);
          return <article key={bundle.id} className="ai-workspace-item">
            <div className="ai-workspace-item-main"><strong className="ai-workspace-item-title">{bundle.name}</strong>
              <span className="ai-workspace-item-meta">{modeNames[bundle.mode]} · {materialNames.length} 份资料 · {techniqueNames.length} 个技法</span>
              <details><summary>查看套用内容</summary>
                <p>资料：{materialNames.join("、") || "无"}{!bundle.settings.materialInjectionEnabled && "（资料注入已关闭）"}</p>
                <p>模版：{templateName}</p><p>技法：{techniqueNames.join("、") || "无"}</p>
                <p>系统提示词：{bundle.systemPrompt || "无"}</p>
                <p>温度：{bundle.settings.temperature ?? "默认"} · top_p：{bundle.settings.topP ?? "默认"}</p>
                <p>资料预算 {bundle.settings.materialBudgetChars} 字 · 最多 {bundle.settings.maxMaterialsPerSend} 份 · 历史 {bundle.settings.historyMessageLimit} 条</p>
              </details>
            </div>
            <div className="ai-workspace-item-actions">
              <ShadcnButton unstyled type="button" className="ai-workspace-btn primary" aria-label={`套用组合 ${bundle.name}`} onClick={() => { const problem = onApply(bundle); setError(problem || ""); if (!problem) setNotice(`已套用组合：${bundle.name}`); }}>套用</ShadcnButton>
              {confirmDelete === bundle.id ? <><ShadcnButton unstyled type="button" className="ai-workspace-btn danger" aria-label={`确认删除组合 ${bundle.name}`} onClick={() => remove(bundle.id)}>确认删除</ShadcnButton><ShadcnButton unstyled type="button" className="ai-workspace-btn" onClick={() => setConfirmDelete(null)}>取消</ShadcnButton></> : <ShadcnButton unstyled type="button" className="ai-workspace-btn" aria-label={`删除组合 ${bundle.name}`} onClick={() => setConfirmDelete(bundle.id)}>删除</ShadcnButton>}
            </div>
          </article>;
        })}
      </div>}
    </section>
  );
}
