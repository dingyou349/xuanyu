import type { KeyboardEvent } from "react";
import { cn } from "../../design/cn";
import { Icon } from "../../design/icons";
import type { TechniqueMenuItem, TechniqueSubtab } from "../../design/techniqueMenu";
import { prefetchTechniqueWorkspace } from "../../routes/routePrefetch";
import {
  menuPlainSummary,
  pickInlineSubtabs,
  shortcutKeyForMenu,
  subtabPreviewTooltip,
} from "./techniqueCatalogModel";
import "./technique-switcher-shared.css";
import "./technique-switcher-sheet.css";

export type TechniqueIconTone = "blue" | "rose" | "green" | "purple" | "amber" | "indigo" | "teal";

export function iconToneForMenu(menu: TechniqueMenuItem): TechniqueIconTone {
  switch (menu.id) {
    case "relativechart":
      return "rose";
    case "auxchart":
    case "guolao":
    case "tarot":
    case "planetarium":
      return "purple";
    case "calendar":
    case "zeri":
      return "amber";
    case "aianalysis":
    case "astrochart3D":
      return "indigo";
    case "fengshui":
    case "cntradition":
    case "xuanshi":
    case "dianji":
    case "verify":
    case "astrodata":
      return "teal";
    default:
      if (menu.group === "卜") return "green";
      if (menu.group === "工具") return "indigo";
      return "blue";
  }
}

export interface TechniqueGalleryCardProps {
  menu: TechniqueMenuItem;
  compact: boolean;
  isCurrent: boolean;
  currentSubtabId?: string;
  isExpanded: boolean;
  isPinned: boolean;
  detailRegionId: string;
  onSelectMenu: (menu: TechniqueMenuItem) => void;
  onSelectSubtab?: (menu: TechniqueMenuItem, tab: TechniqueSubtab) => void;
  onExpandDetail: (menu: TechniqueMenuItem, trigger: HTMLElement | null, keyboard: boolean) => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  onMainKeyDown?: (event: KeyboardEvent<HTMLButtonElement>, menu: TechniqueMenuItem) => void;
}

/**
 * iOS 27 App Library / Spotlight technique card.
 * Keeps uniform card height across standalone and multi-subtab families;
 * families display a crisp "N 项 ›" pill and open the concentric grouped sheet on tap.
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
  onExpandDetail,
  onToggleShortcut,
  onMainKeyDown,
}: TechniqueGalleryCardProps) {
  const inline = pickInlineSubtabs(menu, isCurrent ? currentSubtabId : undefined);
  const count = inline.total;
  const opensChildren = count > 0;
  const activeSubtab = isCurrent && currentSubtabId
    ? menu.subtabs?.find((tab) => tab.id === currentSubtabId)
    : undefined;
  const summary = menuPlainSummary(menu);
  const tooltipText = subtabPreviewTooltip(menu);
  const expandLabel = `${isExpanded ? "收起" : "展开"}「${menu.label}」的子技法`;
  const iconTone = iconToneForMenu(menu);
  const warmTarget = (tab?: TechniqueSubtab) => {
    const resolvedTab = tab ?? menu.subtabs?.[0];
    const targetKind = resolvedTab?.kind ?? menu.kind;
    const targetVariant = resolvedTab?.variant ?? (targetKind === "zeri" ? resolvedTab?.id : undefined);
    prefetchTechniqueWorkspace(targetKind, targetVariant, menu.id);
  };

  return (
    <article
      className="xy-ios-glass-card xy-ts-card xy-picker-tile xy-technique-card"
      data-active={isCurrent || (!compact && isExpanded) || undefined}
      data-current={isCurrent || undefined}
      data-expanded={(!compact && isExpanded) || undefined}
      data-has-subtabs={count > 0 || undefined}
      data-icon-tone={iconTone}
      title={tooltipText}
      onPointerEnter={() => warmTarget()}
    >
      <div className="xy-ts-card-head">
        <button
          type="button"
          data-slot="card-trigger"
          className="xy-ts-card-trigger xy-menu-item"
          aria-current={isCurrent ? "page" : undefined}
          aria-expanded={compact && opensChildren ? isExpanded : undefined}
          aria-controls={compact && opensChildren && isExpanded ? detailRegionId : undefined}
          data-picker-detail={compact && opensChildren ? menu.id : undefined}
          onFocus={() => warmTarget()}
          onTouchStart={() => warmTarget()}
          onMouseDown={(event) => {
            if (event.button === 0) event.preventDefault();
          }}
          onClick={(event) =>
            opensChildren ? onExpandDetail(menu, event.currentTarget, event.detail === 0) : onSelectMenu(menu)
          }
          onKeyDown={onMainKeyDown ? (event) => onMainKeyDown(event, menu) : undefined}
        >
          <span
            className={cn("xy-ts-icon-badge xy-technique-card-icon", compact && "is-compact", isCurrent && "is-active")}
            data-icon-tone={iconTone}
            aria-hidden="true"
          >
            <Icon name={menu.icon} size={compact ? 17 : 18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="xy-ts-card-title xy-menu-item-title">{menu.label}</span>
          </span>
          {compact && opensChildren ? (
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

            {count > 0 ? (
              <button
                type="button"
                className="xy-ts-count-pill xy-picker-toggle"
                data-picker-detail={menu.id}
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? detailRegionId : undefined}
                aria-label={expandLabel}
                title={`展开查看「${menu.label}」全部 ${count} 个子技法`}
                onMouseDown={(event) => {
                  if (event.button === 0) event.preventDefault();
                }}
                onClick={(event) => onExpandDetail(menu, event.currentTarget, event.detail === 0)}
              >
                <span>{count} 项</span>
                <Icon name="chevron" size={11} aria-hidden="true" />
              </button>
            ) : isCurrent ? (
              <span className="xy-ts-active-check" aria-hidden="true">
                <Icon name="check" size={12} />
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {activeSubtab || summary ? (
        <div className="xy-ts-card-foot">
          {activeSubtab ? (
            <span className="xy-ts-active-subtab">{activeSubtab.label}</span>
          ) : null}
          {summary ? <p className="xy-ts-card-summary">{summary}</p> : null}
        </div>
      ) : null}
    </article>
  );
}
