import { useLayoutEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import { Tabs, TabsList, TabsTrigger, type TabsListShape, type TabsListVariant } from "../../components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../components/ui/dropdown-menu";
import "./deck-tab-bar.css";

type TabItem<T extends string> = { key: T; label: string };

export function DeckTabBar<T extends string>({
  items,
  value,
  onSelect,
  ariaLabel = "星盘参数分栏",
  moreLabel = "更多信息页签",
  inTabs = false,
  panelId,
  variant = "line",
  shape = "rounded",
}: {
  items: readonly TabItem<T>[];
  value: T;
  onSelect: (key: T) => void;
  ariaLabel?: string;
  moreLabel?: string;
  /** The enclosing Tabs root also contains the panels. */
  inTabs?: boolean;
  /** Optional ID of a shared panel rendered by the enclosing Tabs root. */
  panelId?: string;
  variant?: TabsListVariant;
  shape?: TabsListShape;
}) {
  const barRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const [hidden, setHidden] = useState<T[]>([]);
  const [fadeStart, setFadeStart] = useState(false);
  const [fadeEnd, setFadeEnd] = useState(false);
  const [open, setOpen] = useState(false);
  const selectedRef = useRef(value);
  selectedRef.current = value;
  const itemKeys = items.map(item => item.key).join("|");

  const measure = () => {
    const bar = barRef.current;
    const viewport = tabsRef.current;
    if (!bar || !viewport) return;
    const view = viewport.getBoundingClientRect();
    const fullWidth = bar.getBoundingClientRect().width || view.width;
    const buttons = Array.from(viewport.querySelectorAll<HTMLButtonElement>("[data-deck-tab]"));
    if (!view.width || !buttons.length) return;
    const rects = buttons.map(button => button.getBoundingClientRect());
    const contentWidth = Math.max(viewport.scrollWidth, rects[rects.length - 1].right - rects[0].left);
    let next: T[] = [];
    let nextStart = false;
    let nextEnd = false;
    if (contentWidth <= fullWidth + 0.5) {
      viewport.scrollLeft = 0;
    } else {
      next = buttons.flatMap((button, index) =>
        rects[index].left < view.left - 0.5 || rects[index].right > view.right + 0.5
          ? [button.dataset.deckTab as T] : []);
      nextStart = viewport.scrollLeft > 1 || rects[0].left < view.left - 0.5;
      nextEnd = rects[rects.length - 1].right > view.right + 0.5;
    }
    setHidden(previous => previous.length === next.length && previous.every((key, i) => key === next[i]) ? previous : next);
    setFadeStart(prev => prev === nextStart ? prev : nextStart);
    setFadeEnd(prev => prev === nextEnd ? prev : nextEnd);
    if (next.length === 0) setOpen(false);
  };

  const revealSelected = () => {
    const viewport = tabsRef.current;
    const button = Array.from(viewport?.querySelectorAll<HTMLButtonElement>("[data-deck-tab]") ?? [])
      .find(element => element.dataset.deckTab === selectedRef.current);
    if (!viewport || !button) return;
    const view = viewport.getBoundingClientRect();
    const selected = button.getBoundingClientRect();
    if (selected.left < view.left) viewport.scrollLeft -= view.left - selected.left;
    else if (selected.right > view.right) viewport.scrollLeft += selected.right - view.right;
    measure();
  };

  useLayoutEffect(() => {
    const viewport = tabsRef.current;
    const bar = barRef.current;
    if (!viewport || !bar) return;
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", revealSelected);
      return () => window.removeEventListener("resize", revealSelected);
    }
    const observer = new ResizeObserver(revealSelected);
    observer.observe(bar);
    observer.observe(viewport);
    viewport.querySelectorAll("[data-deck-tab]").forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [itemKeys]);

  useLayoutEffect(() => {
    revealSelected();
  }, [value, itemKeys]);

  const bar = <div className="info-deck-tab-bar" ref={barRef}>
    <TabsList
      unstyled
      fill
      variant={variant}
      shape={shape}
      fadeStart={fadeStart}
      fadeEnd={fadeEnd}
      activateOnFocus
      className="info-deck-tabs"
      aria-label={ariaLabel}
      ref={tabsRef}
      onScroll={measure}
    >
      {items.map(item => <TabsTrigger unstyled key={item.key} value={item.key} data-deck-tab={item.key}
        {...(panelId ? { id: `${panelId}-${item.key}`, 'aria-controls': panelId } : {})}
        className={`deck-tab-btn ${value === item.key ? "active" : ""}`}>{item.label}</TabsTrigger>)}
    </TabsList>
    {hidden.length > 0 && <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger className="info-deck-tabs-more" aria-label={moreLabel} title={moreLabel}>
        <Ellipsis size={15} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="info-deck-tabs-menu" aria-label={moreLabel}>
        {items.filter(item => hidden.includes(item.key)).map(item => <DropdownMenuItem nativeButton key={item.key} render={<button type="button" />}
          onClick={() => { onSelect(item.key); setOpen(false); }}>{item.label}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>}
  </div>;
  return inTabs ? bar : <Tabs unstyled value={value}
    onValueChange={(next) => { if (typeof next === "string") onSelect(next as T); }}>{bar}</Tabs>;
}
