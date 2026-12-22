import { select, zoomIdentity, zoomTransform } from "d3";
import type { AcgCityItem } from "./acgThemePresets";
import { ACG_CITIES } from "./acgThemePresets";

export interface AcgMapHandle {
  svgRef?: { current: SVGSVGElement | null };
  hostRef?: { current: HTMLDivElement | null };
  zoomBehavior?: {
    scaleBy: unknown;
    transform: unknown;
    on?: (typename: string, listener?: ((ev: { transform: { k: number; x: number; y: number } }) => void) | null) => unknown;
  };
  projection?: ((coords: [number, number]) => [number, number] | null) | null;
  size?: { w: number; h: number };
}

const ANCHOR_CITY_NAMES = new Set([
  "北京", "上海", "东京", "新加坡", "迪拜",
  "伦敦", "巴黎", "纽约", "洛杉矶", "悉尼",
]);

const ANCHOR_CITIES: readonly AcgCityItem[] = ACG_CITIES.filter((c) => ANCHOR_CITY_NAMES.has(c.name));

/**
 * Counter-scales planet label chips and city pins when the user zooms in so chips never
 * turn into giant overlapping stickers on mobile (2x initial zoom) or desktop deep zoom.
 */
export function applyAcgZoomCounterScale(
  svg: SVGSVGElement | null | undefined,
  k: number,
  compact = false,
): void {
  if (!svg || !Number.isFinite(k) || k <= 0) return;
  const baseChipScale = compact ? 0.78 : 0.9;
  const chipScale = Math.max(0.24, Math.min(1.05, baseChipScale / Math.pow(k, 0.82)));
  const pinScale = Math.max(0.2, Math.min(1.0, 1 / Math.pow(k, 0.85)));

  const labelNodes = svg.querySelectorAll<SVGGElement>(".acg-labels > g");
  labelNodes.forEach((node) => {
    let base = node.getAttribute("data-acg-base-tf");
    if (!base) {
      const raw = node.getAttribute("transform") || "";
      const match = raw.match(/translate\([^)]+\)/);
      if (!match) return;
      base = match[0];
      node.setAttribute("data-acg-base-tf", base);
    }
    node.setAttribute("transform", `${base} scale(${chipScale.toFixed(3)})`);
  });

  const pinNodes = svg.querySelectorAll<SVGGElement>(".acg-city-pins > g");
  pinNodes.forEach((node) => {
    const base = node.getAttribute("data-acg-base-tf");
    if (!base) return;
    node.setAttribute("transform", `${base} scale(${pinScale.toFixed(3)})`);
  });
}

/**
 * Renders subtle anchor city dots plus an Apple Maps-style pill label for the selected city
 * inside `.acg-zoom`, without mutating vendored AcgD3Map.jsx.
 */
