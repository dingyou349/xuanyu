import type { FeatureStatus, SiteCopy } from "../content/types";

export function StatusBadge({ status, copy }: { status: FeatureStatus; copy: SiteCopy }) {
  return (
    <span className={`status-badge status-badge--${status}`}>
      <span className="status-badge__dot" aria-hidden="true" />
      <span>{copy.status[status]}</span>
    </span>
  );
}
