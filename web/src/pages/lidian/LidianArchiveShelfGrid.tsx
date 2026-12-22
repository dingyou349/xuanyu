import { Button } from "@/components/ui/button";
import { Icon, type IconName } from "../../design/icons";
import type { LidianTab } from "./lidianTabs";

export interface LidianArchiveShelfItem {
  tab: LidianTab;
  shelf: string;
  title: string;
  description: string;
  metric: string;
  icon: IconName;
}

export interface LidianArchiveShelfGridProps {
  entries: readonly LidianArchiveShelfItem[];
  onOpen: (tab: LidianTab) => void;
}

export function LidianArchiveShelfGrid({ entries, onOpen }: LidianArchiveShelfGridProps) {
  return (
    <section
      id="xy-lidian-entries-section"
      className="xy-lidian-shelf-panel"
      aria-labelledby="xy-lidian-entries"
    >
      <div className="xy-lidian-shelf-head">
        <h3 id="xy-lidian-entries">典藏专题馆</h3>
        <p>六卷离线典藏，一键进入古籍、史志、星盘与穹顶</p>
      </div>
      <div className="xy-lidian-shelf-grid">
        {entries.map((entry) => (
          <article key={entry.tab} data-slot="card" className="xy-lidian-shelf-card">
            <Button
              unstyled
              type="button"
              className="xy-lidian-entry xy-lidian-shelf-btn"
              onClick={() => onOpen(entry.tab)}
            >
              <span className="xy-lidian-shelf-top">
                <span className="xy-lidian-shelf-icon" aria-hidden="true">
                  <Icon name={entry.icon} size={16} />
                </span>
                <span className="xy-lidian-shelf-k">{entry.shelf}</span>
                <Icon name="arrowRight" size={13} className="xy-lidian-shelf-arrow" />
              </span>
              <strong className="xy-lidian-shelf-title">{entry.title}</strong>
              <span className="xy-lidian-shelf-desc">{entry.description}</span>
              <span className="xy-lidian-shelf-metric xy-telemetry-num">{entry.metric}</span>
            </Button>
          </article>
        ))}
      </div>
    </section>
  );
}
