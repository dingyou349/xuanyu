import type { KeyboardEvent, ReactNode, RefObject } from "react";
import { Button } from "@/components/ui/button";
import {
  TechniqueGalleryCard,
  TechniqueQuickStrip,
  TechniqueSubgroupSheet,
  iconToneForMenu,
  type QuickTechniqueItem,
  type SubgroupSheetItem,
  type TechniqueSearchHit,
  menuPlainSummary,
} from "../../components/technique-switcher";
import { cn } from "../../design/cn";
import { Icon } from "../../design/icons";
import {
  MENU_GROUP_META,
  techniqueSubtabSearchLabel,
  type MenuGroup,
  type QuantifiedView,
  type TechniqueMenuItem,
  type TechniqueSubtab,
} from "../../design/techniqueMenu";
import { WANXIANG_SCENE_FILTERS } from "./wanxiangPlainGuide";
import type { useTechniqueBackSwipe } from "./useTechniqueBackSwipe";
import { prefetchTechniqueWorkspace } from "../../routes/routePrefetch";

type BackSwipeHandlers = ReturnType<typeof useTechniqueBackSwipe>["handlers"];

export interface MenuSectionGroup {
  group: MenuGroup;
  menus: readonly TechniqueMenuItem[];
}

export interface TechniquePickerGridProps {
  compact: boolean;
  open: boolean;
  needle: string;
  group: MenuGroup | null;
  activeSceneId: string | null;
  groups: readonly MenuSectionGroup[];
  hits: readonly TechniqueSearchHit[];
  currentMenu?: TechniqueMenuItem;
  currentSubtabId?: string;
  detail?: TechniqueMenuItem;
  detailId: string | null;
  detailRegionId: string;
  mobileDetail: boolean;
  covered?: Record<string, unknown>;
  pinnedMenuIds: ReadonlySet<string>;
  quickLabel: string;
  quickItems: readonly QuickTechniqueItem[];
  hasFavorites: boolean;
  hasRecent: boolean;
  showRecent: boolean;
  showQuickAndScenes: boolean;
  listRef: RefObject<HTMLDivElement | null>;
  detailSurface: RefObject<HTMLElement | null>;
  detailHeading: RefObject<HTMLHeadingElement | null>;
  detailTitle: RefObject<HTMLSpanElement | null>;
  backButton: RefObject<HTMLButtonElement | null>;
  backSwipe: BackSwipeHandlers;
  onSwitchQuickSection: (section: "favorites" | "recent") => void;
  onToggleScene: (sceneId: string) => void;
  onClearFilters: () => void;
  onSelectTarget: (menu: TechniqueMenuItem, tab?: TechniqueSubtab, view?: QuantifiedView) => void;
  onExpandDetail: (menu: TechniqueMenuItem, trigger: HTMLElement | null, keyboard: boolean) => void;
  onCloseDetail: (keyboard: boolean) => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  onResultKeys: (event: KeyboardEvent<HTMLDivElement>) => void;
  onTileKeyDown: (event: KeyboardEvent<HTMLButtonElement>, menu: TechniqueMenuItem) => void;
  onDetailKeys: (event: KeyboardEvent<HTMLElement>) => void;
}

function highlightMatch(text: string, needle: string): ReactNode {
  if (!needle) return text;
  const idx = text.toLowerCase().indexOf(needle);
  if (idx < 0) return text;
  return (
    <>
      {text.slice(0, idx)}
      <mark className="xy-picker-hit-mark">{text.slice(idx, idx + needle.length)}</mark>
      {text.slice(idx + needle.length)}
    </>
  );
}

/**
 * Main browsing stage of the Launchpad Technique Switcher:
 * - Ranked Spotlight search results with match highlights
 * - QuickStrip (Pinned / Recent + 6 scene filters) + wide 3-column Bento catalog
 * - Desktop floating grouped sub-technique panel / Mobile iOS back-swipe drill-down
 */
