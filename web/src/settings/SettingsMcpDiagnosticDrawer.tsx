import { useState } from "react";
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { McpActionReport, McpCheckPayload } from "../platform/desktopMcpBridge";

interface SettingsMcpDiagnosticDrawerProps {
  checkResult: McpCheckPayload | null;
  lastReports: McpActionReport[];
}

interface DiagnosticRow {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

function buildDiagnosticRows(checkResult: McpCheckPayload): DiagnosticRow[] {
  const diag = checkResult.diagnostics;
  const assets = diag.assets;
  const rows: DiagnosticRow[] = [
    {
      id: "binary",
      label: "本地接入程序",
      ok: Boolean(diag.binaryReady),
      detail: diag.binaryReady ? "已就绪，可随时响应外部 AI 调用" : "未找到内置接入程序，请重新安装桌面版",
    },
    {
      id: "engine",
      label: "排盘内核验算",
      ok: Boolean(diag.engineSelfTest?.ok),
      detail: diag.engineSelfTest?.ok
        ? `通过（样例四柱：${diag.engineSelfTest.yearGanZi ?? "-"}年 · ${diag.engineSelfTest.dayGanZi ?? "-"}日）`
        : diag.engineSelfTest?.error || "核验未通过",
    },
    {
      id: "ephe",
      label: "瑞士星历数据",
      ok: Boolean(assets?.ephemeris?.ok),
      detail: assets?.ephemeris?.ok ? "完整星历文件已就绪" : "缺少星历目录",
    },
    {
      id: "dianji",
      label: "术数典籍馆",
      ok: Boolean(assets?.dianji?.ok),
      detail: assets?.dianji?.ok
        ? `已就绪，可检索 ${assets?.dianji?.books ?? 0} 部古籍`
        : assets?.dianji?.error || "典籍库未就绪",
    },
    {
      id: "xuanshi",
      label: "中国玄学史",
      ok: Boolean(assets?.xuanshi?.ok),
      detail: assets?.xuanshi?.ok
        ? `已就绪（${assets?.xuanshi?.summary?.figures ?? 0} 位人物 · ${assets?.xuanshi?.summary?.histories ?? 0} 部史籍）`
        : assets?.xuanshi?.error || "玄学史库未就绪",
    },
    {
      id: "astrodata",
      label: "名人星盘库",
      ok: Boolean(assets?.astrodata?.ok),
      detail: assets?.astrodata?.ok ? "离线名人资料库已就绪" : "未检测到名人资料库（不影响排盘与典籍）",
    },
    {
      id: "archive",
      label: "本机命盘档案库",
      ok: Boolean(assets?.archiveStorage?.ok),
      detail: assets?.archiveStorage?.ok
        ? `正常（${assets?.archiveStorage?.archivesCount ?? 0} 条命盘 · ${assets?.archiveStorage?.profilesCount ?? 0} 份生辰资料${assets?.archiveStorage?.readOnly ? " · 只读" : ""}）`
        : "档案库暂不可用",
    },
  ];
  return rows;
}

export function SettingsMcpDiagnosticDrawer({
  checkResult,
  lastReports,
}: SettingsMcpDiagnosticDrawerProps) {
  const [showTools, setShowTools] = useState(false);

  if (!checkResult && lastReports.length === 0) return null;

  const rows = checkResult ? buildDiagnosticRows(checkResult) : [];
  const failedCount = rows.filter((r) => !r.ok).length;
  const issueClients = (checkResult?.status.clients ?? []).filter(
    (c) => !c.configValid || c.needsSync || c.issues.length > 0,
  );

  return (
    <div className="flex flex-col gap-3">
      {lastReports.length > 0 ? (
        <div className="xy-mcp-banner is-success" role="status">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-xy-text">最近一次配置操作回执</span>
            <span className="text-[11px] text-xy-text-muted">共处理 {lastReports.length} 项</span>
          </div>
          <div className="flex flex-col gap-1">
            {lastReports.map((item, idx) => (
              <div key={`${item.client}-${item.kind}-${idx}`} className="text-xs text-xy-text-secondary">
                <span className="font-medium text-xy-text">{item.client}</span>
                <span className="mx-1 text-xy-text-muted">·</span>
                <span>{item.kind === "Skill" ? "使用规范" : "连接配置"}：</span>
                <span>{item.status}</span>
                {item.backup ? (
                  <span className="block xy-mcp-path">已自动备份原文件：{item.backup}</span>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {checkResult ? (
        <div className={`xy-mcp-banner ${failedCount > 0 || issueClients.length > 0 ? "is-warning" : ""}`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {failedCount === 0 && issueClients.length === 0 ? (
                <CheckCircle2 className="size-4 text-xy-success" aria-hidden="true" />
              ) : (
                <AlertTriangle className="size-4 text-xy-warning" aria-hidden="true" />
              )}
              <span className="text-xs font-semibold text-xy-text">
                {failedCount === 0 && issueClients.length === 0
                  ? "全面检查通过：本地引擎、离线数据与已接入配置均正常"
                  : `检查完成：发现 ${failedCount + issueClients.length} 项需要留意的条目`}
              </span>
            </div>
            <span className="text-[11px] text-xy-text-muted">
              检查时间：{new Date(checkResult.checkedAt).toLocaleTimeString()}
            </span>
          </div>

          <div className="xy-mcp-diag-grid">
            {rows.map((row) => (
              <div key={row.id} className="xy-mcp-diag-item">
                {row.ok ? (
                  <CheckCircle2 className="size-3.5 shrink-0 mt-0.5 text-xy-success" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="size-3.5 shrink-0 mt-0.5 text-xy-warning" aria-hidden="true" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-xy-text">{row.label}</div>
                  <div className="text-[11.5px] text-xy-text-muted leading-snug">{row.detail}</div>
                </div>
              </div>
            ))}
          </div>

          {checkResult.tools.length > 0 ? (
            <div className="pt-1">
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={() => setShowTools((prev) => !prev)}
                aria-expanded={showTools}
              >
                <Wrench className="size-3.5" aria-hidden="true" />
                <span>查看开放给外部 AI 的 {checkResult.tools.length} 项能力</span>
                {showTools ? (
                  <ChevronUp className="size-3.5" aria-hidden="true" />
                ) : (
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                )}
              </Button>
              {showTools ? (
                <div className="xy-mcp-tool-list mt-2">
                  {checkResult.tools.map((tool) => (
                    <div key={tool.name} className="xy-mcp-tool-pill" title={tool.description}>
                      <span className="font-mono text-xy-text truncate">{tool.name}</span>
                      <span className={`xy-mcp-badge ${tool.readOnly ? "" : "is-accent"}`}>
                        {tool.readOnly ? "只读" : "可写入"}
                      </span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
