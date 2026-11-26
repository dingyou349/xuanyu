import { useEffect, useState } from "react";
import { useGlassyEngine, type GlassyEngineKind } from "../../../vendor/glassyui/glassy-engine";
import { observeGlassySurface, refreshGlassyPosition } from "./surface-budget";

const paneSelector = [
  ".xy-card:not(.xy-tone-accent, .xy-tone-muted)", ".xy-menu-card", ".xy-quick-card",
  ".xy-picker-tile", ".mobile-vertical-technique-tile", ".xq-panel", ".xq-side-section",
  ".ai-send-context-preview", ".acg-ui-drawer .acg-ui-panel", ".zeri-section",
  ".pc-bazi-settings-sidebar .horosa-side-section",
  ".shusuan-options-shell", ".shusuan-bottom-dock",
].join(",");
const slabSelector = "button[data-solid-glass='button'], button.xy-btn, button.xy-icon-btn, button.zeri-chip, button.zeri-button, button.astro-wheel-zoom-trigger, .astro-wheel-zoom-controls button";
const floatSelector = [
  "[data-glassy-float]", ".xy-dialog", ".xy-sheet", ".divination-time-popover", '[data-slot="dialog-content"]',
  '[data-slot="dialog-popup"].fixed.inset-y-0', '[data-slot="drawer-popup"]',
  ".pd-modal-dialog", ".mobile-drawer-sheet", ".pd-column-filter-popup", ".horosa-guolao-moira-tooltip",
  ".wheel-planet-popover", ".pd-lens-popover",
].join(",");
const trackSelector = '[data-slot="radio-group"].xy-segmented, [data-slot="tabs-list"].bg-xy-surface-sunken, [data-slot="tabs-list"].bg-muted';
const surfaceSelector = `${paneSelector}, ${slabSelector}, ${floatSelector}, ${trackSelector}`;
type ActiveSurface = { element: HTMLElement; kind: GlassyEngineKind };

function MeasuredSurface({ element, kind }: ActiveSurface) {
  return useGlassyEngine(element, kind);
}

/** Enhance existing surfaces without replacing their business markup or portals. */
export function GlassySurfaceController() {
  const [active, setActive] = useState<ActiveSurface[]>([]);
  useEffect(() => {
    const owned = new Map<HTMLElement, { kind: GlassyEngineKind; stop: () => void }>();
    let mounted = true;
    let frame = 0;
    const added = new Set<Element>();
    const changed = new Set<HTMLElement>();
    let hasRemovals = false;

    const remove = (element: HTMLElement) => {
      const entry = owned.get(element);
      if (!entry) return;
      entry.stop();
      if (element.dataset.glassyCandidate === entry.kind) delete element.dataset.glassyCandidate;
      owned.delete(element);
      setActive(current => current.filter(item => item.element !== element));
    };
    const reconcile = (element: HTMLElement, refreshPosition = false) => {
      const kind: GlassyEngineKind | null = element.matches(floatSelector) ? "float"
        : element.matches(trackSelector) ? "track"
        : element.matches(slabSelector) ? "slab"
        : element.matches(paneSelector) ? "pane" : null;
      const enabled = !!kind && !element.matches(":disabled, [aria-disabled='true']");
      const previous = owned.get(element);
      if (previous && (!enabled || previous.kind !== kind)) remove(element);
      if (enabled && kind && !owned.has(element) && !element.dataset.glassyCandidate) {
        element.dataset.glassyCandidate = kind;
        const stop = observeGlassySurface(element, active => {
          if (!mounted) return;
          setActive(current => active
            ? current.some(item => item.element === element) ? current : [...current, {element, kind}]
            : current.filter(item => item.element !== element));
        });
        owned.set(element, {kind, stop});
      } else if (refreshPosition && element.dataset.glassyCandidate) {
        refreshGlassyPosition(element);
      }
    };
    const scan = (root: Element) => {
      if (root instanceof HTMLElement) reconcile(root);
      root.querySelectorAll<HTMLElement>(surfaceSelector).forEach(element => reconcile(element));
    };
    const flush = () => {
      frame = 0;
      for (const element of changed) if (element.isConnected) reconcile(element, true);
      for (const root of added) if (root.isConnected) scan(root);
      if (hasRemovals) for (const element of owned.keys()) if (!element.isConnected) remove(element);
      added.clear(); changed.clear(); hasRemovals = false;
    };
    const mutations = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === "childList") {
          for (const node of record.addedNodes) if (node instanceof Element) added.add(node);
          if (record.removedNodes.length) hasRemovals = true;
        } else if (record.target instanceof HTMLElement) {
          const element = record.target;
          if (owned.has(element) || element.dataset.glassyCandidate || element.matches(surfaceSelector)) changed.add(element);
          if (record.attributeName === "disabled" && element instanceof HTMLFieldSetElement) added.add(element);
        }
      }
      if ((added.size || changed.size || hasRemovals) && !frame) frame = requestAnimationFrame(flush);
    });
    mutations.observe(document.body, {childList:true, subtree:true, attributes:true,
      attributeFilter:["class", "style", "disabled", "aria-disabled", "hidden", "aria-hidden"]});
    scan(document.body);
    return () => {
      mounted = false;
      mutations.disconnect();
      cancelAnimationFrame(frame);
      for (const [element, entry] of owned) {
        entry.stop();
        if (element.dataset.glassyCandidate === entry.kind) delete element.dataset.glassyCandidate;
      }
    };
  }, []);
  return <>{active.map(({element, kind}) => <MeasuredSurface key={surfaceKey(element)} element={element} kind={kind} />)}</>;
}

const keys = new WeakMap<HTMLElement, number>();
let nextKey = 0;
function surfaceKey(element: HTMLElement) {
  if (!keys.has(element)) keys.set(element, ++nextKey);
  return keys.get(element);
}
