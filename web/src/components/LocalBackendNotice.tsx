import { Icon } from "../design/icons";
import type { LocalBackendStatus } from "../platform/localBackendStatus";
import { Button } from "./ui/button";
import "./local-backend-notice.css";

export function LocalBackendNotice({ status, onRetry }: { status: LocalBackendStatus | null; onRetry: () => void }) {
  if (!status || status === "ready") return null;
  const starting = status === "starting";
  return (
    <div className="xy-local-backend-notice" data-state={status}>
      <Icon name={starting ? "refresh" : "warning"} size={18} aria-hidden="true" />
      <p role="status">{starting ? "正在连接本地计算服务…" : "本地计算服务未就绪。已填写的排盘资料仍可编辑。"}</p>
      {!starting && <Button variant="outline" size="sm" type="button" onClick={onRetry}>重新连接</Button>}
    </div>
  );
}
