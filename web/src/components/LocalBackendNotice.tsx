import { cn } from "@/design/cn";
import { Icon } from "../design/icons";
import type { LocalBackendStatus } from "../platform/localBackendStatus";
import { NOTICE_BANNER } from "./shared/surfaces";
import { Button } from "./ui/button";

export function LocalBackendNotice({ status, onRetry }: { status: LocalBackendStatus | null; onRetry: () => void }) {
  if (!status || status === "ready") return null;
  const starting = status === "starting";
  return (
    <div
      className={cn(
        "xy-local-backend-notice text-[length:var(--xy-text-sm)] [&_svg]:shrink-0 [&_svg]:text-xy-accent",
        NOTICE_BANNER,
      )}
      data-state={status}
    >
      <Icon name={starting ? "refresh" : "warning"} size={18} aria-hidden="true" />
      <p role="status" className="m-0 flex-1 leading-normal">
        {starting ? "正在启动本机排盘引擎…" : "本机排盘服务暂未就绪，部分高级技法暂时无法计算；已填写的生辰资料不受影响。"}
      </p>
      {!starting && (
        <Button variant="outline" size="sm" type="button" className="min-h-(--xy-touch)" onClick={onRetry}>
          重新启动
        </Button>
      )}
    </div>
  );
}
