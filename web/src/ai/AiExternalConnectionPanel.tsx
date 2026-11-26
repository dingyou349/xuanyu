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
      if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || !["http:", "https:"].includes(url.protocol) || url.username || url.password || url.search || url.hash || !["", "/", "/api/v1", "/api/v1/"].includes(url.pathname)) throw Error("外部连接地址必须为本机回环 HTTP(S)，路径只允许 /api/v1");
      if (!token.trim() || /\s/.test(token.trim())) throw Error("请填写服务端账号访问令牌");
      const controller = new AbortController(); active.current = controller;
      setBusy(true);
      const deadline = setTimeout(() => controller.abort(), 10000);
      try {
        const response = await sendApiRequest(url.origin + "/api/v1/tools", { headers: { authorization: `Bearer ${token.trim()}` }, signal: controller.signal, redirect: "error" });
        const result = await response.json();
        if (!response.ok) throw Error(response.status === 401 || response.status === 403 ? "账号令牌无效或已过期，请重新登录服务端" : "外部服务未就绪，请检查 REST 服务及其上游");
        if (!Array.isArray(result.tools) || result.tools.some((tool: ExternalTool) => !tool || typeof tool.name !== "string" || !tool.inputSchema || typeof tool.inputSchema !== "object")) throw Error("服务未返回有效工具目录");
        if (ticket === epoch.current) setTools(result.tools);
      } finally { clearTimeout(deadline); }
    } catch (failure) { if (ticket === epoch.current) setError(failure instanceof Error && failure.name !== "AbortError" ? failure.message : "连接超时，请确认外部 REST 服务已启动"); }
    finally { if (ticket === epoch.current) setBusy(false); }
  }
  return <SharedCard as="section" size="sm" className={`${INFO_CARD} ai-workspace-card`} aria-label="外部 REST 与终端连接">
    <SharedSectionHeader title={<>外部连接 · MCP / REST / 终端</>} titleAs="h3" titleClassName="ai-workspace-folder-heading" />
    <p className="ai-workspace-subtitle">外部 AI 与终端共用真实排盘工具、服务端命盘和分析任务。浏览器本机存档与服务端存档分别保存。</p>
    <div className="ai-workspace-field-row">
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>外部 REST 地址</>}><ShadcnInput  className="ai-workspace-input" aria-label="外部 REST 地址" type="url" value={endpoint} onChange={(event) => { invalidate(); setEndpoint(event.target.value); }} /></FieldRow>
      <FieldRow wrapControl density="compact" className="ai-workspace-field" label={<>服务端账号访问令牌</>} hint={<> 令牌只保留在当前面板内存中，离开页面即清除。 </>}><ShadcnInput  className="ai-workspace-input" aria-label="服务端账号访问令牌" type="password" autoComplete="off" value={token} onChange={(event) => { invalidate(); setToken(event.target.value); }} /></FieldRow>
    </div>
    <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" disabled={busy} onClick={() => void test()}>{busy ? "正在连接…" : "测试外部连接"}</ShadcnButton>
    {error && <p role="alert">{error}</p>}
    {tools && <div role="status"><p>已连接 · 当前服务提供 {tools.length} 项工具</p><ul>{tools.map((tool) => <li key={tool.name}>{tool.title || tool.name}</li>)}</ul></div>}
    <ShadcnButton unstyled type="button" className="xy-btn xy-btn-secondary" aria-expanded={adminOpen} onClick={() => setAdminOpen(value => !value)}>管理提案与撤销</ShadcnButton>
    {adminOpen && <AiExternalProposalPanel endpoint={endpoint} token={token} />}
    <details><summary>启动方式与当前支持范围</summary>
      <pre className="ai-external-code">{`pnpm --filter @horosa/cloud-node external:serve\n\n# 在另一终端中设置 HOROSA_ACCESS_TOKEN 后\npnpm --filter @horosa/cloud-node external tools\npnpm --filter @horosa/cloud-node external records`}</pre>
      <p className="ai-workspace-field-hint">分析需先调用 preview_analysis，再把返回的 previewHash 与 shareConfirmed: true 交给 run_analysis。任务异步执行，以 get_analysis 查询结果。</p>
      <p className="ai-workspace-field-hint">MCP 客户端使用此地址的 /mcp，选择 HTTP 传输并携带同一 Bearer 令牌。工具目录包含当前核心全部计算模块；calculate_ 系列只返回结果，不保存档案。</p>
      <p className="ai-workspace-field-hint">提案仅支持姓名与备注，需由本机用户逐字段审批后写入，可通过操作记录撤销。不包含桌面页面控制、上游无头数据库和设置修改。无法计算的模块保留核心的真实错误。</p>
    </details>
  </SharedCard>;
}
