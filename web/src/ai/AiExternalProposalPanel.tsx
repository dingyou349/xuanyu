import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { sendApiRequest } from "../platform/apiTransport";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { XQToastNotice } from "../components/xq-ui";

type FieldKey = "name" | "notes";
interface FieldChange { key: FieldKey; label: string; before: string; after: string; accepted: boolean }
interface Proposal {
  id: string; status: "pending" | "accepted" | "rejected" | "conflict" | "reverted" | "uncertain";
  recordId: string; recordName: string; reason: string; createdAt: string;
  beforeRevision: number; fields: FieldChange[]; acceptedFields: string[];
  operation?: { kind: "accept" | "revert"; fields: FieldKey[]; expectedRevision: number; startedAt: string };
}
interface Action {
  id: string; proposalId: string; recordId: string; recordName: string;
  createdAt: string; status: "applied" | "reverted" | "uncertain"; fields: FieldChange[]; revision: number;
}
const statusLabels: Record<Proposal["status"], string> = { pending: "待审批", accepted: "已采纳", rejected: "已拒绝", conflict: "档案已变更", reverted: "已撤销", uncertain: "结果待核对" };
const fieldChange = (value: unknown): value is FieldChange => {
  const field = value as Partial<FieldChange> | null;
  return !!field && ["name", "notes"].includes(field.key || "") && typeof field.label === "string" && typeof field.before === "string" && typeof field.after === "string" && typeof field.accepted === "boolean";
};
function isProposal(value: unknown): value is Proposal {
  const row = value as Partial<Proposal> | null;
  return !!row && typeof row.id === "string" && typeof row.recordId === "string" && typeof row.recordName === "string" && typeof row.reason === "string"
    && Object.hasOwn(statusLabels, row.status || "") && Array.isArray(row.fields) && row.fields.every(fieldChange) && Array.isArray(row.acceptedFields)
    && (row.operation === undefined || (row.operation !== null && typeof row.operation === "object" && ["accept", "revert"].includes(row.operation.kind) && Array.isArray(row.operation.fields)
      && row.operation.fields.every(key => ["name", "notes"].includes(key)) && Number.isSafeInteger(row.operation.expectedRevision) && typeof row.operation.startedAt === "string"));
}
function isAction(value: unknown): value is Action {
  const row = value as Partial<Action> | null;
  return !!row && typeof row.id === "string" && typeof row.proposalId === "string" && typeof row.recordName === "string" && ["applied", "reverted", "uncertain"].includes(row.status || "") && Array.isArray(row.fields) && row.fields.every(fieldChange);
}
function localOrigin(endpoint: string) {
  const url = new URL(endpoint.trim());
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || !["", "/", "/api/v1", "/api/v1/"].includes(url.pathname)) throw Error("外部连接地址必须为本机回环 HTTP(S)，路径只允许 /api/v1");
  return url.origin;
}

