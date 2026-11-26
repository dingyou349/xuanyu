import { Button } from "@/components/ui/button";
import { HolographicLayers, useHolographicMotion } from "@/components/ui/holographic-surface";
import { Input } from "@/components/ui/input";
import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type RefObject } from "react";
import { XQSheet } from "../../components/xq-ui";
import { RESPONSIVE_QUERIES } from "../../design/breakpoints";
import { cn } from "../../design/cn";
import { Icon } from "../../design/icons";
import { REDUCED_MOTION } from "../../design/motion";
import {
  TECHNIQUE_MENU, matchesTechniqueSubtab, menuGroups, techniqueSubtabSearchLabel,
  type MenuGroup, type TechniqueMenuItem, type TechniqueSubtab,
} from "../../design/techniqueMenu";
import { menuById, techniqueShortcutTarget } from "../../design/workbench";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { copyPickerExit, pickerMotionAnchor, playPickerDetail, type PickerFlight, type PickerMotionAnchor } from "./techniqueDetailMotion";
import { useTechniqueBackSwipe, type BackSwipePreview } from "./useTechniqueBackSwipe";

interface TechniquePickerProps {
  open: boolean;
  currentMenuId?: string;
  currentSubtabId?: string;
  shortcuts?: readonly string[];
  onClose: () => void;
  onSelect: (kind: string, menuId?: string, subtabId?: string) => void;
  onOpenTarget?: (menuId: string, subtabId?: string) => void;
}

type SearchTarget = { menu: TechniqueMenuItem; tab?: TechniqueSubtab };

const groups = menuGroups().map((group) => ({ group, menus: TECHNIQUE_MENU.filter((menu) => menu.group === group) }));
const sectionTitle = "font-[family-name:var(--xy-font-display)] text-lg font-semibold";
const scrollArea = "min-h-0 min-w-0 overflow-y-auto overscroll-y-contain [scrollbar-width:thin]";

function searchTargets(needle: string): SearchTarget[] {
  if (!needle) return [];
  const targets = TECHNIQUE_MENU.flatMap((menu) => {
    const matches: SearchTarget[] = (menu.subtabs ?? [])
      .filter((tab) => matchesTechniqueSubtab(tab, needle))
      .map((tab) => ({ menu, tab }));
    // 菜单关键词也收录了部分子页名。子页已经直接命中时，只保留明确命中的一级入口。
    if (menu.label.toLowerCase().includes(needle)
      || (!matches.length && menu.keywords?.toLowerCase().includes(needle))) {
      matches.push({ menu });
    }
    return matches;
  });
  const exact = ({ menu, tab }: SearchTarget) => (tab?.label ?? menu.label).toLowerCase() === needle;
  return targets.sort((a, b) => Number(exact(b)) - Number(exact(a)));
}

export function TechniquePicker(props: TechniquePickerProps) {
  const compact = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
  const searchRef = useRef<HTMLInputElement>(null);
  const [viewportStyle, setViewportStyle] = useState<CSSProperties>();

  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!props.open || !compact || !viewport) return;
    const measure = () => {
      // Mobile keyboards can shrink only the visual viewport, leaving 100dvh untouched.
      const inset = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      setViewportStyle(viewport.scale === 1 && viewport.height < window.innerHeight ? {
        "--xy-picker-visible-height": `${viewport.height}px`,
        "--xy-picker-inset-bottom": `${inset}px`,
      } as CSSProperties : undefined);
    };
    measure();
    viewport.addEventListener("resize", measure);
    viewport.addEventListener("scroll", measure);
    return () => {
      viewport.removeEventListener("resize", measure);
      viewport.removeEventListener("scroll", measure);
    };
  }, [props.open, compact]);

  return (
    <XQSheet
      open={props.open}
      title="切换技法"
      onClose={props.onClose}
      className="xy-technique-picker-overlay"
      style={compact ? viewportStyle : undefined}
      initialFocus={(interaction) => compact || interaction === "touch" ? true : searchRef.current}
    >
      <TechniquePickerContent {...props} compact={compact} searchRef={searchRef} />
    </XQSheet>
  );
}

