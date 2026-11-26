import { Button } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { useRef, type Ref } from "react";
import { XQSection } from "../../components/xq-ui";
import { Icon } from "../../design/icons";

export function RecentStudy({ recent, actionRef, onRecent, onHistory }: {
  recent?: { name: string; label: string; date?: string } | null;
  actionRef?: Ref<HTMLButtonElement>;
  onRecent: () => void;
  onHistory: () => void;
}) {
  const section = useRef<HTMLElement>(null);
  useHolographicMotion(section);

  return (
    <XQSection title="最近研习" ariaLabel="最近研习" className="xy-home-recent" sectionRef={section}
      action={<Button variant="ghost" size="sm" type="button" className="min-h-(--xy-touch)" onClick={onHistory}>
        命盘档案 <Icon name="chevron" size={12} />
      </Button>}>
      {recent ? (
        <div className="xy-holographic-slot">
          <Button variant="ghost" type="button" data-solid-glass="card" ref={actionRef}
            className="xy-home-recent-action xy-technique-card xy-holographic-card"
            aria-label={`继续上次排盘：${recent.name}`} onClick={onRecent}>
            <HolographicLayers />
            <span className="xy-technique-card-icon"><Icon name="chart" size={20} className="size-5" /></span>
            <span className="xy-home-recent-copy">
              <strong>{recent.name}</strong>
              <small>{recent.label}{recent.date ? ` · ${recent.date}` : ""}</small>
            </span>
            <span className="xy-home-recent-tag">继续 <Icon name="chevron" size={12} /></span>
          </Button>
        </div>
      ) : <p className="text-sm text-xy-text-muted">最近打开的命盘会显示在这里。</p>}
    </XQSection>
  );
}
