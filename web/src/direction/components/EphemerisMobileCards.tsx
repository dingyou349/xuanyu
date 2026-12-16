import type { ReactNode } from "react";
import { Compass } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";

export interface EphemerisMobileCardItem {
  key: string;
  datetime: string;
  primary: ReactNode;
  secondary?: ReactNode;
  badge?: ReactNode;
  onOpenChart?: (trigger: HTMLButtonElement) => void;
}

interface EphemerisMobileCardsProps {
  title: string;
  items: EphemerisMobileCardItem[];
  emptyText?: string;
}

/** iOS grouped inset list for mobile ephemeris events (eliminates horizontal clipping on 375–390px). */
export function EphemerisMobileCards({ title, items, emptyText = "所选区间暂无记录。" }: EphemerisMobileCardsProps) {
  return (
    <section className="ephemeris-mobile-card-section" aria-label={title}>
      <h4 className="ephemeris-mobile-card-heading">
        <span>{title}</span>
        <span className="ephemeris-mobile-card-count xy-telemetry-num">{items.length}</span>
      </h4>
      {items.length === 0 ? (
        <p className="ephemeris-mobile-card-empty">{emptyText}</p>
      ) : (
        <ul className="ephemeris-mobile-card-list">
          {items.map((item) => (
            <li key={item.key} className="ephemeris-mobile-card-row">
              <div className="ephemeris-mobile-card-main">
                <div className="ephemeris-mobile-card-top">
                  <span className="ephemeris-mobile-card-primary">{item.primary}</span>
                  {item.badge ? <span className="ephemeris-mobile-card-badge">{item.badge}</span> : null}
                </div>
                <div className="ephemeris-mobile-card-meta">
                  <time className="ephemeris-mobile-card-time xy-telemetry-num">{item.datetime}</time>
                  {item.secondary ? (
                    <span className="ephemeris-mobile-card-secondary xy-telemetry-num">{item.secondary}</span>
                  ) : null}
                </div>
              </div>
              {item.onOpenChart ? (
                <ShadcnButton
                  variant="pill"
                  size="compact"
                  type="button"
                  className="ephemeris-mobile-card-action"
                  aria-label={`查看 ${item.datetime} 的天象盘`}
                  onClick={(e) => item.onOpenChart?.(e.currentTarget)}
                >
                  <Compass size={14} aria-hidden="true" />
                  <span>天象盘</span>
                </ShadcnButton>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
