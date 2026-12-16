import type { KeyboardEvent, RefObject } from "react";
import {
  findSpatialCandidate,
  searchTechniqueTargets,
  shortcutKeyForMenu,
  type SpatialDirection,
} from "../../components/technique-switcher";
import type {
  MenuGroup,
  QuantifiedView,
  TechniqueMenuItem,
  TechniqueSubtab,
} from "../../design/techniqueMenu";
import type { CategoryOption } from "./TechniquePickerHeader";

const ARROW_TO_DIR: Record<string, SpatialDirection> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
};

type SearchHits = ReturnType<typeof searchTechniqueTargets>;

export function handlePickerRootKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  ctx: {
    searchRef: RefObject<HTMLInputElement | null>;
    detailId: string | null;
    query: string;
    needle: string;
    categoryOptions: readonly CategoryOption[];
    closeDetail: (keyboard: boolean) => void;
    updateQuery: (value: string) => void;
    selectGroup: (option: MenuGroup | null) => void;
  },
) {
  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
  const target = event.target as HTMLElement | null;
  const inSearch = target === ctx.searchRef.current || target?.tagName === "INPUT";

  if (event.key === "Escape") {
    if (ctx.detailId) {
      event.preventDefault();
      event.stopPropagation();
      ctx.closeDetail(true);
      return;
    }
    if (ctx.query) {
      event.preventDefault();
      event.stopPropagation();
      ctx.updateQuery("");
      ctx.searchRef.current?.focus();
      return;
    }
    return;
  }

  if (inSearch) return;

  if (event.key === "/") {
    event.preventDefault();
    ctx.searchRef.current?.focus();
    ctx.searchRef.current?.select();
    return;
  }

  if (!ctx.needle && !ctx.detailId && !event.ctrlKey && !event.metaKey && !event.altKey) {
    const num = Number(event.key);
    if (num >= 1 && num <= ctx.categoryOptions.length) {
      event.preventDefault();
      ctx.selectGroup(ctx.categoryOptions[num - 1].group);
    }
  }
}

export function handlePickerSearchKeyDown(
  event: KeyboardEvent<HTMLInputElement>,
  ctx: {
    needle: string;
    hits: SearchHits;
    listRef: RefObject<HTMLDivElement | null>;
    onGo: (menu: TechniqueMenuItem, tab?: TechniqueSubtab, view?: QuantifiedView) => void;
  },
) {
  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
  if (ctx.needle) {
    if (!ctx.hits.length) return;
    if (event.key === "Enter") {
      event.preventDefault();
      ctx.onGo(ctx.hits[0].menu, ctx.hits[0].tab, ctx.hits[0].view);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const buttons = ctx.listRef.current?.querySelectorAll<HTMLButtonElement>("[data-picker-result]");
      buttons?.[event.key === "ArrowDown" ? 0 : buttons.length - 1]?.focus();
    }
  } else if (event.key === "ArrowDown") {
    const firstTile = ctx.listRef.current?.querySelector<HTMLButtonElement>(".xy-menu-item");
    if (firstTile) {
      event.preventDefault();
      firstTile.focus();
    }
  }
}

export function handlePickerResultKeyDown(
  event: KeyboardEvent<HTMLDivElement>,
  searchRef: RefObject<HTMLInputElement | null>,
) {
  if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-picker-result]"));
  const index = buttons.findIndex((button) => button === event.target);
  if (index < 0) return;
  event.preventDefault();
  if (event.key === "ArrowUp" && index === 0) searchRef.current?.focus();
  else buttons[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
}

export function handlePickerTileKeyDown(
  event: KeyboardEvent<HTMLButtonElement>,
  menu: TechniqueMenuItem,
  ctx: {
    compact: boolean;
    listRef: RefObject<HTMLDivElement | null>;
    searchRef: RefObject<HTMLInputElement | null>;
    showDetail: (menu: TechniqueMenuItem, trigger: HTMLElement | null, keyboard: boolean) => void;
    onToggleShortcut?: (shortcutKey: string, menuId: string) => void;
  },
) {
  if (event.nativeEvent.isComposing || event.keyCode === 229) return;
  const count = menu.subtabs?.length ?? 0;

  if ((event.key === "s" || event.key === "S") && ctx.onToggleShortcut) {
    event.preventDefault();
    ctx.onToggleShortcut(shortcutKeyForMenu(menu), menu.id);
    return;
  }

  if (!ctx.compact && count > 0 && (event.key === " " || (event.key === "ArrowRight" && event.shiftKey))) {
    event.preventDefault();
    ctx.showDetail(menu, event.currentTarget, true);
    return;
  }

  const dir = ARROW_TO_DIR[event.key];
  if (!dir) return;
  const listEl = ctx.listRef.current;
  if (!listEl) return;
  const allItems = Array.from(listEl.querySelectorAll<HTMLButtonElement>(".xy-menu-item"));
  const spatial = findSpatialCandidate(event.currentTarget, allItems, dir);
  if (spatial) {
    event.preventDefault();
    spatial.focus();
    spatial.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }

  // Fallback linear stepping for headless/JSDOM environments where rects are zero.
  const idx = allItems.indexOf(event.currentTarget);
  if (idx < 0) return;
  const rect = event.currentTarget.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) {
    const step = dir === "right" ? 1 : dir === "left" ? -1 : dir === "down" ? 3 : -3;
    const targetIdx = idx + step;
    if (targetIdx >= 0 && targetIdx < allItems.length) {
      event.preventDefault();
      allItems[targetIdx]?.focus();
    } else if (dir === "up" && idx < 3) {
      event.preventDefault();
      ctx.searchRef.current?.focus();
    }
  } else if (dir === "up") {
    event.preventDefault();
    ctx.searchRef.current?.focus();
  }
}

export function handlePickerDetailKeyDown(
  event: KeyboardEvent<HTMLElement>,
  closeDetail: (keyboard: boolean) => void,
) {
  if (event.key === "ArrowLeft" && (event.target as HTMLElement | null)?.tagName !== "INPUT") {
    event.preventDefault();
    closeDetail(true);
  }
}
