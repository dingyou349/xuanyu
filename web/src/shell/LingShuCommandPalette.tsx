import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Dialog, DialogOverlay, DialogPopup, DialogPortal, DialogTitle } from "@/components/ui/dialog";
import { SearchField } from "@/components/ui/search-field";
import { RESPONSIVE_QUERIES } from "../design/breakpoints";
import { Icon } from "../design/icons";
import { consumeSharedElementZoom } from "../design/sharedElementMorph";
import { haptic } from "../mobile/mobileHaptics";
import type { QuantifiedView } from "../design/techniqueMenu";
import { getStoredProfiles } from "../profile/profileManager";
import { loadRecentTechniqueVisits } from "../routes/recentTechniques";
import { useBodyScrollLock } from "../hooks/useBodyScrollLock";
import { useDefaultStudioViewMode } from "../hooks/useStudioPreferences";
import type { CoreTermEntry } from "../../../shared/glossary/coreTerms";
import {
  SCOPE_OPTIONS,
  buildEmptyViewItems,
  buildPaletteCatalog,
  matchesCommand,
  type CommandCategory,
  type LingShuCommandPaletteProps,
  type PaletteItem,
} from "./commandPaletteCatalog";
import { CommandPaletteResults } from "./CommandPaletteResults";
import "./command-palette.css";

export { FLAGSHIP_TECHNIQUES, type CommandCategory, type LingShuCommandPaletteProps } from "./commandPaletteCatalog";

/**
 * 灵枢指令盘 (Global ⌘K / Ctrl+K Command Palette)
 */