function TechniquePickerContent({ open, currentMenuId, currentSubtabId, shortcuts, onClose, onSelect, onOpenTarget, compact, searchRef }:
  TechniquePickerProps & { compact: boolean; searchRef: RefObject<HTMLInputElement | null> }) {
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState<MenuGroup | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);
  const detailRegionId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const detailSurface = useRef<HTMLElement>(null);
  const detailHeading = useRef<HTMLHeadingElement>(null);
  const detailTitle = useRef<HTMLSpanElement>(null);
  const backButton = useRef<HTMLButtonElement>(null);
  const motionLayer = useRef<HTMLDivElement>(null);
  const flight = useRef<(PickerFlight & { menuId: string }) | null>(null);
  const swipePreview = useRef<BackSwipePreview | null>(null);
  const pending = useRef<{ menuId: string; from: PickerMotionAnchor | null; keyboard: boolean; leaving: ReturnType<typeof copyPickerExit> } | null>(null);
  const browseScroll = useRef(0);
  const returnToMenu = useRef<string | null>(null);
  const reduced = useMediaQuery(REDUCED_MOTION);
  useHolographicMotion(listRef);

  const needle = query.trim().toLowerCase();
  const hits = searchTargets(needle);
  const favorites = compact && !needle && !group ? [...new Set(shortcuts)].flatMap((kind) => techniqueShortcutTarget(kind) ?? []) : [];
  const detail = menuById(detailId);
  const mobileDetail = compact && !!detail;
  const covered = mobileDetail ? { inert: true, "aria-hidden": true, "data-picker-browse-covered": "" } : undefined;
  const currentMenu = menuById(currentMenuId);
  const currentTab = currentMenu?.subtabs?.find((tab) => tab.id === currentSubtabId);
  const currentPath = [currentMenu?.label, currentTab?.label].filter(Boolean).join(" / ");
  const { handlers: backSwipe, reset: resetBackSwipe } = useTechniqueBackSwipe(startBackSwipe, () => closeDetail(false));

  useLayoutEffect(() => {
    const stop = () => {
      resetBackSwipe();
      flight.current?.cancel();
      flight.current = null;
    };
    const viewport = window.visualViewport;
    window.addEventListener("resize", stop);
    viewport?.addEventListener("resize", stop);
    return () => {
      window.removeEventListener("resize", stop);
      viewport?.removeEventListener("resize", stop);
      stop();
    };
  }, [open, compact, reduced, resetBackSwipe]);

  useLayoutEffect(() => {
    let target = detailSurface.current;
    let title: HTMLElement | null = detailTitle.current;
    if (detail) {
      (mobileDetail ? backButton.current : detailHeading.current)?.focus({ preventScroll: true });
    } else if (returnToMenu.current && listRef.current) {
      if (swipePreview.current) stopMotion();
      const list = listRef.current;
      if (compact) list.scrollTop = browseScroll.current;
      const trigger = browseButton(returnToMenu.current);
      target = trigger?.closest<HTMLElement>(".xy-picker-tile") ?? null;
      title = target?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null;
      returnToMenu.current = null;
      trigger?.focus({ preventScroll: true });
    }
    const next = pending.current;
    pending.current = null;
    const layer = motionLayer.current;
    if (next && layer) {
      const to = pickerMotionAnchor(layer, target, title);
      const transition = playPickerDetail(layer, next.from, to, detailSurface.current, listRef.current,
        compact, next.keyboard, next.leaving);
      flight.current = transition && { ...transition, menuId: next.menuId };
    }
  }, [compact, detail, mobileDetail]);

  function stopMotion() {
    flight.current?.cancel();
    flight.current = null;
  }

  function browseButton(id: string) {
    return Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("[data-picker-detail]") ?? [])
      .find(button => button.dataset.pickerDetail === id);
  }

  function returnToBrowse(id: string) {
    returnToMenu.current = id;
    setDetailId(null);
  }

  function startBackSwipe(): BackSwipePreview | null {
    if (swipePreview.current) {
      flight.current?.scrub?.pause();
      return swipePreview.current;
    }
    const layer = motionLayer.current;
    const host = layer?.parentElement;
    const surface = detailSurface.current;
    if (!detailId || reduced || !layer || !host || !surface) return null;

    const current = flight.current;
    const opening = current?.frame?.isConnected && current.title?.isConnected ? current : null;
    const from = pickerMotionAnchor(layer, opening?.frame ?? surface, opening?.title ?? detailTitle.current);
    const tile = browseButton(detailId)?.closest<HTMLElement>(".xy-picker-tile") ?? null;
    const to = pickerMotionAnchor(layer, tile, tile?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null);
    if (!from || !to) return null;
    const leaving = copyPickerExit(surface, layer);
    stopMotion();
    const transition = playPickerDetail(layer, from, to, null, listRef.current, true, false, leaving, true);
    const scrub = transition?.scrub;
    if (!transition || !scrub) return null;

    host.setAttribute("data-picker-swipe-preview", "");
    flight.current = { ...transition, menuId: detailId, cancel: () => {
      transition.cancel();
      host.removeAttribute("data-picker-swipe-preview");
      swipePreview.current = null;
    } };
    const preview: BackSwipePreview = {
      get progress() { return scrub.progress; },
      seek: scrub.seek,
      release(back, velocity) {
        scrub.settle(back ? 1 : 0, velocity, () => {
          if (back) { returnToBrowse(detailId); return; }
          stopMotion();
          if (opening) {
            const rest = pickerMotionAnchor(layer, surface, detailTitle.current);
            const resume = playPickerDetail(layer, from, rest, surface, listRef.current, true, false, null);
            flight.current = resume && { ...resume, menuId: detailId };
          }
        });
      },
    };
    swipePreview.current = preview;
    return preview;
  }

  function beforeDetailChange(menuId: string, from: PickerMotionAnchor | null, keyboard: boolean) {
    const leaving = reduced ? null : copyPickerExit(detailSurface.current, motionLayer.current);
    stopMotion();
    pending.current = { menuId, from, keyboard, leaving };
  }

  function go(menu: TechniqueMenuItem, tab?: TechniqueSubtab) {
    stopMotion();
    const kind = tab ? tab.kind : menu.kind;
    if (kind && !tab?.page) onSelect(kind, menu.id, tab?.id);
    else onOpenTarget?.(menu.id, tab?.id);
    onClose();
  }

  function closeDetail(keyboard: boolean) {
    if (!detailId) return;
    if (swipePreview.current) { swipePreview.current.release(true, 0); return; }
    const current = flight.current;
    const from = pickerMotionAnchor(motionLayer.current,
      current?.frame?.isConnected ? current.frame : detailSurface.current,
      current?.title?.isConnected ? current.title : detailTitle.current);
    beforeDetailChange(detailId, from, keyboard);
    returnToBrowse(detailId);
  }

  function showDetail(menu: TechniqueMenuItem, trigger: HTMLElement, keyboard: boolean) {
    if (detailId === menu.id) {
      closeDetail(keyboard);
      return;
    }
    const card = trigger.closest<HTMLElement>(".xy-picker-tile");
    const current = flight.current?.menuId === menu.id ? flight.current : null;
    const from = pickerMotionAnchor(motionLayer.current, current?.frame?.isConnected ? current.frame : card,
      current?.title?.isConnected ? current.title : card?.querySelector<HTMLElement>(".xy-menu-item-title") ?? null);
    beforeDetailChange(menu.id, from, keyboard);
    browseScroll.current = listRef.current?.scrollTop ?? 0;
    setDetailId(menu.id);
  }

  function updateQuery(value: string) {
    stopMotion();
    setQuery(value);
    setDetailId(null);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function searchKeys(event: KeyboardEvent<HTMLInputElement>) {
    if (!hits.length || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      go(hits[0].menu, hits[0].tab);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>("[data-picker-result]");
      buttons?.[event.key === "ArrowDown" ? 0 : buttons.length - 1]?.focus();
    }
  }

  function resultKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("[data-picker-result]"));
    const index = buttons.findIndex((button) => button === event.target);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && index === 0) searchRef.current?.focus();
    else buttons[index + (event.key === "ArrowDown" ? 1 : -1)]?.focus();
  }

  return (
    <>
      <div {...covered} className="flex shrink-0 flex-col gap-2 border-b border-xy-border px-3 py-3 md:flex-row md:items-center md:gap-5 md:px-5">
        <div className="xy-menu-search md:max-w-xl">
          <Icon name="search" size={18} className="pointer-events-none absolute top-1/2 left-3 z-1 -translate-y-1/2 text-xy-text-secondary" />
          <Input
            ref={searchRef}
            type="search"
            className="pr-11 pl-10 focus-visible:ring-0 [&::-webkit-search-cancel-button]:appearance-none"
            aria-label="搜索技法"
            placeholder="搜索技法或子页"
            value={query}
            onChange={(event) => updateQuery(event.target.value)}
            onKeyDown={searchKeys}
          />
          {query && (
            <Button variant="ghost" size="icon" type="button" className="absolute inset-y-0 right-0 my-auto" aria-label="清空搜索" onClick={() => { updateQuery(""); searchRef.current?.focus(); }}>
              <Icon name="close" size={16} />
            </Button>
          )}
        </div>
        {currentPath && <p className="min-w-0 text-sm wrap-anywhere text-xy-text-secondary"><span className="me-2 text-xs">当前</span>{currentPath}</p>}
      </div>
      <div className={cn("grid min-h-0 flex-1", needle ? "grid-rows-1" : "grid-rows-[auto_minmax(0,1fr)] md:grid-rows-1 md:grid-cols-[8rem_minmax(0,1fr)]", detail && !compact && "md:grid-cols-[8rem_minmax(0,1fr)_clamp(12rem,26%,17rem)]")}>
        {!needle && (
          <nav {...covered} aria-label="技法分类" className="grid auto-cols-fr grid-flow-col gap-1 border-b border-xy-border bg-xy-surface px-3 py-2 md:flex md:flex-col md:gap-1.5 md:border-r md:border-b-0 md:p-3">
            {[{ group: null, menus: TECHNIQUE_MENU }, ...groups].map(({ group: option, menus }) => (
              <Button key={option ?? "all"} variant="ghost" size="sm" type="button" aria-pressed={option === group} className="min-w-0 px-1 aria-pressed:bg-xy-accent-soft aria-pressed:font-semibold aria-pressed:text-xy-accent md:h-10 md:justify-between md:px-3 forced-colors:aria-pressed:border-[Highlight]" onClick={() => {
                setGroup(option);
                stopMotion();
                setDetailId(null);
                if (listRef.current) listRef.current.scrollTop = 0;
              }}>
                {option ?? "全部"}<span aria-hidden className="hidden text-xs tabular-nums md:inline">{menus.length}</span>
              </Button>
            ))}
          </nav>
        )}
        <div ref={listRef} {...covered} className={cn("xy-technique-picker-list px-3 pt-3 pb-4 md:px-5 md:py-4", scrollArea)}>
          {needle ? (
            <div className="space-y-2" onKeyDown={resultKeys}>
              {hits.length ? (
                <>
                  <p role="status" className="px-1 pb-1 text-sm text-xy-text-secondary">{hits.length} 项匹配</p>
                  {hits.map(({ menu, tab }, index) => (
                    <div key={`${menu.id}/${tab?.id ?? ""}`} className="xy-holographic-slot">
                      <Button
                        data-picker-result variant="ghost" type="button" data-solid-glass="card"
                        aria-current={menu.id === currentMenu?.id && tab?.id === currentTab?.id ? "page" : undefined}
                        className="xy-picker-result xy-technique-card xy-holographic-card" onClick={() => go(menu, tab)}
                      >
                        <HolographicLayers />
                        <span className="xy-technique-card-icon"><Icon name={menu.icon} size={19} className="size-5" /></span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold">{tab ? techniqueSubtabSearchLabel(tab, needle) : menu.label}</span>
                          <span className="block text-xs text-xy-text-secondary">{tab ? `${menu.group} / ${menu.label}` : menu.group}</span>
                        </span>
                        {index === 0 && !compact && <kbd aria-hidden className="rounded border border-xy-border px-1.5 py-0.5 font-sans text-xs text-xy-text-secondary">回车</kbd>}
                        <Icon name="chevron" size={15} />
                      </Button>
                    </div>
                  ))}
                </>
              ) : <p role="status" className="rounded-lg border border-xy-border px-4 py-8 text-center text-sm text-xy-text-secondary">未找到匹配的技法</p>}
            </div>
          ) : (
            <div className="space-y-4 md:space-y-5">
              {favorites.length > 0 && (
                <section aria-label="我的常用">
                  <h3 className="mb-2 px-1 text-sm font-semibold text-xy-accent">我的常用</h3>
                  <div className="grid auto-cols-max grid-flow-col gap-1.5 overflow-x-auto overscroll-x-contain p-0.5 [scrollbar-width:thin]">
                    {favorites.map(({ kind, menu, tab, label }) => (
                      <Button key={kind} variant="outline" size="sm" type="button"
                        className="shrink-0 rounded-full px-3 aria-[current=page]:border-xy-accent aria-[current=page]:bg-xy-accent-soft"
                        aria-current={menu.id === currentMenuId && (!tab || tab.id === currentSubtabId) ? "page" : undefined}
                        onClick={() => go(menu, tab)}>
                        <Icon name={menu.icon} size={16} />{label}
                      </Button>
                    ))}
                  </div>
                </section>
              )}
              {groups.filter((section) => !group || section.group === group).map(({ group: label, menus }) => (
                <section key={label} aria-label={label}>
                  <h3 className={cn(sectionTitle, "mb-2 border-b border-xy-border px-1 pb-1 text-xy-accent")}>{label}</h3>
                  <div className="grid gap-1.5 md:grid-cols-[repeat(auto-fill,minmax(min(100%,10.5rem),1fr))] md:gap-2">
                    {menus.map((menu) => {
                      const count = menu.subtabs?.length ?? 0;
                      const isCurrent = menu.id === currentMenu?.id;
                      const isExpanded = menu.id === detailId;
                      const opensChildren = compact && count > 0;
                      return (
                        <div key={menu.id} className="xy-holographic-slot grid">
                          <div className="xy-picker-tile xy-technique-card xy-holographic-card" data-solid-glass="card" data-active={isCurrent || (!compact && isExpanded) || undefined}>
                            <HolographicLayers />
                            <Button
                              variant="ghost"
                              type="button"
                              className="xy-menu-item"
                              aria-current={isCurrent ? "page" : undefined}
                              aria-expanded={opensChildren ? isExpanded : undefined}
                              aria-controls={opensChildren && isExpanded ? detailRegionId : undefined}
                              data-picker-detail={opensChildren ? menu.id : undefined}
                              onClick={(event) => opensChildren ? showDetail(menu, event.currentTarget, event.detail === 0) : go(menu)}
                            >
                              <span className="xy-technique-card-icon"><Icon name={menu.icon} size={19} className="size-5" /></span>
                              <span className="min-w-0 flex-1">
                                <span className="xy-menu-item-title w-fit max-w-full">{menu.label}</span>
                              </span>
                              {opensChildren && <span className="text-xs text-xy-text-secondary">{count} 个子技法</span>}
                              {isCurrent && <Icon name="check" size={15} className="text-xy-accent" />}
                              {compact && <Icon name="chevron" size={14} className="text-xy-text-secondary" />}
                            </Button>
                            {!compact && count > 0 && (
                              <Button
                                variant="ghost"
                                size="sm"
                                type="button"
                                className="xy-picker-toggle h-auto self-stretch px-1.5 text-xs tabular-nums"
                                data-picker-detail={menu.id}
                                aria-expanded={isExpanded}
                                aria-controls={isExpanded ? detailRegionId : undefined}
                                aria-label={`${isExpanded ? "收起" : "展开"}「${menu.label}」的子技法`}
                                title={`${count} 个子技法`}
                                onClick={(event) => showDetail(menu, event.currentTarget, event.detail === 0)}
                              >
                                {count}<Icon name="chevron" size={14} />
                              </Button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
        {detail && (
          <section ref={detailSurface} id={detailRegionId} aria-label={`${detail.label}的子技法`}
            className={cn("flex min-h-0 min-w-0 flex-col bg-xy-surface md:border-l md:border-xy-border", compact && "xy-picker-compact-detail absolute inset-0")}
            {...(mobileDetail && open ? backSwipe : undefined)}>
            <div className="flex shrink-0 items-center gap-2 border-b border-xy-border px-3 py-2 md:px-4 md:py-3">
              {compact && (
                <Button ref={backButton} type="button" variant="ghost" size="icon" aria-label="返回技法列表" className="text-xy-accent" data-picker-motion-fade onClick={(event) => closeDetail(event.detail === 0)}>
                  <Icon name="arrowLeft" size={20} className="size-5" />
                </Button>
              )}
              <div className="min-w-0 flex-1 px-1">
                <h3 ref={detailHeading} tabIndex={-1} className={sectionTitle}><span ref={detailTitle} className="inline-block max-w-full" data-picker-shared-title>{detail.label}</span></h3>
                <p data-picker-motion-fade className="text-xs text-xy-text-secondary">{detail.group} · {detail.subtabs?.length} 个子技法</p>
              </div>
              {!compact && <Button variant="ghost" size="icon" type="button" aria-label="收起子技法面板" data-picker-motion-fade onClick={(event) => closeDetail(event.detail === 0)}><Icon name="close" size={17} /></Button>}
            </div>
            <div key={detail.id} data-picker-motion-fade className={cn("xy-picker-detail-scroll grid content-start gap-1 px-3 py-3 md:p-3", scrollArea)}>
              {detail.subtabs?.map((tab) => (
                <Button key={tab.id} type="button" variant="ghost" className="xy-picker-subtab xy-technique-card-option min-w-0 justify-between px-2.5 text-start whitespace-normal" aria-current={detail.id === currentMenu?.id && tab.id === currentTab?.id ? "page" : undefined} onClick={() => go(detail, tab)}>
                  {tab.label}<Icon name="chevron" size={14} />
                </Button>
              ))}
            </div>
            {compact && (
              <div data-picker-motion-fade className="mt-auto shrink-0 border-t border-xy-border p-3">
                <Button variant="outline" type="button" className="w-full" onClick={() => go(detail)}>进入{detail.label}<Icon name="arrowRight" size={16} /></Button>
              </div>
            )}
          </section>
        )}
      </div>
      <div ref={motionLayer} className="xy-picker-motion-layer" aria-hidden="true" />
    </>
  );
}
