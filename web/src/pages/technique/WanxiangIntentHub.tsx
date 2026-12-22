import { useId } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Icon } from "../../design/icons";
import { WANXIANG_INTENT_CARDS, type IntentAction } from "./wanxiangPlainGuide";

export interface WanxiangIntentHubProps {
  onSelectTarget: (menu: string, subtab?: string, view?: string) => void;
  onQuickCast: () => void;
  onOpenAi: () => void;
  onBrowseLibrary: () => void;
  intentQuery?: string;
  onIntentQueryChange?: (query: string) => void;
}

export function WanxiangIntentHub({
  onSelectTarget,
  onQuickCast,
  onOpenAi,
  onBrowseLibrary,
  intentQuery = "",
  onIntentQueryChange,
}: WanxiangIntentHubProps) {
  const headingId = useId();

  function trigger(action: IntentAction) {
    if (action.page === "ai") {
      onOpenAi();
      return;
    }
    if (action.quickCast) {
      onQuickCast();
      return;
    }
    if (action.menuId) {
      onSelectTarget(action.menuId, action.subtabId);
    }
  }

  return (
    <section className="xy-wx-intent-hub" aria-labelledby={headingId}>
      <header className="xy-wx-intent-head">
        <div className="xy-wx-intent-head-copy">
          <h2 id={headingId} className="xy-wx-intent-heading">
            择象启盘
          </h2>
          <p className="xy-wx-intent-lead">
            按当下最想看的事直接进盘，不必先记术数名词
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          type="button"
          motionPreset="none"
          className="xy-wx-browse-btn h-8 min-h-8 shrink-0 gap-1.5 rounded-sm border-0 bg-transparent px-2.5 font-display text-[13px] font-medium tracking-[0.06em] text-xy-text-secondary shadow-none hover:border-transparent hover:bg-xy-accent-soft hover:text-xy-accent max-md:h-11 max-md:min-h-11"
          onClick={onBrowseLibrary}
        >
          <span>浏览全部技法</span>
          <Icon name="down" size={14} />
        </Button>
      </header>

      {onIntentQueryChange && (
        <div className="xy-wx-intent-search-row">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-xy-text-muted"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={intentQuery}
              onChange={(e) => onIntentQueryChange(e.target.value)}
              placeholder="一句话找技法，如：桃花、跳槽、搬家、测一件事、紫微…"
              aria-label="一句话找排盘技法"
              className="xy-wx-intent-search-input pl-9"
            />
          </div>
        </div>
      )}

      {!intentQuery.trim() && (
        <div className="xy-wx-intent-grid">
        {WANXIANG_INTENT_CARDS.map((card, index) => (
          <article
            key={card.id}
            className="xy-ios-glass-card xy-wx-intent-card"
            data-intent={card.id}
            data-featured={index === 0 ? "true" : undefined}
          >
            <div className="xy-wx-intent-body">
              <div className="xy-wx-intent-card-top">
                <span className="xy-wx-intent-index">
                  <span className="xy-wx-intent-badge">{card.badge}</span>
                </span>
                <span className="xy-wx-intent-icon" aria-hidden="true">
                  <Icon name={card.icon} size={18} />
                </span>
              </div>

              <div className="xy-wx-intent-card-copy">
                <h3 className="xy-wx-intent-title">{card.title}</h3>
                <p className="xy-wx-intent-sub">{card.subtitle}</p>
              </div>
            </div>

            <div className="xy-wx-intent-actions">
              <Button
                variant="ghost"
                type="button"
                motionPreset="none"
                className="xy-wx-intent-main h-auto min-h-[38px] w-full justify-between gap-2.5 rounded-none border-0 border-t border-xy-hairline bg-transparent px-0 pt-[11px] pb-1 text-left font-display text-[15px] font-semibold tracking-[0.05em] text-xy-text shadow-none hover:border-[color-mix(in_srgb,var(--xy-accent)_44%,var(--xy-hairline))] hover:bg-transparent hover:text-xy-accent max-md:min-h-11"
                onClick={() => trigger(card.primary)}
              >
                <span className="xy-wx-intent-main-label">{card.primary.label}</span>
                <Icon name="arrowRight" size={15} className="xy-wx-intent-arrow" />
              </Button>
            </div>
          </article>
        ))}
        </div>
      )}
    </section>
  );
}
