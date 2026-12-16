import type { KeyboardEvent } from "react";
import { cn } from "../../design/cn";
import { Icon } from "../../design/icons";
import type { TechniqueMenuItem, TechniqueSubtab } from "../../design/techniqueMenu";
import {
  menuPlainSummary,
  pickInlineSubtabs,
  shortcutKeyForMenu,
  subtabPreviewTooltip,
} from "./techniqueCatalogModel";
import "./technique-switcher-shared.css";
import "./technique-switcher-sheet.css";

export interface TechniqueGalleryCardProps {
  menu: TechniqueMenuItem;
  compact: boolean;
  isCurrent: boolean;
  currentSubtabId?: string;
  isExpanded: boolean;
  isPinned: boolean;
  detailRegionId: string;
  onSelectMenu: (menu: TechniqueMenuItem) => void;
  onSelectSubtab: (menu: TechniqueMenuItem, tab: TechniqueSubtab) => void;
  onExpandDetail: (menu: TechniqueMenuItem, trigger: HTMLElement | null, keyboard: boolean) => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  onMainKeyDown?: (event: KeyboardEvent<HTMLButtonElement>, menu: TechniqueMenuItem) => void;
}

/**
 * Apple App Store / Launchpad-grade technique card.
 * Desktop cards surface inline featured sub-technique capsules directly on the
 * card so 85%+ of switches take a single click; larger families keep a crisp
 * "+N 全部 ›" pill that opens the grouped sub-technique overlay.
 */
export function TechniqueGalleryCard({
  menu,
  compact,
  isCurrent,
  currentSubtabId,
  isExpanded,
  isPinned,
  detailRegionId,
  onSelectMenu,
  onSelectSubtab,
  onExpandDetail,
  onToggleShortcut,
  onMainKeyDown,
}: TechniqueGalleryCardProps) {
  const inline = pickInlineSubtabs(menu, isCurrent ? currentSubtabId : undefined);
  const count = inline.total;
  const opensChildren = compact && count > 0;
  const summary = menuPlainSummary(menu);
  const tooltipText = subtabPreviewTooltip(menu);
  const expandLabel = `${isExpanded ? "收起" : "展开"}「${menu.label}」的子技法`;

  return (
    <article
      className="xy-ts-card xy-picker-tile xy-technique-card"
      data-active={isCurrent || (!compact && isExpanded) || undefined}
      data-current={isCurrent || undefined}
      data-expanded={(!compact && isExpanded) || undefined}
      data-has-subtabs={count > 0 || undefined}
      title={tooltipText}
    >
      <div className="xy-ts-card-head">
        <button
          type="button"
          className="xy-ts-card-trigger xy-menu-item"
          aria-current={isCurrent ? "page" : undefined}
          aria-expanded={opensChildren ? isExpanded : undefined}
          aria-controls={opensChildren && isExpanded ? detailRegionId : undefined}
          data-picker-detail={opensChildren ? menu.id : undefined}
          onClick={(event) =>
            opensChildren ? onExpandDetail(menu, event.currentTarget, event.detail === 0) : onSelectMenu(menu)
          }
          onKeyDown={onMainKeyDown ? (event) => onMainKeyDown(event, menu) : undefined}
        >
          <span
            className={cn("xy-ts-icon-badge xy-technique-card-icon", compact && "is-compact", isCurrent && "is-active")}
            aria-hidden="true"
          >
            <Icon name={menu.icon} size={compact ? 16 : 17} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="xy-ts-card-title xy-menu-item-title">{menu.label}</span>
          </span>
          {opensChildren ? (
            <span className="xy-picker-mobile-subcount" aria-hidden="true">
              {count} 项
            </span>
          ) : null}
          {isCurrent && !opensChildren && compact ? (
            <span className="xy-ts-active-check" aria-hidden="true">
              <Icon name="check" size={12} />
            </span>
          ) : null}
          {compact ? <Icon name="chevron" size={14} className="shrink-0 text-xy-text-muted" aria-hidden="true" /> : null}
        </button>

        {!compact ? (
          <div className="xy-ts-card-actions">
            {onToggleShortcut ? (
              <button
                type="button"
                className="xy-ts-pin-btn xy-picker-pin-btn"
                aria-label={isPinned ? "已收藏常用" : "加入常用"}
                aria-pressed={isPinned}
                title={`${isPinned ? "从我的常用移除" : "收藏到我的常用"}「${menu.label}」`}
                onClick={(event) => {
                  event.stopPropagation();
                  onToggleShortcut(shortcutKeyForMenu(menu), menu.id);
                }}
              >
                <Icon name="star" size={13} fill={isPinned ? "currentColor" : "none"} />
              </button>
            ) : null}

            {count > 0 && inline.hiddenCount === 0 ? (
              <button
                type="button"
                className="xy-ts-count-pill xy-picker-toggle"
                data-picker-detail={menu.id}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? detailRegionId : undefined}
                aria-label={expandLabel}
                title="查看分组说明与全部子技法"
                onClick={(event) => onExpandDetail(menu, event.currentTarget, event.detail === 0)}
              >
                <span>{count} 项</span>
                <Icon name="chevron" size={11} aria-hidden="true" />
              </button>
            ) : count > 0 ? (
              <span className="xy-ts-count-pill pointer-events-none" aria-hidden="true">
                {count} 项
              </span>
            ) : isCurrent ? (
              <span className="xy-ts-active-check" aria-hidden="true">
                <Icon name="check" size={12} />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {summary ? <p className="xy-ts-card-summary">{summary}</p> : null}

      {!compact && inline.visible.length > 0 ? (
        <div className="xy-ts-subtabs-dock" role="group" aria-label={`${menu.label}快捷子技法`}>
          {inline.visible.map((tab) => {
            const tabCurrent = isCurrent && tab.id === currentSubtabId;
            return (
              <button
                key={tab.id}
                type="button"
                className="xy-ts-subtab-pill"
                aria-current={tabCurrent ? "page" : undefined}
                title={tab.plainGuide ?? tab.label}
                onClick={() => onSelectSubtab(menu, tab)}
              >
                {tab.label}
              </button>
            );
          })}
          {inline.hiddenCount > 0 ? (
            <button
              type="button"
              className="xy-ts-subtab-more xy-picker-toggle"
              data-picker-detail={menu.id}
              aria-expanded={isExpanded}
              aria-controls={isExpanded ? detailRegionId : undefined}
              aria-label={expandLabel}
              title={`展开查看「${menu.label}」全部 ${count} 个子技法`}
              onClick={(event) => onExpandDetail(menu, event.currentTarget, event.detail === 0)}
            >
              <span>+{inline.hiddenCount} 全部</span>
              <Icon name="chevron" size={11} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}
