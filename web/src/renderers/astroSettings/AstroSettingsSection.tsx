import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export function AstroSettingsSection({
  title, summary, count, compact = false, defaultOpen = !compact, children,
}: {
  title: ReactNode;
  summary?: ReactNode;
  count?: string;
  compact?: boolean;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  return <Collapsible key={compact ? "phone" : "desktop"} className="sidebar-accordion-group xy-workbench-section" defaultOpen={defaultOpen}>
    <CollapsibleTrigger className="accordion-summary">
      <span className="summary-left-group">
        <span className="summary-text">{title}</span>
        {compact && summary ? <span className="summary-current">{summary}</span> : null}
      </span>
      {count && <span className="astro-settings-count">{count}</span>}
      <ChevronDown className="summary-icon" aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <div className="accordion-content">{children}</div>
    </CollapsibleContent>
  </Collapsible>;
}