export function AiExternalProposalPanel({ endpoint, token }: { endpoint: string; token: string }) {
  const [adminToken, setAdminToken] = useState("");
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [actions, setActions] = useState<Action[]>([]);
  const [selected, setSelected] = useState<Record<string, FieldKey[]>>({});
  const [busy, setBusy] = useState(false);
  const [needsRefresh, setNeedsRefresh] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const active = useRef<AbortController | null>(null);
  const epoch = useRef(0);
  useEffect(() => () => { epoch.current++; active.current?.abort(); }, []);
  function invalidate() {
    epoch.current++; active.current?.abort(); setProposals(null); setActions([]); setSelected({}); setError(""); setNotice(""); setBusy(false); setNeedsRefresh(false);
  }
  async function run(operation?: { path: string; body: object; notice: string }) {
    active.current?.abort();
    const ticket = ++epoch.current;
    const controller = new AbortController(); active.current = controller;
    setBusy(true); setError(""); setNotice("");
    const deadline = setTimeout(() => controller.abort(), 15000);
    let acknowledged = false;
    let operationNotice = operation?.notice || "";
    try {
      const origin = localOrigin(endpoint);
      if (!token.trim() || /\s/.test(token.trim())) throw Error("请填写服务端账号访问令牌");
      if (!adminToken.trim() || /\s/.test(adminToken.trim())) throw Error("请填写独立的本机审批凭据");
      const headers = { authorization: `Bearer ${token.trim()}`, "X-Horosa-Admin-Token": adminToken.trim(), "content-type": "application/json" };
      async function request(path: string, body?: object) {
        const response = await sendApiRequest(`${origin}/api/v1/admin/${path}`, { method: body ? "POST" : "GET", headers, signal: controller.signal, redirect: "error", ...(body ? { body: JSON.stringify(body) } : {}) });
        const result = await response.json();
        if (!response.ok || result.ok !== true) throw Error(typeof result.error?.message === "string" ? result.error.message : "未能读取或处理这次操作，请检查账号和本机审批凭据");
        return result.data;
      }
      if (operation) {
        const result = await request(operation.path, operation.body);
        acknowledged = true;
        if (operation.path.endsWith("/check")) operationNotice = result?.outcome === "unchanged" ? "当前档案尚未变化，结果仍待核对；原请求可能稍后完成，请勿重复操作。" : "档案已有变化，结果仍待核对；请检查当前档案和操作记录。";
        if (ticket === epoch.current) {
          if (isProposal(result?.proposal)) setProposals(current => current?.map(proposal => proposal.id === result.proposal.id ? result.proposal : proposal) || null);
          setSelected({}); setNotice(operationNotice);
        }
      }
      const [proposalData, actionData] = await Promise.all([request("proposals"), request("actions")]);
      if (!Array.isArray(proposalData?.proposals) || !proposalData.proposals.every(isProposal) || !Array.isArray(actionData?.actions) || !actionData.actions.every(isAction)) throw Error("服务未返回有效提案和操作记录");
      if (ticket !== epoch.current) return;
      setProposals(proposalData.proposals); setActions(actionData.actions); setSelected({}); setNeedsRefresh(false);
      if (operation) setNotice(operationNotice);
    } catch (failure) {
      if (ticket === epoch.current) {
        if (operation) setNeedsRefresh(true);
        const message = failure instanceof Error && failure.name !== "AbortError" ? failure.message : "请求超时或已取消，请刷新后核对真实操作记录";
        setError(acknowledged ? `更改已提交，但记录刷新未完成：${message}` : message);
      }
    } finally {
      clearTimeout(deadline);
      if (ticket === epoch.current) setBusy(false);
    }
  }
  function toggle(id: string, key: FieldKey) {
    setSelected(current => ({ ...current, [id]: (current[id] || []).includes(key) ? current[id].filter(field => field !== key) : [...(current[id] || []), key] }));
  }
  return <section className="ai-external-proposals" aria-label="外部提案审批" style={{ minWidth: 0, overflowWrap: "anywhere", marginTop: 16 }}>
    <h4>提案与撤销</h4>
    <p className="ai-workspace-field-hint">外部工具只提出姓名、备注变更。你可以逐项核对后采纳；删除和出生资料修改不在可写范围。</p>
    <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>本机审批凭据</>} hint={<> 在本机终端运行 external admin-token 读取。凭据仅保留在当前面板内存中，不交给外部工具。 </>}><ShadcnInput  className="ai-workspace-input" aria-label="本机审批凭据" type="password" autoComplete="off" value={adminToken} onChange={event => { invalidate(); setAdminToken(event.target.value); }} /></FieldRow>
    <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy} onClick={() => void run()}>{busy ? "正在处理…" : "读取提案与操作记录"}</ShadcnButton>
    {error && <p role="alert">{error}</p>}
    {needsRefresh && <p className="ai-workspace-field-hint">请刷新后核对操作记录和档案，再决定下一步。</p>}
    <XQToastNotice message={notice} onConsumed={() => setNotice("")} />
    {proposals && <>
      <h5>提案</h5>
      {!proposals.length && <p>当前账号没有提案。</p>}
      {proposals.map(proposal => <SharedCard as="article" size="sm" key={proposal.id} className={`${INFO_CARD} ai-workspace-card`} aria-label={`${proposal.recordName}的变更提案`} style={{ minWidth: 0 }}>
        <strong>{proposal.recordName || "未命名命盘"} · {statusLabels[proposal.status]}</strong>
        <p>{proposal.reason}</p>
        {proposal.status === "uncertain" && <p>上次{proposal.operation?.kind === "revert" ? "撤销" : "采纳"}的结果未确认；请核对档案当前内容与下方变更，不要重复执行。</p>}
        {proposal.status === "uncertain" && proposal.operation && <p>涉及字段：{proposal.operation.fields.map(key => proposal.fields.find(field => field.key === key)?.label || key).join("、")} · 原修订：{proposal.operation.expectedRevision}</p>}
        {proposal.fields.map(field => <div key={field.key} style={{ margin: "10px 0", minWidth: 0 }}>
          {proposal.status === "pending" ? <label style={{ display: "flex", alignItems: "center", gap: 8, minHeight: 44 }}><Checkbox aria-label={`采纳${field.label}`} checked={(selected[proposal.id] || []).includes(field.key)} disabled={busy || needsRefresh} onCheckedChange={() => toggle(proposal.id, field.key)} style={{ width: 18, height: 18, minWidth: 18, minHeight: 18, padding: 0, flexShrink: 0 }} /> {field.label}</label> : <strong>{field.label}{field.accepted ? "（已采纳）" : ""}</strong>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(min(100%,180px),1fr))", gap: 8 }}>
            <div><small>修改前</small><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "4px 0" }}>{field.before || "（空）"}</pre></div>
            <div><small>修改后</small><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "4px 0" }}>{field.after || "（空）"}</pre></div>
          </div>
        </div>)}
        {proposal.status === "pending" && <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-primary" disabled={busy || needsRefresh || !(selected[proposal.id] || []).length} onClick={() => void run({ path: `proposals/${encodeURIComponent(proposal.id)}/accept`, body: { fields: selected[proposal.id] }, notice: "已采纳所选字段；未选字段保持原值。" })}>采纳所选字段</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy || needsRefresh} onClick={() => void run({ path: `proposals/${encodeURIComponent(proposal.id)}/reject`, body: {}, notice: "已拒绝这份提案。" })}>拒绝提案</ShadcnButton>
        </div>}
        {proposal.status === "uncertain" && proposal.operation && <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy || needsRefresh}
          onClick={() => void run({ path: `proposals/${encodeURIComponent(proposal.id)}/check`, body: {}, notice: "已检查档案，请核对最新状态。" })}>检查档案状态</ShadcnButton>}
      </SharedCard>)}
      <h5>操作记录</h5>
      {!actions.length && <p>当前账号没有提案操作记录。</p>}
      {actions.map(action => <SharedCard as="article" size="sm" key={action.id} className={`${INFO_CARD} ai-workspace-card`} aria-label={`${action.recordName}的操作记录`}>
        <strong>{action.recordName || "未命名命盘"} · {action.status === "reverted" ? "已撤销" : action.status === "uncertain" ? "结果待核对" : "已修改"}</strong>
        <p>{action.fields.map(field => field.label).join("、")}</p>
        {action.status === "applied" && <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy || needsRefresh} onClick={() => void run({ path: `actions/${encodeURIComponent(action.id)}/undo`, body: {}, notice: "已撤销这次修改。" })}>撤销这次修改</ShadcnButton>}
      </SharedCard>)}
    </>}
  </section>;
}
