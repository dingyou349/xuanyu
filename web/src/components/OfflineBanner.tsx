import { useEffect, useState } from "react";
import { WifiOff } from "lucide-react";
import { cn } from "@/design/cn";
import { NOTICE_BANNER } from "./shared/surfaces";

export const OFFLINE_BANNER_MESSAGE =
  "当前处于离线状态，本地排盘可用，云端同步与灵枢问策待联网后恢复";

function readIsOffline(): boolean {
  return typeof navigator !== "undefined" && navigator.onLine === false;
}

export function OfflineBanner() {
  const [offline, setOffline] = useState<boolean>(() => readIsOffline());

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sync = () => setOffline(readIsOffline());
    const handleOffline = () => setOffline(true);
    const handleOnline = () => setOffline(false);

    sync();
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  if (!offline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="offline-banner"
      className={cn(
        NOTICE_BANNER,
        "border-l-[3px] border-l-(--xy-warning) text-[length:var(--xy-text-sm)]",
      )}
    >
      <WifiOff size={16} className="shrink-0 text-(--xy-warning)" aria-hidden="true" />
      <p className="m-0 flex-1 min-w-0 leading-normal text-xy-text-secondary">
        {OFFLINE_BANNER_MESSAGE}
      </p>
    </div>
  );
}
