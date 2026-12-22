import * as d3 from "d3";
import type { PersonNodeItem } from "../dataService";

export type PersonsGraphNode = PersonNodeItem &
  d3.SimulationNodeDatum & {
    radius: number;
    labelWidth: number;
    tier: "high" | "medium" | "low";
  };

export type PersonsGraphEdge = {
  source: PersonsGraphNode;
  target: PersonsGraphNode;
  weight: number;
};

export interface PersonsGraphActions {
  fit: () => void;
  zoom: (factor: number) => void;
  select: (id: string | null) => void;
}

type LabelBounds = { left: number; top: number; right: number; bottom: number };
type LabelPlacement = { x: number; y: number; leader?: [number, number, number, number] };

const LABEL_HEIGHT = 19;
const RING_GAP = 3;
const LABEL_AXES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const DIAGONAL = Math.SQRT1_2;
const LABEL_DIRECTIONS = [
  ...LABEL_AXES,
  [DIAGONAL, DIAGONAL],
  [DIAGONAL, -DIAGONAL],
  [-DIAGONAL, -DIAGONAL],
  [-DIAGONAL, DIAGONAL],
] as const;

export function screenRadius(node: PersonsGraphNode, scale: number): number {
  return Math.max(3.4, node.radius * scale + 1.6);
}

function resolveGraphPalette(el: HTMLElement) {
  const cs = getComputedStyle(el);
  const root = getComputedStyle(document.documentElement);
  const pick = (token: string, fallback: string) =>
    cs.getPropertyValue(token).trim() || root.getPropertyValue(token).trim() || fallback;
  return {
    accent: pick("--xy-accent", "#c25e3e"),
    gold: pick("--xy-gold", "#b88a44"),
    muted: pick("--xy-text-muted", "#7a756f"),
    text: pick("--xy-text", "#1e1b18"),
    surface: pick("--xy-surface-raised", "#ffffff"),
    border: pick("--xy-hairline-strong", "rgba(128,128,128,0.28)"),
  };
}