export function TechniquePickerGrid({
  compact,
  open,
  needle,
  group,
  activeSceneId,
  groups,
  hits,
  currentMenu,
  currentSubtabId,
  detail,
  detailId,
  detailRegionId,
  mobileDetail,
  covered,
  pinnedMenuIds,
  quickLabel,
  quickItems,
  hasFavorites,
  hasRecent,
  showRecent,
  showQuickAndScenes,
  listRef,
  detailSurface,
  detailHeading,
  detailTitle,
  backButton,
  backSwipe,
  onSwitchQuickSection,
  onClearFilters,
  onSelectTarget,
  onExpandDetail,
  onCloseDetail,
  onToggleShortcut,
  onResultKeys,
  onTileKeyDown,
  onDetailKeys,
}: TechniquePickerGridProps) {
  const activeScene = activeSceneId
    ? WANXIANG_SCENE_FILTERS.find((scene) => scene.id === activeSceneId) ?? null
    : null;
  const sceneIdSet = activeScene ? new Set(activeScene.entryIds) : null;

  const visibleSections = groups
    .filter((section) => !group || section.group === group)
    .map((section) => ({
      ...section,
      menus: sceneIdSet
        ? section.menus.filter((menu) => sceneIdSet.has(menu.id))
        : section.menus,
    }))
    .filter((section) => section.menus.length > 0);

  const detailSheetItems: SubgroupSheetItem[] = (detail?.subtabs ?? []).map((tab) => ({
    value: tab.id,
    label: tab.label,
    group: tab.subGroup,
    plainGuide: tab.plainGuide,
  }));

  return (
    <div className="xy-picker-stage">
      <div ref={listRef} {...covered} className="xy-technique-picker-list xy-picker-list">
        {needle ? (
          <div className="xy-picker-results" onKeyDown={onResultKeys}>
            {hits.length ? (
              <>
                <p role="status" className="xy-picker-results-count">
                  找到 <strong>{hits.length}</strong> 项匹配
                </p>
                {hits.map(({ menu, tab, view, viewLabel }, index) => {
                  const baseLabel = tab ? techniqueSubtabSearchLabel(tab, needle) : menu.label;
                  const displayLabel = viewLabel ? `${baseLabel} · ${viewLabel}` : baseLabel;
                  const breadcrumb = tab
                    ? `${menu.group} / ${menu.label}`
                    : `${menu.group} · ${MENU_GROUP_META[menu.group].tagline}`;
                  const snippet = tab?.plainGuide ?? menuPlainSummary(menu);
                  const isCurrentHit =
                    menu.id === currentMenu?.id && (tab ? tab.id === currentSubtabId : !currentSubtabId);
                  const warmHit = () => {
                    const targetKind = tab?.kind ?? menu.kind;
                    const targetVariant = tab?.variant ?? (targetKind === "zeri" ? tab?.id : undefined);
                    prefetchTechniqueWorkspace(targetKind, targetVariant, menu.id);
                  };
                  return (
                    <button
                      key={`${menu.id}/${tab?.id ?? ""}/${view ?? ""}`}
                      data-picker-result
                      type="button"
                      aria-current={isCurrentHit ? "page" : undefined}
                      className="xy-picker-result xy-technique-card"
                      onPointerEnter={warmHit}
                      onFocus={warmHit}
                      onTouchStart={warmHit}
                      onClick={() => onSelectTarget(menu, tab, view)}
                    >
                      <span
                        className={cn("xy-ts-icon-badge is-compact xy-technique-card-icon", isCurrentHit && "is-active")}
                        data-icon-tone={iconToneForMenu(menu)}
                        aria-hidden="true"
                      >
                        <Icon name={menu.icon} size={16} />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="xy-picker-result-title">{highlightMatch(displayLabel, needle)}</span>
                        <span className="xy-picker-result-meta">
                          {breadcrumb}
                          {snippet ? ` · ${snippet}` : ""}
                        </span>
                      </span>
                      {index === 0 && !compact ? (
                        <kbd aria-hidden="true" className="xy-picker-kbd-inline">
                          回车
                        </kbd>
                      ) : null}
                      <Icon name="chevron" size={15} className="shrink-0 text-xy-text-muted" aria-hidden="true" />
                    </button>
                  );
                })}
              </>
            ) : (
              <div role="status" className="xy-picker-empty">
                <p className="m-0">未找到匹配的技法</p>
                <Button variant="outline" size="sm" type="button" onClick={onClearFilters}>
                  清除搜索
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="xy-picker-catalog">
            {showQuickAndScenes ? (
              <TechniqueQuickStrip
                compact={compact}
                quickLabel={quickLabel}
                quickItems={quickItems}
                hasFavorites={hasFavorites}
                hasRecent={hasRecent}
                showRecent={showRecent}
                currentMenuId={currentMenu?.id}
                currentSubtabId={currentSubtabId}
                onSwitchQuickSection={onSwitchQuickSection}
                onSelectQuick={(menu, tab) => onSelectTarget(menu, tab)}
              />
            ) : null}

            {visibleSections.length === 0 ? (
              <div role="status" className="xy-picker-empty">
                <p className="m-0">当前筛选条件下暂无对应技法</p>
                <Button variant="outline" size="sm" type="button" onClick={onClearFilters}>
                  查看全部技法
                </Button>
              </div>
            ) : (
              visibleSections.map(({ group: label, menus }) => {
                const meta = MENU_GROUP_META[label];
                return (
                  <section key={label} aria-label={label} className="xy-picker-section">
                    <header className="xy-picker-section-head">
                      <span className="xy-picker-section-bar" aria-hidden="true" />
                      <h3 className="xy-picker-section-title">{label}</h3>
                      <span className="xy-picker-section-tagline" aria-hidden="true">
                        {meta.tagline}
                      </span>
                      <span className="xy-picker-section-line" aria-hidden="true" />
                      <span className="xy-picker-section-count" aria-hidden="true">
                        {menus.length}
                      </span>
                    </header>

                    <div className="xy-picker-grid">
                      {menus.map((menu) => (
                        <TechniqueGalleryCard
                          key={menu.id}
                          menu={menu}
                          compact={compact}
                          isCurrent={menu.id === currentMenu?.id}
                          currentSubtabId={currentSubtabId}
                          isExpanded={menu.id === detailId}
                          isPinned={pinnedMenuIds.has(menu.id)}
                          detailRegionId={detailRegionId}
                          onSelectMenu={(target) => onSelectTarget(target)}
                          onSelectSubtab={(target, tab) => onSelectTarget(target, tab)}
                          onExpandDetail={onExpandDetail}
                          onToggleShortcut={onToggleShortcut}
                          onMainKeyDown={onTileKeyDown}
                        />
                      ))}
                    </div>
                  </section>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* Desktop Scrim + Floating Grouped Sub-Technique Sheet / Mobile Full Drill-Down */}
      {detail && !compact ? (
        <div
          className="xy-picker-drawer-scrim absolute inset-0 z-9 flex items-center justify-center p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) onCloseDetail(false);
          }}
        >
          <section
            ref={detailSurface}
            id={detailRegionId}
            aria-label={`${detail.label}的子技法`}
            className="xy-picker-drawer xy-picker-drawer-floating z-10"
            onKeyDown={onDetailKeys}
          >
            <div className="xy-picker-drawer-head">
              <span className="xy-ts-icon-badge is-active" data-icon-tone={iconToneForMenu(detail)} aria-hidden="true">
                <Icon name={detail.icon} size={17} />
              </span>
              <div className="min-w-0 flex-1">
                <h3 ref={detailHeading} tabIndex={-1} className="xy-picker-drawer-title">
                  <span ref={detailTitle} className="inline-block max-w-full" data-picker-shared-title>
                    {detail.label}
                  </span>
                </h3>
                <p className="xy-picker-drawer-sub">
                  {detail.group} · 共 {detail.subtabs?.length} 个子技法
                </p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                type="button"
                className="xy-picker-close-btn"
                aria-label="收起子技法面板"
                onClick={(event) => onCloseDetail(event.detail === 0)}
              >
                <Icon name="close" size={16} />
              </Button>
            </div>

            <TechniqueSubgroupSheet
              key={detail.id}
              items={detailSheetItems}
              currentValue={detail.id === currentMenu?.id ? currentSubtabId : undefined}
              twoColumn
              searchable={(detail.subtabs?.length ?? 0) >= 10}
              searchLabel={`筛选${detail.label}子技法`}
              itemClassName="xy-picker-subtab xy-technique-card-option"
              onSelect={(subId) => {
                const tab = detail.subtabs?.find((item) => item.id === subId);
                if (tab) onSelectTarget(detail, tab);
              }}
            />

            <div className="xy-picker-drawer-foot">
              <Button variant="outline" type="button" className="w-full justify-between" onClick={() => onSelectTarget(detail)}>
                <span>进入{detail.label}</span>
                <Icon name="arrowRight" size={15} />
              </Button>
            </div>
          </section>
        </div>
      ) : null}

      {detail && compact ? (
        <section
          ref={detailSurface}
          id={detailRegionId}
          aria-label={`${detail.label}的子技法`}
          className="xy-picker-drawer xy-picker-compact-detail absolute inset-0 z-10"
          onKeyDown={onDetailKeys}
          {...(mobileDetail && open ? backSwipe : undefined)}
        >
          <div className="xy-picker-drawer-head">
            <Button
              ref={backButton}
              type="button"
              variant="ghost"
              size="icon"
              aria-label="返回技法列表"
              className="text-xy-accent"
              data-picker-motion-fade
              onClick={(event) => onCloseDetail(event.detail === 0)}
            >
              <Icon name="arrowLeft" size={20} className="size-5" />
            </Button>
            <div className="min-w-0 flex-1">
              <h3 ref={detailHeading} tabIndex={-1} className="xy-picker-drawer-title">
                <span ref={detailTitle} className="inline-block max-w-full" data-picker-shared-title>
                  {detail.label}
                </span>
              </h3>
              <p data-picker-motion-fade className="xy-picker-drawer-sub">
                {detail.group} · {detail.subtabs?.length} 个子技法
              </p>
            </div>
          </div>

          <div key={detail.id} data-picker-motion-fade className="xy-picker-detail-scroll flex min-h-0 flex-1 flex-col">
            <TechniqueSubgroupSheet
              items={detailSheetItems}
              currentValue={detail.id === currentMenu?.id ? currentSubtabId : undefined}
              twoColumn={false}
              searchable={false}
              itemClassName="xy-picker-subtab xy-technique-card-option"
              onSelect={(subId) => {
                const tab = detail.subtabs?.find((item) => item.id === subId);
                if (tab) onSelectTarget(detail, tab);
              }}
            />
          </div>

          <div data-picker-motion-fade className="xy-picker-drawer-foot">
            <Button variant="outline" type="button" className="w-full justify-between" onClick={() => onSelectTarget(detail)}>
              <span>进入{detail.label}</span>
              <Icon name="arrowRight" size={15} />
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
