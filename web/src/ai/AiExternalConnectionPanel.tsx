import { FieldRow } from "@/components/shared/FieldLayout";
import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader as SharedSectionHeader } from "@/components/shared/SectionHeader";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { useEffect, useRef, useState } from "react";
import { AiExternalProposalPanel } from "./AiExternalProposalPanel";
import { sendApiRequest } from "../platform/apiTransport";

interface ExternalTool { name: string; title?: string; inputSchema: Record<string, unknown> }

export function AiExternalConnectionPanel({ initialToken = "" }: { initialToken?: string } = {}) {
  const [endpoint, setEndpoint] = useState("http://127.0.0.1:39981");
  const [token, setToken] = useState(initialToken);
  const [tools, setTools] = useState<ExternalTool[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const active = useRef<AbortController | null>(null);
  const epoch = useRef(0);
  useEffect(() => () => { epoch.current++; active.current?.abort(); }, []);
  function invalidate() { epoch.current++; active.current?.abort(); setTools(null); setError(""); setBusy(false); setAdminOpen(false); }
  useEffect(() => { invalidate(); setToken(initialToken); }, [initialToken]);
  async function test() {
    invalidate();
    const ticket = epoch.current;
    try {
      const url = new URL(endpoint.trim());
      if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || !["", "/", "/api/v1", "/api/v1/"].includes(url.pathname)) throw Error("外部连接地址必须为本机回环地址（如 http://127.0.0.1:39981），路径仅支持 /api/v1");
      if (!token.trim() || /\s/.test(token.trim())) throw Error("请填写服务端账号访问令牌");
      const controller = new AbortController(); active.current = controller;
      setBusy(true);
      const deadline = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await sendApiRequest(url.origin + "/api/v1/tools", { headers: { authorization: `Bearer ${token.trim()}` }, signal: controller.signal, redirect: "error" });
        const result = await response.json();
        if (!response.ok) throw Error(response.status === 401 || response.status === 403 ? "账号令牌无效或已过期，请重新登录后再试" : "外部扩展服务未就绪，请检查本地扩展服务是否已启动");
        if (!Array.isArray(result.tools) || result.tools.some((tool: ExternalTool) => !tool || typeof tool.name !== "string" || !tool.inputSchema || typeof tool.inputSchema !== "object")) throw Error("服务未返回有效工具目录");
        if (ticket === epoch.current) setTools(result.tools);
      } finally { clearTimeout(deadline); }
    } catch (failure) { if (ticket === epoch.current) setError(failure instanceof Error && failure.name !== "AbortError" ? failure.message : "连接超时，请确认本机外部扩展服务已启动"); }
    finally { if (ticket === epoch.current) setBusy(false); }
  }
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label="外部 REST 与终端连接">
    <SharedSectionHeader title={<>外部工具连接（MCP / 本地扩展服务）</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
    <p className="ai-workspace-subtitle">用于将玄语的排盘工具接入第三方 AI 客户端（如支持 MCP 协议的桌面助手），普通用户无需配置。外部连接与浏览器本机档案分别保存。</p>
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>外部扩展服务地址</>}><ShadcnInput  className="ai-workspace-input" aria-label="外部 REST 地址" type="url" value={endpoint} onChange={(event) => { invalidate(); setEndpoint(event.target.value); }} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>账号访问令牌</>} hint={<> 令牌仅临时保存在当前页面中，离开或刷新页面即自动清除。 </>}><ShadcnInput  className="ai-workspace-input" aria-label="服务端账号访问令牌" type="password" autoComplete="off" value={token} onChange={(event) => { invalidate(); setToken(event.target.value); }} /></FieldRow>
    </div>
    <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy} onClick={() => void test()}>{busy ? "正在连接…" : "测试外部连接"}</ShadcnButton>
    {error && <p role="alert">{error}</p>}
    {tools && <div role="status"><p>已连接 · 当前服务提供 {tools.length} 项工具</p><ul>{tools.map((tool) => <li key={tool.name}>{tool.title || tool.name}</li>)}</ul></div>}
    <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" aria-expanded={adminOpen} onClick={() => setAdminOpen(value => !value)}>管理提案与撤销</ShadcnButton>
    {adminOpen && <AiExternalProposalPanel endpoint={endpoint} token={token} />}
    <details><summary>使用说明与支持范围</summary>
      <p className="ai-workspace-field-hint">支持 MCP（模型上下文协议）的外部 AI 客户端可连接本地址的 /mcp 路径，使用 HTTP 方式连接并填写上方的账号访问令牌。</p>
      <p className="ai-workspace-field-hint">外部工具仅提供排盘计算与只读查询，不会自动修改你的本机档案或软件设置；涉及发起分析任务时，需先生成预览并由你确认后才会开始。</p>
      <p className="ai-workspace-field-hint">若外部助手提出修改档案姓名或备注的建议，需由本机用户逐项审批后才会写入，且可随时在操作记录中撤销。</p>
    </details>
  </SharedCard>;
}
