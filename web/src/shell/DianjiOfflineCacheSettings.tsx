import { useId } from "react";
import { DianjiOfflineManagementPanel } from "../dianji/DianjiOfflineManagementPanel";

export function DianjiOfflineCacheSettings() {
  const headingId = useId();
  return (
    <section className="grid min-w-0 gap-2.5" aria-labelledby={headingId} data-testid="settings-dianji-offline-section">
      <div className="flex flex-col gap-0.5">
        <h3 id={headingId} className="xy-field-label m-0">典籍与云典离线缓存</h3>
        <p className="m-0 text-[length:var(--xy-text-xs)] leading-normal text-xy-text-secondary">
          186 部古籍全库与你的云典支持空闲自动后台缓存与发版静默更新，断网亦可随时研读与全文检索。
        </p>
      </div>
      <DianjiOfflineManagementPanel compact />
    </section>
  );
}
