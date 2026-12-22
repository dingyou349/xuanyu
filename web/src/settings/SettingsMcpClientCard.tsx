import { CheckCircle2, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { McpClientId, McpClientInspection } from "../platform/desktopMcpBridge";

interface SettingsMcpClientCardProps {
  client: McpClientInspection;
  anyBusy: boolean;
  busyKey: string | null;
  binaryReady: boolean;
  onInstall: (id: McpClientId) => void;
  onUninstall: (id: McpClientId) => void;
  onOpenDir: (id: McpClientId) => void;
}

function clientBadge(client: McpClientInspection): { label: string; tone: string } {
  if (!client.configValid) return { label: "配置异常", tone: "is-danger" };
  if (client.mcpRegistered && client.needsSync) return { label: "需同步更新", tone: "is-warn" };
  if (client.mcpRegistered) return { label: "已接入", tone: "is-ok" };
  if (client.detected) return { label: "已检测到", tone: "is-accent" };
  return { label: "未接入", tone: "" };
}

export function SettingsMcpClientCard({
  client,
  anyBusy,
  busyKey,
  binaryReady,
  onInstall,
  onUninstall,
  onOpenDir,
}: SettingsMcpClientCardProps) {
  const badge = clientBadge(client);
  const installKey = `install-${client.id}`;
  const uninstallKey = `uninstall-${client.id}`;
  const cardBusy = busyKey === installKey || busyKey === uninstallKey;

  return (
    <div
      className={`xy-mcp-client-card ${
        !client.configValid || client.needsSync
          ? "is-issue"
          : client.mcpRegistered
            ? "is-configured"
            : ""
      }`}
    >
      <div className="flex flex-col gap-2">
        <div className="xy-mcp-client-head">
          <h5 className="xy-mcp-client-title">{client.name}</h5>
          <span className={`xy-mcp-badge ${badge.tone}`}>
            {badge.tone === "is-ok" ? <CheckCircle2 className="size-3" aria-hidden="true" /> : null}
            <span>{badge.label}</span>
          </span>
        </div>

        <div className="xy-mcp-meta-list">
          <div>
            连接状态：
            {client.mcpRegistered
              ? `已配置${client.readOnlyEnabled ? " · 只读" : ""}${client.isolatedDataDir ? " · 独立库" : " · 共享库"}`
              : "尚未写入"}
          </div>
          <div>
            使用规范：
            {!client.supportsSkill
              ? "该客户端无需单独安装"
              : client.skillInstalled
                ? client.skillUpToDate
                  ? "已同步最新"
                  : "有新版本可更新"
                : "尚未安装"}
          </div>
          <div className="xy-mcp-path" title={client.configPath}>
            {client.configPath}
          </div>
          {client.issues.map((issue, idx) => (
            <div key={idx} className="text-[11.5px] text-xy-warning">
              · {issue}
            </div>
          ))}
        </div>
      </div>

      <div className="xy-mcp-client-actions">
        <Button
          type="button"
          variant={client.mcpRegistered && !client.needsSync ? "outline" : "secondary"}
          size="xs"
          disabled={anyBusy || !binaryReady || !client.configValid}
          onClick={() => onInstall(client.id)}
        >
          <span>
            {busyKey === installKey
              ? "处理中…"
              : client.mcpRegistered
                ? client.needsSync
                  ? "修复同步"
                  : "重新同步"
                : "一键配置"}
          </span>
        </Button>

        {client.mcpRegistered || client.skillInstalled ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={anyBusy || cardBusy}
            onClick={() => onUninstall(client.id)}
          >
            <span>{busyKey === uninstallKey ? "卸载中…" : "卸载"}</span>
          </Button>
        ) : null}

        {client.configExists ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            disabled={anyBusy}
            onClick={() => onOpenDir(client.id)}
            title="在文件管理器中定位该配置文件"
          >
            <FolderOpen className="size-3.5" aria-hidden="true" />
            <span>打开目录</span>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