export function LingShuCommandPalette({
  open,
  onClose,
  activeProfileId,
  currentPage,
  currentMenuId,
  currentSubtabId,
  showChineseMeta = true,
  shortcuts = [],
  onToggleShortcut,
  activeAppearance,
  onSelectTechnique,
  onOpenTarget,
  onSelectProfile,
  onNavigatePage,
  onSelectAppearance,
  onQuickCastQimen,
  onOpenTools,
  onNewChart,
  onOpenTechniquePicker,
}: LingShuCommandPaletteProps) {
  const [visited, setVisited] = useState(open);
  if (open && !visited) setVisited(true);
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<CommandCategory>("all");
  const [activeIndex, setActiveIndex] = useState(0);
  const [pinnedTerm, setPinnedTerm] = useState<CoreTermEntry | null>(null);
  useBodyScrollLock(open);
  const { defaultViewMode, setDefaultViewModeAll } = useDefaultStudioViewMode();
  const navPlatform =
    typeof navigator !== "undefined"
      ? ((navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ||
          navigator.platform ||
          navigator.userAgent ||
          "")
      : "";
  const isApplePlatform = /Mac|iPhone|iPad|iPod/i.test(navPlatform);
  const commandShortcutLabel = isApplePlatform ? "⌘K" : "Ctrl K";
  const popupRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  const profiles = useMemo(() => (open ? getStoredProfiles() : []), [open]);
  const recentVisits = useMemo(() => (open ? loadRecentTechniqueVisits() : []), [open]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setScope("all");
    setActiveIndex(0);
    setPinnedTerm(null);
    let anim: Animation | null = null;
    const rafId = window.requestAnimationFrame(() => {
      anim = consumeSharedElementZoom(popupRef.current, ".xy-cmd-dialog", 280);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      anim?.cancel();
    };
  }, [open]);

  const execute = useCallback(
    (fn: () => void) => {
      haptic("selection");
      onClose();
      fn();
    },
    [onClose],
  );

  const launchTechnique = useCallback(
    (menuId: string, subtabId?: string, kind?: string, page?: string, view?: QuantifiedView) => {
      if (page) {
        onNavigatePage(page);
        return;
      }
      if (onOpenTarget && (view || menuId === "calendar" || !kind)) {
        onOpenTarget(menuId, subtabId, view);
        return;
      }
      if (kind) {
        onSelectTechnique(kind, menuId, subtabId, view);
      } else {
        onOpenTarget?.(menuId, subtabId, view);
      }
    },
    [onNavigatePage, onOpenTarget, onSelectTechnique],
  );

  const catalog = useMemo(
    () =>
      buildPaletteCatalog({
        profiles,
        activeProfileId,
        currentPage,
        currentMenuId,
        currentSubtabId,
        showChineseMeta,
        shortcuts,
        onToggleShortcut,
        activeAppearance,
        query,
        commandShortcutLabel,
        isApplePlatform,
        defaultViewMode,
        setDefaultViewModeAll,
        setPinnedTerm,
        execute,
        launchTechnique,
        onSelectProfile,
        onNavigatePage,
        onSelectAppearance,
        onQuickCastQimen,
        onOpenTools,
        onNewChart,
        onOpenTechniquePicker,
      }),
    [
      profiles,
      activeProfileId,
      currentPage,
      currentMenuId,
      currentSubtabId,
      showChineseMeta,
      shortcuts,
      onToggleShortcut,
      activeAppearance,
      query,
      commandShortcutLabel,
      isApplePlatform,
      defaultViewMode,
      setDefaultViewModeAll,
      execute,
      launchTechnique,
      onSelectProfile,
      onNavigatePage,
      onSelectAppearance,
      onQuickCastQimen,
      onOpenTools,
      onNewChart,
      onOpenTechniquePicker,
    ],
  );

  const emptyViewItems = useMemo(
    () =>
      query.trim()
        ? []
        : buildEmptyViewItems({
            scope,
            catalog,
            recentVisits,
            shortcuts,
            onToggleShortcut,
            execute,
            launchTechnique,
          }),
    [query, scope, catalog, recentVisits, shortcuts, onToggleShortcut, execute, launchTechnique],
  );

  const isGlossaryPrefix = /^\s*[?？]/.test(query);

  const visibleItems = useMemo(() => {
    const rawNeedle = query.trim();
    if (!rawNeedle) return emptyViewItems;
    if (isGlossaryPrefix) {
      return catalog.filter((item) => item.category === "glossary");
    }
    const scored: { item: PaletteItem; score: number }[] = [];
    for (const item of catalog) {
      if (scope !== "all" && item.category !== scope) continue;
      const score = matchesCommand(item, rawNeedle);
      if (score > 0) scored.push({ item, score });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.item);
  }, [query, scope, catalog, emptyViewItems, isGlossaryPrefix]);

  const grouped = useMemo(() => {
    const map = new Map<string, { section: string; items: { item: PaletteItem; index: number }[] }>();
    visibleItems.forEach((item, index) => {
      const existing = map.get(item.section);
      if (existing) existing.items.push({ item, index });
      else map.set(item.section, { section: item.section, items: [{ item, index }] });
    });
    return Array.from(map.values());
  }, [visibleItems]);

  useEffect(() => {
    setActiveIndex((prev) => {
      if (visibleItems.length === 0) return 0;
      return Math.min(prev, visibleItems.length - 1);
    });
  }, [visibleItems.length]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(`[data-cmd-index="${activeIndex}"]`);
    activeEl?.scrollIntoView?.({ block: "nearest" });
  }, [open, activeIndex]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (!visibleItems.length) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % visibleItems.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + visibleItems.length) % visibleItems.length);
    } else if (event.key === "Home") {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setActiveIndex(visibleItems.length - 1);
    } else if (event.key === "Enter") {
      event.preventDefault();
      visibleItems[activeIndex]?.run();
    }
  };

  if (!visited && !open) return null;

  const activeItem = visibleItems[activeIndex];
  const activeOptionId = activeItem ? `${listboxId}-opt-${activeIndex}` : undefined;
  const displayedGlossary = activeItem?.glossaryEntry ?? pinnedTerm;

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => { if (!nextOpen) onClose(); }}>
      <DialogPortal>
        <DialogOverlay className="xy-cmd-overlay" />
        <DialogPopup
          ref={popupRef}
          role="dialog"
          aria-modal="true"
          tabIndex={-1}
          data-liquid-glass="floating"
          data-xy-motion="command-palette"
          className="xy-cmd-dialog"
          initialFocus={(interaction) => {
            const isPhone =
              typeof window !== "undefined" &&
              typeof window.matchMedia === "function" &&
              window.matchMedia(RESPONSIVE_QUERIES.workbenchPhone).matches;
            return interaction === "touch" || isPhone ? popupRef.current : inputRef.current;
          }}
          onKeyDown={handleKeyDown}
        >
          <DialogTitle className="xy-sr-only">灵枢指令盘</DialogTitle>
          <div className="xy-cmd-header">
            <SearchField
              variant="bare"
              size="md"
              inputRef={inputRef}
              leadingIcon={<Icon name="search" size={19} className="xy-cmd-search-icon" />}
              inputClassName="xy-cmd-input"
              clearLabel="清空搜索"
              role="combobox"
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls={listboxId}
              aria-activedescendant={activeOptionId}
              aria-label="搜索技法、生辰档案、术语或快捷指令"
              placeholder="搜技法、档案、指令或 ?术语…"
              value={query}
              onValueChange={(nextValue) => {
                setQuery(nextValue);
                setActiveIndex(0);
                setPinnedTerm(null);
              }}
              onClear={() => {
                setActiveIndex(0);
                setPinnedTerm(null);
              }}
            />
            <button
              type="button"
              className="xy-cmd-close-btn"
              aria-label="关闭指令盘"
              title="关闭 (Esc)"
              onClick={onClose}
            >
              <Icon name="close" size={16} />
            </button>
          </div>

          <div className="xy-cmd-scopes" role="group" aria-label="指令分类筛选">
            {SCOPE_OPTIONS.map((option) => {
              const pressed = scope === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  className="xy-cmd-scope-pill"
                  aria-pressed={pressed}
                  onClick={() => {
                    haptic("selection");
                    setScope(option.id);
                    setActiveIndex(0);
                    if (typeof window === "undefined" || !window.matchMedia(RESPONSIVE_QUERIES.workbenchPhone).matches) {
                      inputRef.current?.focus();
                    }
                  }}
                >
                  <span>{option.label}</span>
                </button>
              );
            })}
          </div>

          <CommandPaletteResults
            listRef={listRef}
            listboxId={listboxId}
            grouped={grouped}
            activeIndex={activeIndex}
            query={query}
            isGlossaryPrefix={isGlossaryPrefix}
            displayedGlossary={displayedGlossary}
            onHoverIndex={setActiveIndex}
            onToggleShortcut={onToggleShortcut}
          />

          <footer className="xy-cmd-footer">
            <div className="xy-cmd-hints" aria-hidden="true">
              <span className="xy-cmd-hint"><kbd className="xy-kbd">↑</kbd><kbd className="xy-kbd">↓</kbd><span>选择</span></span>
              <span className="xy-cmd-hint"><kbd className="xy-kbd">↵</kbd><span>执行</span></span>
              <span className="xy-cmd-hint"><kbd className="xy-kbd">?</kbd><span>查术语</span></span>
              <span className="xy-cmd-hint"><kbd className="xy-kbd">Esc</kbd><span>关闭</span></span>
            </div>
            <span className="xy-cmd-telemetry xy-telemetry-num">
              {visibleItems.length} 项可用 · 灵枢 {commandShortcutLabel}
            </span>
          </footer>
        </DialogPopup>
      </DialogPortal>
    </Dialog>
  );
}