export function mountCanvasPersonsGraph(opts: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  nodes: PersonsGraphNode[];
  edges: PersonsGraphEdge[];
  byId: Map<string, PersonsGraphNode>;
  neighbors: Map<string, Map<string, number>>;
  maxEdge: number;
  simulation: d3.Simulation<PersonsGraphNode, PersonsGraphEdge>;
  locked: boolean;
  onSelect: (id: string, trigger: HTMLCanvasElement) => void;
}): { actions: PersonsGraphActions; cleanup: () => void } {
  const { canvas, ctx, nodes, edges, byId, neighbors, maxEdge, simulation, locked, onSelect } = opts;
  const width = () => canvas.clientWidth || 800;
  const height = () => canvas.clientHeight || 440;
  const touchAllowed = () => canvas.dataset.locked !== "true";
  const allowGesture = (event: MouseEvent | TouchEvent | WheelEvent) =>
    touchAllowed() && !event.ctrlKey && (!("button" in event) || event.button === 0);

  let selection: string | null = null;
  let hover: string | null = null;
  let view = d3.zoomIdentity;
  let fitScale = 1;
  let palette = resolveGraphPalette(canvas);
  let draggingNode: PersonsGraphNode | null = null;
  let dragMoved = false;
  let rafPaint = 0;

  function computeLabels(): Map<string, LabelPlacement> {
    const active = selection ?? hover;
    const related = active ? neighbors.get(active) : undefined;
    const w = width();
    const h = height();
    const limit = Math.round(Math.max(8, w / 28) * Math.sqrt(Math.max(1, view.k / fitScale)));
    const occupied: LabelBounds[] = [];
    const placements = new Map<string, LabelPlacement>();
    const markers = nodes.map((item) => {
      const [x, y] = view.apply([item.x ?? 0, item.y ?? 0]);
      const radius = screenRadius(item, view.k);
      const halo = item.id === active || item.id === hover || item.tier === "high";
      return { item, x, y, radius: radius + (halo ? RING_GAP + 1 : 1) };
    });
    const priority = (id: string) => (id === active ? 2 : id === hover ? 1 : 0);
    const candidates = markers.filter(
      ({ item, x, y }) => x >= 0 && x <= w && y >= 0 && y <= h && (!active || priority(item.id) || related?.has(item.id)),
    );
    if (active) {
      candidates.sort(
        (l, r) => priority(r.item.id) - priority(l.item.id) || (related?.get(r.item.id) ?? 0) - (related?.get(l.item.id) ?? 0),
      );
    }

    for (const marker of candidates) {
      if (placements.size >= limit) break;
      const { item, radius, x, y } = marker;
      const hasBadge = priority(item.id) > 0;
      const halfWidth = item.labelWidth / 2 - (hasBadge ? 0 : 3);
      const halfHeight = LABEL_HEIGHT / 2;
      const important = hasBadge || related?.has(item.id) || item.tier === "high";
      const clearances = important ? [4, 12, 22, 36, 54] : [4];
      if (related?.has(item.id)) clearances.push(70, 86);
      const dirs = important ? LABEL_DIRECTIONS : LABEL_AXES;
      for (const clearance of clearances) {
        let placed = false;
        for (const [dirX, dirY] of dirs) {
          const gap = radius + clearance;
          const dx = dirX * gap + Math.sign(dirX) * halfWidth;
          const dy = dirY * gap + Math.sign(dirY) * halfHeight;
          const box = { left: x + dx - halfWidth, right: x + dx + halfWidth, top: y + dy - halfHeight, bottom: y + dy + halfHeight };
          if (box.left < 6 || box.right > w - 6 || box.top < 6 || box.bottom > h - 6) continue;
          if (occupied.some((o) => box.left < o.right + 2 && box.right > o.left - 2 && box.top < o.bottom + 2 && box.bottom > o.top - 2)) continue;
          if (
            markers.some((o) => {
              const hx = Math.max(box.left - o.x, o.x - box.right, 0);
              const hy = Math.max(box.top - o.y, o.y - box.bottom, 0);
              return hx * hx + hy * hy < o.radius * o.radius;
            })
          ) {
            continue;
          }
          occupied.push(box);
          const placement: LabelPlacement = { x: x + dx, y: y + dy };
          if (clearance > 4) {
            placement.leader = [x + dirX * (radius + 1), y + dirY * (radius + 1), x + dirX * (gap - 1), y + dirY * (gap - 1)];
          }
          placements.set(item.id, placement);
          placed = true;
          break;
        }
        if (placed) break;
      }
    }
    return placements;
  }

  const paintNow = () => {
    rafPaint = 0;
    const w = width();
    const h = height();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const activeId = selection ?? hover;
    const related = activeId ? neighbors.get(activeId) : undefined;
    const hasHighlight = Boolean(activeId);

    ctx.lineCap = "round";
    for (const link of edges) {
      const [x1, y1] = view.apply([link.source.x ?? 0, link.source.y ?? 0]);
      const [x2, y2] = view.apply([link.target.x ?? 0, link.target.y ?? 0]);
      const isRel = hasHighlight && (link.source.id === activeId || link.target.id === activeId);
      ctx.strokeStyle = isRel ? palette.accent : palette.muted;
      ctx.globalAlpha = isRel ? 0.92 : hasHighlight ? 0.14 : 0.44;
      ctx.lineWidth = (0.55 + Math.sqrt(link.weight / maxEdge) * 2.55) * (isRel ? 1.15 : 1);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;

    const labels = computeLabels();
    for (const item of nodes) {
      const [sx, sy] = view.apply([item.x ?? 0, item.y ?? 0]);
      const r = screenRadius(item, view.k);
      const isActive = item.id === activeId;
      const isRel = Boolean(related?.has(item.id));
      const dimmed = hasHighlight && !isActive && !isRel;
      const tone = item.tier === "high" ? palette.accent : item.tier === "medium" ? palette.gold : palette.muted;

      if (isActive || isRel || item.tier === "high") {
        ctx.beginPath();
        ctx.arc(sx, sy, r + RING_GAP, 0, Math.PI * 2);
        ctx.strokeStyle = isActive ? palette.accent : tone;
        ctx.globalAlpha = dimmed ? 0.12 : isActive ? 0.85 : 0.34;
        ctx.lineWidth = isActive ? 1.8 : 1;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fillStyle = tone;
      ctx.globalAlpha = dimmed ? 0.22 : item.tier === "low" ? 0.8 : 0.96;
      ctx.fill();
      ctx.strokeStyle = palette.surface;
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.font = "500 11px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const item of nodes) {
      const placement = labels.get(item.id);
      if (!placement) continue;
      const isActive = item.id === activeId;
      if (placement.leader) {
        const [lx1, ly1, lx2, ly2] = placement.leader;
        ctx.strokeStyle = isActive ? palette.accent : palette.muted;
        ctx.globalAlpha = isActive ? 0.72 : 0.36;
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(lx1, ly1);
        ctx.lineTo(lx2, ly2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      const halfW = item.labelWidth / 2;
      const halfH = LABEL_HEIGHT / 2;
      ctx.fillStyle = palette.surface;
      ctx.globalAlpha = isActive ? 0.96 : 0.86;
      ctx.beginPath();
      ctx.roundRect(placement.x - halfW, placement.y - halfH, item.labelWidth, LABEL_HEIGHT, 5);
      ctx.fill();
      ctx.strokeStyle = isActive ? palette.accent : palette.border;
      ctx.lineWidth = isActive ? 1.2 : 0.75;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = isActive ? palette.accent : palette.text;
      ctx.fillText(item.name || item.id, placement.x, placement.y + 0.5);
    }
    ctx.restore();
  };

  const schedulePaint = () => {
    if (!rafPaint) rafPaint = window.requestAnimationFrame(paintNow);
  };

  const pickNodeAt = (clientX: number, clientY: number): PersonsGraphNode | null => {
    const rect = canvas.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    let best: PersonsGraphNode | null = null;
    let bestDist = Infinity;
    for (const item of nodes) {
      const [sx, sy] = view.apply([item.x ?? 0, item.y ?? 0]);
      const hitR = Math.max(12, screenRadius(item, view.k) + 6);
      const dist = Math.hypot(sx - px, sy - py);
      if (dist <= hitR && dist < bestDist) {
        best = item;
        bestDist = dist;
      }
    }
    return best;
  };

  simulation.on("tick", schedulePaint);

  const canvasSel = d3.select(canvas);
  const zoom = d3
    .zoom<HTMLCanvasElement, unknown>()
    .extent(() => [[0, 0], [width(), height()]])
    .filter((ev) => !draggingNode && allowGesture(ev))
    .on("zoom", ({ transform }: d3.D3ZoomEvent<HTMLCanvasElement, unknown>) => {
      view = transform;
      schedulePaint();
    });
  canvasSel.call(zoom).on("dblclick.zoom", null);

  const onPointerDown = (e: PointerEvent) => {
    if (!touchAllowed() || e.button !== 0) return;
    const hit = pickNodeAt(e.clientX, e.clientY);
    if (!hit) return;
    draggingNode = hit;
    dragMoved = false;
    hit.fx = hit.x;
    hit.fy = hit.y;
    canvas.setPointerCapture?.(e.pointerId);
    e.stopPropagation();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (draggingNode) {
      dragMoved = true;
      const rect = canvas.getBoundingClientRect();
      const [gx, gy] = view.invert([e.clientX - rect.left, e.clientY - rect.top]);
      draggingNode.fx = gx;
      draggingNode.fy = gy;
      simulation.alphaTarget(0.22).restart();
      schedulePaint();
      return;
    }
    if (e.pointerType === "touch") return;
    const hit = pickNodeAt(e.clientX, e.clientY);
    const nextHover = hit?.id ?? null;
    canvas.style.cursor = hit ? "pointer" : "grab";
    if (nextHover !== hover) {
      hover = nextHover;
      schedulePaint();
    }
  };

  const onPointerUp = (e: PointerEvent) => {
    if (draggingNode) {
      const finished = draggingNode;
      draggingNode = null;
      finished.fx = null;
      finished.fy = null;
      simulation.alphaTarget(0);
      canvas.releasePointerCapture?.(e.pointerId);
      if (!dragMoved) onSelect(finished.id, canvas);
      return;
    }
    if (e.pointerType === "touch" && !locked) {
      const hit = pickNodeAt(e.clientX, e.clientY);
      if (hit) onSelect(hit.id, canvas);
    }
  };

  const onPointerLeave = () => {
    if (hover) {
      hover = null;
      schedulePaint();
    }
  };

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointerleave", onPointerLeave);

  const fit = () => {
    const x0 = Math.min(...nodes.map((item) => (item.x ?? 0) - item.radius));
    const x1 = Math.max(...nodes.map((item) => (item.x ?? 0) + item.radius));
    const y0 = Math.min(...nodes.map((item) => (item.y ?? 0) - item.radius));
    const y1 = Math.max(...nodes.map((item) => (item.y ?? 0) + item.radius));
    const margin = width() < 450 ? 22 : 28;
    fitScale = Math.min(
      1.45,
      Math.max(1, width() - margin * 2) / Math.max(1, x1 - x0),
      Math.max(1, height() - margin * 2) / Math.max(1, y1 - y0),
    );
    zoom.scaleExtent([Math.min(0.22, fitScale), 3.5]);
    canvasSel.call(
      zoom.transform,
      d3.zoomIdentity.translate(width() / 2, height() / 2).scale(fitScale).translate(-(x0 + x1) / 2, -(y0 + y1) / 2),
    );
  };
  fit();
  paintNow();

  let size = [width(), height()];
  const resize = () => {
    if (size[0] === width() && size[1] === height()) return;
    size = [width(), height()];
    fit();
  };
  const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
  observer?.observe(canvas);
  window.addEventListener("resize", resize);

  const themeObs = new MutationObserver(() => {
    palette = resolveGraphPalette(canvas);
    schedulePaint();
  });
  themeObs.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-accent", "data-xuanyu-tone", "style"],
  });

  return {
    actions: {
      fit,
      zoom: (factor) => canvasSel.call(zoom.scaleBy, factor),
      select: (id) => {
        selection = id;
        schedulePaint();
        const item = id ? byId.get(id) : undefined;
        if (!item) return;
        const [sx, sy] = view.apply([item.x ?? 0, item.y ?? 0]);
        const inset = screenRadius(item, view.k) + RING_GAP + 8;
        if (sx < inset || sx > width() - inset || sy < inset || sy > height() - inset) {
          canvasSel.call(zoom.translateTo, item.x ?? 0, item.y ?? 0);
        }
      },
    },
    cleanup: () => {
      if (rafPaint) window.cancelAnimationFrame(rafPaint);
      observer?.disconnect();
      themeObs.disconnect();
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointerleave", onPointerLeave);
      canvasSel.on(".zoom", null);
    },
  };
}