export function syncAcgCityOverlay(
  map: AcgMapHandle | null | undefined,
  options: {
    selectedCity?: { name: string; lat: number; lon: number } | null;
    birthCoord?: { lat: number; lon: number; label?: string } | null;
    compact?: boolean;
  },
): void {
  const svg = map?.svgRef?.current;
  const projection = map?.projection;
  if (!svg || typeof projection !== "function") return;
  const root = svg.querySelector<SVGGElement>("g.acg-zoom");
  if (!root) return;

  const rootSel = select(root);
  let pinLayer = rootSel.select<SVGGElement>("g.acg-city-pins");
  if (pinLayer.empty()) {
    pinLayer = rootSel.append("g").attr("class", "acg-city-pins").style("pointer-events", "none");
  }
  pinLayer.selectAll("*").remove();

  // 1. Subtle world anchor city dots so the user can orient continents effortlessly
  for (const city of ANCHOR_CITIES) {
    const xy = projection([city.lng, city.lat]);
    if (!xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) continue;
    const baseTf = `translate(${xy[0].toFixed(1)},${xy[1].toFixed(1)})`;
    const g = pinLayer
      .append("g")
      .attr("class", "acg-city-anchor")
      .attr("data-acg-base-tf", baseTf)
      .attr("transform", baseTf);
    g.append("circle").attr("r", 2.1).attr("class", "acg-city-anchor-dot");
    g.append("text")
      .attr("x", 4.5)
      .attr("y", 0.5)
      .attr("dominant-baseline", "central")
      .attr("class", "acg-city-anchor-label")
      .text(city.name);
  }

  // 2. Active selected/searched city pill marker
  if (options.selectedCity) {
    const { name, lat, lon } = options.selectedCity;
    const xy = projection([lon, lat]);
    if (xy && Number.isFinite(xy[0]) && Number.isFinite(xy[1])) {
      const baseTf = `translate(${xy[0].toFixed(1)},${xy[1].toFixed(1)})`;
      const g = pinLayer
        .append("g")
        .attr("class", "acg-city-selected")
        .attr("data-acg-base-tf", baseTf)
        .attr("transform", baseTf);
      g.append("circle").attr("r", 8.5).attr("class", "acg-city-selected-halo");
      g.append("circle").attr("r", 3.6).attr("class", "acg-city-selected-core");
      const textWidth = Math.max(36, name.length * 11 + 14);
      g.append("rect")
        .attr("x", -(textWidth / 2))
        .attr("y", -28)
        .attr("width", textWidth)
        .attr("height", 19)
        .attr("rx", 9.5)
        .attr("class", "acg-city-selected-pill");
      g.append("text")
        .attr("x", 0)
        .attr("y", -18.5)
        .attr("text-anchor", "middle")
        .attr("dominant-baseline", "central")
        .attr("class", "acg-city-selected-text")
        .text(name);
    }
  }

  // 3. Re-attach counter-scaling zoom hook, MutationObserver on .acg-labels & apply immediately
  if (map.zoomBehavior && typeof map.zoomBehavior.on === "function") {
    map.zoomBehavior.on("zoom.acgHud", (ev) => {
      applyAcgZoomCounterScale(svg, ev?.transform?.k ?? 1, Boolean(options.compact));
    });
  }
  const applyNow = () => {
    let currentK = 1;
    try {
      currentK = zoomTransform(svg).k || 1;
    } catch {
      currentK = 1;
    }
    applyAcgZoomCounterScale(svg, currentK, Boolean(options.compact));
  };
  applyNow();

  const labelGroup = svg.querySelector<SVGGElement>("g.acg-labels");
  const svgWithObs = svg as SVGSVGElement & {
    __acgLabelObs?: MutationObserver;
    __acgLabelGroup?: Element;
    __acgSvgObs?: MutationObserver;
    __acgSyncOpts?: typeof options;
    __acgMapRef?: AcgMapHandle;
  };
  svgWithObs.__acgSyncOpts = options;
  svgWithObs.__acgMapRef = map;

  if (labelGroup && typeof MutationObserver !== "undefined" && svgWithObs.__acgLabelGroup !== labelGroup) {
    svgWithObs.__acgLabelObs?.disconnect();
    const obs = new MutationObserver(() => applyNow());
    obs.observe(labelGroup, { childList: true });
    svgWithObs.__acgLabelObs = obs;
    svgWithObs.__acgLabelGroup = labelGroup;
  }

  if (typeof MutationObserver !== "undefined" && !svgWithObs.__acgSvgObs) {
    const svgObs = new MutationObserver(() => {
      if (!svg.querySelector("g.acg-city-pins") && svg.querySelector("g.acg-zoom")) {
        syncAcgCityOverlay(svgWithObs.__acgMapRef, svgWithObs.__acgSyncOpts || {});
      }
    });
    svgObs.observe(svg, { childList: true });
    svgWithObs.__acgSvgObs = svgObs;
  }
}

export function flyMapToLonLat(
  map: AcgMapHandle | null | undefined,
  lon: number,
  lat: number,
  targetScale = 2.6,
  compact = false,
): boolean {
  const svg = map?.svgRef?.current;
  const projection = map?.projection;
  const zoomBehavior = map?.zoomBehavior;
  if (!svg || typeof projection !== "function" || !zoomBehavior) return false;
  const xy = projection([lon, lat]);
  if (!xy || !Number.isFinite(xy[0]) || !Number.isFinite(xy[1])) return false;
  const w = map.size?.w || svg.clientWidth || 960;
  const h = map.size?.h || svg.clientHeight || 480;
  const k = Math.max(1.2, Math.min(8, targetScale));
  const next = zoomIdentity.translate(w / 2 - xy[0] * k, h / 2 - xy[1] * k).scale(k);
  const sel = select(svg);
  try {
    sel.call(zoomBehavior.transform as never, next as never);
    applyAcgZoomCounterScale(svg, k, compact);
    return true;
  } catch {
    return false;
  }
}

export function zoomMapByFactor(
  map: AcgMapHandle | null | undefined,
  factor: number,
  compact = false,
): boolean {
  const svg = map?.svgRef?.current;
  const zoomBehavior = map?.zoomBehavior;
  if (!svg || !zoomBehavior) return false;
  select(svg).call(zoomBehavior.scaleBy as never, factor as never);
  try {
    applyAcgZoomCounterScale(svg, zoomTransform(svg).k || 1, compact);
  } catch {
    // mock zoomBehavior in jsdom tests
  }
  return true;
}

export function resetMapTransform(
  map: AcgMapHandle | null | undefined,
  compact = false,
): void {
  const svg = map?.svgRef?.current;
  const zoomBehavior = map?.zoomBehavior;
  if (!svg || !zoomBehavior) return;
  select(svg).call(zoomBehavior.transform as never, zoomIdentity as never);
  applyAcgZoomCounterScale(svg, 1, compact);
}
