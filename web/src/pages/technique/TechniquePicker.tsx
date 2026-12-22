import {
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { BottomSheet } from "../../components/shared";
import { searchTechniqueTargets } from "../../components/technique-switcher";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import {
  TECHNIQUE_MENU,
  menuGroups,
  type MenuGroup,
  type QuantifiedView,
  type TechniqueMenuItem,
  type TechniqueSubtab,
} from "../../design/techniqueMenu";
import { menuById, techniqueShortcutTarget } from "../../design/workbench";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { usePhoneOverlayViewport } from "../../hooks/usePhoneOverlayViewport";
import { haptic } from "../../mobile/mobileHaptics";
import { loadRecentTechniqueVisits } from "../../routes/recentTechniques";
import { TechniquePickerGrid } from "./TechniquePickerGrid";
import { TechniquePickerHeader, type CategoryOption } from "./TechniquePickerHeader";
import {
  handlePickerDetailKeyDown,
  handlePickerResultKeyDown,
  handlePickerRootKeyDown,
  handlePickerSearchKeyDown,
  handlePickerTileKeyDown,
} from "./techniquePickerKeys";
import { useTechniquePickerMotion } from "./useTechniquePickerMotion";
import "./technique-picker.css";
import "./technique-picker-results.css";
import "./technique-picker-ios27.css";

export interface TechniquePickerProps {
  open: boolean;
  currentMenuId?: string;
  currentSubtabId?: string;
  shortcuts?: readonly string[];
  onClose: () => void;
  onSelect: (kind: string, menuId?: string, subtabId?: string, view?: QuantifiedView) => void;
  onOpenTarget?: (menuId: string, subtabId?: string, view?: QuantifiedView) => void;
  onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  onOpenCommandPalette?: () => void;
}

const GROUPS = menuGroups().map((group) => ({
  group,
  menus: TECHNIQUE_MENU.filter((menu) => menu.group === group),
}));

const CATEGORY_OPTIONS: readonly CategoryOption[] = [
  { group: null, menus: TECHNIQUE_MENU },
  ...GROUPS,
];

export function TechniquePicker(props: TechniquePickerProps) {
  const compact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const searchRef = useRef<HTMLInputElement>(null);
  const viewportStyle = usePhoneOverlayViewport(props.open && compact);

  return (
    <BottomSheet
      open={props.open}
      title="切换技法"
      hideHeader
      onClose={props.onClose}
      className="xy-technique-picker-overlay"
      style={compact ? viewportStyle : undefined}
      initialFocus={(interaction) => (compact || interaction === "touch" ? true : searchRef.current)}
    >
      <TechniquePickerContent {...props} compact={compact} searchRef={searchRef} />
    </BottomSheet>
  );
}

function TechniquePickerContent({
  open,
  currentMenuId,
  currentSubtabId,
  shortcuts,
  onClose,
  onSelect,
  onOpenTarget,
  onToggleShortcut,
  onOpenCommandPalette,
  compact,
  searchRef,
}: TechniquePickerProps & { compact: boolean; searchRef: RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MenuGroup | null>(null);
  const [activeSceneId, setActiveSceneId] = useState<string | null>(null);
  const [quickSection, setQuickSection] = useState<"favorites" | "recent">("favorites");
  const [detailId, setDetailId] = useState<string | null>(null);

  const detailRegionId = useId();
  const listRef = useRef<HTMLDivElement>(null);

  const needle = useDeferredValue(query).trim().toLowerCase();
  const hits = useMemo(() => searchTechniqueTargets(needle), [needle]);
  const showQuick = !needle && !group;

  const favorites = useMemo(
    () => (showQuick ? [...new Set(shortcuts)].flatMap((kind) => techniqueShortcutTarget(kind) ?? []) : []),
    [showQuick, shortcuts],
  );
  const recentVisits = useMemo(() => (open ? loadRecentTechniqueVisits() : []), [open]);
  const recent = useMemo(
    () =>
      showQuick
        ? recentVisits.flatMap(({ menuId, subtabId }) => {
            const menu = menuById(menuId);
            if (!menu) return [];
            const tab = menu.subtabs?.find((item) => item.id === subtabId);
            return [{ menu, tab, label: tab?.label ?? menu.label }];
          })
        : [],
    [showQuick, recentVisits],
  );

  const pinnedMenuIds = useMemo(() => {
    const ids = new Set<string>();
    for (const key of shortcuts ?? []) {
      const resolved = techniqueShortcutTarget(key);
      if (resolved && (!resolved.tab || key === resolved.menu.id || key === resolved.menu.kind)) {
        ids.add(resolved.menu.id);
      }
    }
    return ids;
  }, [shortcuts]);

  const showRecent = recent.length > 0 && (quickSection === "recent" || !favorites.length);
  const quickLabel = showRecent ? "最近打开" : "我的常用";
  const quickItems = showRecent ? recent : favorites;
  const detail = menuById(detailId);
  const mobileDetail = compact && Boolean(detail);
  const covered = mobileDetail
    ? { inert: true, "aria-hidden": true, "data-picker-browse-covered": "" }
    : undefined;

  const currentMenu = menuById(currentMenuId);
  const currentTab = currentMenu?.subtabs?.find((tab) => tab.id === currentSubtabId);
  const currentPath = [currentMenu?.label, currentTab?.label].filter(Boolean).join(" / ");

  const {
    detailSurface,
    detailHeading,
    detailTitle,
    backButton,
    motionLayer,
    backSwipe,
    stopMotion,
    showDetail,
    closeDetail,
  } = useTechniquePickerMotion({
    open,
    compact,
    detail,
    detailId,
    mobileDetail,
    listRef,
    setDetailId,
  });

  function go(menu: TechniqueMenuItem, tab?: TechniqueSubtab, view?: QuantifiedView) {
    haptic("selection");
    stopMotion();
    const kind = tab ? tab.kind : menu.kind;
    if (kind && !tab?.page) {
      if (view) onSelect(kind, menu.id, tab?.id, view);
      else onSelect(kind, menu.id, tab?.id);
    } else if (view) {
      onOpenTarget?.(menu.id, tab?.id, view);
    } else {
      onOpenTarget?.(menu.id, tab?.id);
    }
    onClose();
  }

  function selectGroup(option: MenuGroup | null) {
    haptic("selection");
    setGroup(option);
    stopMotion();
    setDetailId(null);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function toggleScene(sceneId: string) {
    haptic("selection");
    setActiveSceneId((prev) => (prev === sceneId ? null : sceneId));
    setDetailId(null);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function updateQuery(value: string) {
    stopMotion();
    setQuery(value);
    setDetailId(null);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function clearAllFilters() {
    updateQuery("");
    setActiveSceneId(null);
    setGroup(null);
    searchRef.current?.focus();
  }

  const handleRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) =>
    handlePickerRootKeyDown(event, {
      searchRef,
      detailId,
      query,
      needle,
      categoryOptions: CATEGORY_OPTIONS,
      closeDetail,
      updateQuery,
      selectGroup,
    });

  const handleSearchKeys = (event: KeyboardEvent<HTMLInputElement>) =>
    handlePickerSearchKeyDown(event, { needle, hits, listRef, onGo: go });

  const handleResultKeys = (event: KeyboardEvent<HTMLDivElement>) =>
    handlePickerResultKeyDown(event, searchRef);

  const handleTileKeyDown = (event: KeyboardEvent<HTMLButtonElement>, menu: TechniqueMenuItem) =>
    handlePickerTileKeyDown(event, menu, { compact, listRef, searchRef, showDetail, onToggleShortcut });

  const handleDetailKeys = (event: KeyboardEvent<HTMLElement>) =>
    handlePickerDetailKeyDown(event, closeDetail);

  const isApple = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const cmdLabel = isApple ? "⌘K" : "Ctrl+K";

  return (
    <div className="xy-picker-shell" onKeyDown={handleRootKeyDown}>
      <TechniquePickerHeader
        compact={compact}
        covered={covered}
        query={query}
        needle={needle}
        group={group}
        categoryOptions={CATEGORY_OPTIONS}
        currentPath={currentPath}
        pinnedCount={pinnedMenuIds.size}
        searchRef={searchRef}
        onUpdateQuery={updateQuery}
        onSearchKeyDown={handleSearchKeys}
        onSelectGroup={selectGroup}
        onClose={onClose}
      />

      <TechniquePickerGrid
        compact={compact}
        open={open}
        needle={needle}
        group={group}
        activeSceneId={activeSceneId}
        groups={GROUPS}
        hits={hits}
        currentMenu={currentMenu}
        currentSubtabId={currentSubtabId}
        detail={detail}
        detailId={detailId}
        detailRegionId={detailRegionId}
        mobileDetail={mobileDetail}
        covered={covered}
        pinnedMenuIds={pinnedMenuIds}
        quickLabel={quickLabel}
        quickItems={quickItems}
        hasFavorites={favorites.length > 0}
        hasRecent={recent.length > 0}
        showRecent={showRecent}
        showQuickAndScenes={showQuick}
        listRef={listRef}
        detailSurface={detailSurface}
        detailHeading={detailHeading}
        detailTitle={detailTitle}
        backButton={backButton}
        backSwipe={backSwipe}
        onSwitchQuickSection={setQuickSection}
        onToggleScene={toggleScene}
        onClearFilters={clearAllFilters}
        onSelectTarget={go}
        onExpandDetail={showDetail}
        onCloseDetail={closeDetail}
        onToggleShortcut={onToggleShortcut}
        onResultKeys={handleResultKeys}
        onTileKeyDown={handleTileKeyDown}
        onDetailKeys={handleDetailKeys}
      />

      {!compact ? (
        <footer className="xy-picker-kbd-bar" aria-label="快捷操作提示">
          <span className="xy-picker-kbd-item" aria-hidden="true">
            <kbd>↑↓←→</kbd> 导航
          </span>
          <span className="xy-picker-kbd-item" aria-hidden="true">
            <kbd>Enter</kbd> 进入
          </span>
          <span className="xy-picker-kbd-item" aria-hidden="true">
            <kbd>1–4</kbd> 分类
          </span>
          <span className="xy-picker-kbd-item" aria-hidden="true">
            <kbd>Space</kbd> 子技法
          </span>
          <span className="xy-picker-kbd-end">
            {onOpenCommandPalette ? (
              <button
                type="button"
                className="xy-picker-cmd-bridge"
                onClick={() => {
                  onClose();
                  onOpenCommandPalette();
                }}
              >
                <span>灵枢全局搜索</span>
                <kbd>{cmdLabel}</kbd>
              </button>
            ) : null}
            <span className="xy-picker-kbd-item" aria-hidden="true">
              <kbd>Esc</kbd> 关闭
            </span>
          </span>
        </footer>
      ) : null}

      <div ref={motionLayer} className="xy-picker-motion-layer" aria-hidden="true" />
    </div>
  );
}
