import { Fragment, useId } from "react";
import { Button } from "@/components/ui/button";
import { Icon } from "../../design/icons";
import { WANXIANG_INTENT_CARDS, type IntentAction } from "./wanxiangPlainGuide";

export interface WanxiangIntentHubProps {
  onSelectTarget: (menu: string, subtab?: string, view?: string) => void;
  onQuickCast: () => void;
  onOpenAi: () => void;
  onBrowseLibrary: () => void;
}

export function WanxiangIntentHub({
  onSelectTarget,
  onQuickCast,
  onOpenAi,
  onBrowseLibrary,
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
            择一方向，即刻入局推演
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

      <div className="xy-wx-intent-grid">
        {WANXIANG_INTENT_CARDS.map((card, index) => (
          <article
            key={card.id}
            className="xy-wx-intent-card"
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
              <div className="xy-wx-intent-alts">
                {card.alternatives.map((alt, altIndex) => (
                  <Fragment key={alt.label}>
                    {altIndex > 0 && (
                      <span className="xy-wx-intent-alt-sep" aria-hidden="true">·</span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      type="button"
                      motionPreset="none"
                      className="xy-wx-intent-alt h-auto min-h-[26px] justify-start rounded-(--xy-radius-codex) border-0 bg-transparent px-0 py-0.5 text-[12.5px] font-normal tracking-[0.02em] text-xy-text-muted shadow-none hover:border-transparent hover:bg-transparent hover:text-xy-accent hover:underline hover:underline-offset-4 max-md:min-h-11 max-md:min-w-11 max-md:justify-center max-md:px-2 max-md:py-1.5"
                      onClick={() => trigger(alt)}
                    >
                      {alt.label}
                    </Button>
                  </Fragment>
                ))}
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
