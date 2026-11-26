import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
type Surface = { element: HTMLElement; visible: boolean; order: number; active: boolean; notify: (active: boolean) => void };

// One observer and a small shared budget prevent a long workbench from
// creating a measured SVG filter for every mounted card at the same time.
const surfaces = new Map<HTMLElement, Surface>();
let observer: IntersectionObserver | undefined;
let accessibility: MediaQueryList | undefined;
let compact: MediaQueryList | undefined;
let hovered: HTMLElement | null = null;
let nextOrder = 0;
let resizeFrame = 0;

export function refreshGlassyPosition(element: HTMLElement) {
  delete element.dataset.glassyRelative;
  if (getComputedStyle(element).position === "static") element.dataset.glassyRelative = "";
}

function onResize() {
  if (resizeFrame) return;
  resizeFrame = requestAnimationFrame(() => {
    resizeFrame = 0;
    for (const element of surfaces.keys()) refreshGlassyPosition(element);
    update();
  });
}

function candidate(target: EventTarget | null): HTMLElement | null {
  const element = target instanceof Element ? target.closest<HTMLElement>("[data-glassy-candidate]") : null;
  return element && surfaces.has(element) ? element : null;
}

function update() {
  const enabled = !document.hidden && !accessibility?.matches;
  const focused = document.activeElement;
  const limit = compact?.matches ? 4 : 8;
  const selected = new Set(enabled ? [...surfaces.values()].filter(item => item.visible)
    .sort((a, b) => Number(b.element.contains(focused)) - Number(a.element.contains(focused))
      || Number(b.element === hovered) - Number(a.element === hovered)
      || surfaceRank(b.element) - surfaceRank(a.element)
      || documentOrder(a, b))
    .slice(0, limit) : []);
  for (const item of surfaces.values()) {
    const active = selected.has(item);
    if (active !== item.active) { item.active = active; item.notify(active); }
  }
}

function surfaceRank(element: HTMLElement) {
  switch (element.dataset.glassyCandidate) {
    case "float": return 3;
    case "track": return 2;
    case "pane": return 1;
    default: return 0;
  }
}

function documentOrder(a: Surface, b: Surface) {
  const relation = a.element.compareDocumentPosition(b.element);
  if (relation & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
  if (relation & Node.DOCUMENT_POSITION_PRECEDING) return 1;
  return a.order - b.order;
}

function setHovered(next: HTMLElement | null) {
  if (next === hovered) return;
  hovered = next;
  update();
}
function onPointer(event: PointerEvent) { setHovered(candidate(event.target)); }
function onPointerOut(event: PointerEvent) { setHovered(candidate(event.relatedTarget)); }
function initialize() {
  if (observer || typeof IntersectionObserver === "undefined" || typeof window.matchMedia !== "function") return;
  accessibility = window.matchMedia("(forced-colors: active), (prefers-contrast: more), (prefers-reduced-transparency: reduce)");
  compact = window.matchMedia(RESPONSIVE_QUERIES.workbenchPhone);
  observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const item = surfaces.get(entry.target as HTMLElement);
      if (item) item.visible = entry.isIntersecting && entry.intersectionRatio > 0;
    }
    update();
  }, {threshold:[0, 0.01]});
  accessibility.addEventListener("change", update);
  compact.addEventListener("change", update);
  document.addEventListener("visibilitychange", update);
  document.addEventListener("focusin", update);
  document.addEventListener("focusout", update);
  document.addEventListener("pointerover", onPointer);
  document.addEventListener("pointerout", onPointerOut);
  window.addEventListener("resize", onResize);
}

function teardown() {
  observer?.disconnect(); observer = undefined;
  accessibility?.removeEventListener("change", update); accessibility = undefined;
  compact?.removeEventListener("change", update); compact = undefined;
  document.removeEventListener("visibilitychange", update);
  document.removeEventListener("focusin", update);
  document.removeEventListener("focusout", update);
  document.removeEventListener("pointerover", onPointer);
  document.removeEventListener("pointerout", onPointerOut);
  window.removeEventListener("resize", onResize);
  cancelAnimationFrame(resizeFrame); resizeFrame = 0;
  hovered = null;
}

export function observeGlassySurface(element: HTMLElement, notify: (active: boolean) => void): () => void {
  refreshGlassyPosition(element);
  initialize();
  if (!observer) return () => { delete element.dataset.glassyRelative; };
  const item = { element, visible:false, order:nextOrder++, active:false, notify };
  surfaces.set(element, item);
  observer.observe(element);
  return () => {
    observer?.unobserve(element);
    surfaces.delete(element);
    delete element.dataset.glassyRelative;
    if (hovered === element) hovered = null;
    if (surfaces.size) update(); else teardown();
  };
}
