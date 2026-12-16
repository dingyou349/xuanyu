import type { ReactNode } from "react";

export interface LidianSectionHeadProps {
  id: string;
  title: string;
  lead: string;
  summary: ReactNode;
}

export function LidianSectionHead({
  id,
  title,
  lead,
  summary,
}: LidianSectionHeadProps) {
  return (
    <header className="xy-lidian-codex-head">
      <div className="xy-lidian-codex-head-copy">
        <h2 id={id} className="xy-lidian-codex-heading xy-lidian-anchor-target">
          {title}
        </h2>
        <p className="xy-lidian-codex-lead">{lead}</p>
      </div>
      <span className="xy-lidian-codex-summary xy-telemetry-num">{summary}</span>
    </header>
  );
}
