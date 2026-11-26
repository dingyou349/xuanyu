import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ViewportControls } from "@/components/shared/ViewportControls";
import { Card } from "@/components/ui/card";
import type { PersonNodeItem, PersonsGraphData } from "./dataService";

type GraphNode = PersonNodeItem & d3.SimulationNodeDatum & { radius: number; labelWidth: number };
type GraphEdge = { source: GraphNode; target: GraphNode; weight: number };
type LabelBounds = { left: number; top: number; right: number; bottom: number };
type LabelPlacement = { x: number; y: number; leader?: string };
type GraphActions = {
  fit: () => void;
  zoom: (factor: number) => void;
  select: (id: string | null) => void;
};

const LABEL_HEIGHT = 19;
const RING_GAP = 3;
const LABEL_AXES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const diagonal = Math.SQRT1_2;
const LABEL_DIRECTIONS = [...LABEL_AXES,
  [diagonal, diagonal], [diagonal, -diagonal], [-diagonal, -diagonal], [-diagonal, diagonal],
] as const;

function screenRadius(node: GraphNode, scale: number) {
  return Math.max(3.4, node.radius * scale + 1.6);
}

export function XuanShiPersonsGraph({ data, selectedId, phone, loading, onSelect }: {
  data: PersonsGraphData | undefined;
  selectedId: string | null;
  phone: boolean;
  loading: boolean;
  onSelect: (id: string, trigger: SVGSVGElement) => void;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const actions = useRef<GraphActions>(null);
  const [unlocked, setUnlocked] = useState(false);
  const locked = phone && !unlocked;
  const hasGraph = Boolean(data?.nodes.length);

  useEffect(() => {
    const element = svgRef.current;
    if (!element || !data?.nodes.length) return;

    const maxWeight = Math.max(1, ...data.nodes.map(node => node.weight));
    const nodes: GraphNode[] = data.nodes.map(node => ({
      ...node,
      radius: 5 + Math.sqrt(node.weight / maxWeight) * 19,
      labelWidth: Array.from(node.name || node.id).reduce(
        (width, character) => width + (/^[ -~]$/.test(character) ? 7 : 12), 12),
    }));
    const byId = new Map(nodes.map(node => [node.id, node]));
    const edges: GraphEdge[] = data.edges.flatMap(edge => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      return source && target ? [{ source, target, weight: edge.weight }] : [];
    });
    const maxEdge = Math.max(1, ...edges.map(edge => edge.weight));
    const neighbors = new Map(nodes.map(node => [node.id, new Map<string, number>()]));
    for (const { source, target, weight } of edges) {
      neighbors.get(source.id)?.set(target.id, weight);
      neighbors.get(target.id)?.set(source.id, weight);
    }

    const svg = d3.select(element);
    const layer = svg.append("g").attr("class", "xuanshi-person-graph-layer");
    const width = () => element.clientWidth || 800;
    const height = () => element.clientHeight || 440;
    const touchAllowed = () => element.dataset.locked !== "true";
    const allowGesture = (event: MouseEvent | TouchEvent | WheelEvent) => (
      touchAllowed() && !event.ctrlKey && (!("button" in event) || event.button === 0)
    );
    const edge = layer.append("g").selectAll("line").data(edges)
      .join("line")
      .attr("class", "xuanshi-person-edge")
      .attr("vector-effect", "non-scaling-stroke")
      .attr("stroke-width", link => 0.55 + Math.sqrt(link.weight / maxEdge) * 2.55);
    edge.append("title").text(link => `${link.source.name || link.source.id} 与 ${link.target.name || link.target.id} · 共现 ${link.weight} 次`);

    const node = layer.append("g").selectAll<SVGGElement, GraphNode>("g").data(nodes)
      .join("g")
      .attr("class", "xuanshi-person-node")
      .attr("data-weight", item => item.weight > maxWeight * 0.45 ? "high" : item.weight > maxWeight * 0.18 ? "medium" : "low")
      .on("click", (_, item) => onSelect(item.id, element));
    const leader = node.append("path")
      .attr("class", "xuanshi-person-leader")
      .attr("vector-effect", "non-scaling-stroke");
    const ring = node.append("circle")
      .attr("class", "xuanshi-person-ring")
      .attr("vector-effect", "non-scaling-stroke");
    const dot = node.append("circle")
      .attr("class", "xuanshi-person-dot")
      .attr("vector-effect", "non-scaling-stroke");
    const label = node.append("g").attr("class", "xuanshi-person-label");
    label.append("rect")
      .attr("x", item => -item.labelWidth / 2)
      .attr("y", -LABEL_HEIGHT / 2)
      .attr("width", item => item.labelWidth)
      .attr("height", LABEL_HEIGHT)
      .attr("rx", 5);
    label.append("text")
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "central")
      .text(item => item.name || item.id);
    node.append("title").text(item => `${item.name || item.id} · 加权共现度 ${item.weight}`);

    let selection: string | null = null;
    let hover: string | null = null;
    let view = d3.zoomIdentity;
    let fitScale = 1;

    function resizeMarkers() {
      dot.attr("r", item => screenRadius(item, view.k) / view.k);
      ring.attr("r", item => (screenRadius(item, view.k) + RING_GAP) / view.k);
    }
    resizeMarkers();

    function placeLabels() {
      const active = selection ?? hover;
      const related = active ? neighbors.get(active) : undefined;
      const w = width();
      const h = height();
      const limit = Math.round(Math.max(7, w / 30) * Math.sqrt(Math.max(1, view.k / fitScale)));
      const occupied: LabelBounds[] = [];
      const placements = new Map<string, LabelPlacement>();
      const markers = nodes.map(item => {
        const [x, y] = view.apply([item.x ?? 0, item.y ?? 0]);
        const radius = screenRadius(item, view.k);
        const halo = item.id === active || item.id === hover || item.weight > maxWeight * 0.45;
        return { item, x, y, radius: radius + (halo ? RING_GAP + 1 : 1) };
      });
      // Lay out labels in viewport pixels, using the same bounds for the name plate and its text.
      const priority = (id: string) => id === active ? 2 : id === hover ? 1 : 0;
      const candidates = markers.filter(({ item, x, y }) => x >= 0 && x <= w && y >= 0 && y <= h
        && (!active || priority(item.id) || related?.has(item.id)));
      if (active) candidates.sort((left, right) => priority(right.item.id) - priority(left.item.id)
        || (related?.get(right.item.id) ?? 0) - (related?.get(left.item.id) ?? 0));

      for (const marker of candidates) {
        if (placements.size >= limit) break;
        const { item, radius, x, y } = marker;
        const hasBadge = priority(item.id) > 0;
        const halfWidth = item.labelWidth / 2 - (hasBadge ? 0 : 3);
        const halfHeight = LABEL_HEIGHT / 2;
        const important = hasBadge || related?.has(item.id) || item.weight > maxWeight * 0.45;
        const clearances = important ? [4, 12, 22, 36, 54] : [4];
        if (related?.has(item.id)) clearances.push(70, 86);
        const directions = important ? LABEL_DIRECTIONS : LABEL_AXES;
        const positions = clearances.flatMap(clearance => directions.map(([dirX, dirY]) => ({ dirX, dirY, clearance })));
        for (const { dirX, dirY, clearance } of positions) {
          const gap = radius + clearance;
          const dx = dirX * gap + Math.sign(dirX) * halfWidth;
          const dy = dirY * gap + Math.sign(dirY) * halfHeight;
          const box = { left: x + dx - halfWidth, right: x + dx + halfWidth,
            top: y + dy - halfHeight, bottom: y + dy + halfHeight };
          if (box.left < 6 || box.right > w - 6 || box.top < 6 || box.bottom > h - 6) continue;
          if (occupied.some(other => box.left < other.right + 2 && box.right > other.left - 2
            && box.top < other.bottom + 2 && box.bottom > other.top - 2)) continue;
          if (markers.some(other => {
            const horizontal = Math.max(box.left - other.x, other.x - box.right, 0);
            const vertical = Math.max(box.top - other.y, other.y - box.bottom, 0);
            return horizontal ** 2 + vertical ** 2 < other.radius ** 2;
          })) continue;
          occupied.push(box);
          const placement: LabelPlacement = { x: dx / view.k, y: dy / view.k };
          if (clearance > 4) {
            const start = (radius + 1) / view.k;
            const end = (gap - 1) / view.k;
            placement.leader = `M${dirX * start},${dirY * start} L${dirX * end},${dirY * end}`;
          }
          placements.set(item.id, placement);
          break;
        }
      }
      label.attr("data-visible", item => placements.has(item.id) ? "true" : null)
        .attr("transform", item => {
          const placement = placements.get(item.id);
          return placement ? `translate(${placement.x},${placement.y}) scale(${1 / view.k})` : null;
        });
      leader.attr("d", item => placements.get(item.id)?.leader ?? null);
    }

    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .extent(() => [[0, 0], [width(), height()]])
      .filter(allowGesture)
      .on("zoom", ({ transform }: d3.D3ZoomEvent<SVGSVGElement, unknown>) => {
        const scaleChanged = view.k !== transform.k;
        view = transform;
        layer.attr("transform", transform.toString());
        if (scaleChanged) resizeMarkers();
        placeLabels();
      });
    svg.call(zoom).on("dblclick.zoom", null);

    const highlight = () => {
      const id = selection ?? hover;
      const related = id ? neighbors.get(id) : undefined;
      layer.attr("data-highlight", id ? "true" : null);
      node.attr("data-active", item => item.id === id ? "true" : null)
        .attr("data-selected", item => item.id === selection ? "true" : null)
        .attr("data-hovered", item => item.id === hover ? "true" : null)
        .attr("data-related", item => related?.has(item.id) ? "true" : null);
      edge.attr("data-related", item => item.source.id === id || item.target.id === id ? "true" : null);
      placeLabels();
    };
    dot.on("pointerenter", (event: PointerEvent, item) => {
      if (event.pointerType === "touch") return;
      hover = item.id;
      highlight();
    }).on("pointerleave", () => {
      if (!hover) return;
      hover = null;
      highlight();
    });

    const paint = () => {
      edge.attr("x1", link => link.source.x ?? 0).attr("y1", link => link.source.y ?? 0)
        .attr("x2", link => link.target.x ?? 0).attr("y2", link => link.target.y ?? 0);
      node.attr("transform", item => `translate(${item.x},${item.y})`);
      placeLabels();
    };
    const simulation = d3.forceSimulation(nodes)
      .force("link", d3.forceLink<GraphNode, GraphEdge>(edges).distance(link => 45 + 120 / (link.weight + 1)))
      .force("charge", d3.forceManyBody().strength(-165))
      .force("x", d3.forceX().strength(phone ? 0.032 : 0.018))
      .force("y", d3.forceY().strength(phone ? 0.043 : 0.05))
      .force("collision", d3.forceCollide<GraphNode>().radius(item => item.radius + 17))
      .stop()
      .tick(130)
      .on("tick", paint);
    paint();

    node.call(d3.drag<SVGGElement, GraphNode>()
      .filter(allowGesture)
      .clickDistance(5)
      .on("start", (event, item) => {
        if (!event.active) simulation.alphaTarget(0.22).restart();
        item.fx = item.x;
        item.fy = item.y;
      })
      .on("drag", (event, item) => { item.fx = event.x; item.fy = event.y; })
      .on("end", (event, item) => {
        if (!event.active) simulation.alphaTarget(0);
        item.fx = null;
        item.fy = null;
      }));
    // D3 assigns touch-action on drag targets. The viewport controls it so swipes scroll the page while locked.
    node.style("touch-action", null);
    const pickNearbyNode = (event: MouseEvent) => {
      const [x, y] = view.invert(d3.pointer(event, element));
      const near = d3.least(nodes, item => Math.hypot((item.x ?? 0) - x, (item.y ?? 0) - y));
      if (near && Math.hypot((near.x ?? 0) - x, (near.y ?? 0) - y) * view.k <= 12) onSelect(near.id, element);
    };
    if (phone) svg.on("click.pick", (event: MouseEvent) => {
      if (event.target === element) pickNearbyNode(event);
    });

    const fit = () => {
      const x0 = Math.min(...nodes.map(item => (item.x ?? 0) - item.radius));
      const x1 = Math.max(...nodes.map(item => (item.x ?? 0) + item.radius));
      const y0 = Math.min(...nodes.map(item => (item.y ?? 0) - item.radius));
      const y1 = Math.max(...nodes.map(item => (item.y ?? 0) + item.radius));
      const margin = width() < 450 ? 23 : 34;
      fitScale = Math.min(1.22, Math.max(1, width() - margin * 2) / (x1 - x0), Math.max(1, height() - margin * 2) / (y1 - y0));
      zoom.scaleExtent([Math.min(0.22, fitScale), 3.5]);
      svg.call(zoom.transform, d3.zoomIdentity
        .translate(width() / 2, height() / 2)
        .scale(fitScale)
        .translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    };
    fit();
    let size = [width(), height()];
    const resize = () => {
      if (size[0] === width() && size[1] === height()) return;
      size = [width(), height()];
      fit();
    };
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(resize) : null;
    observer?.observe(element);
    window.addEventListener("resize", resize);
    actions.current = {
      fit,
      zoom: factor => svg.call(zoom.scaleBy, factor),
      select: id => {
        selection = id;
        highlight();
        const item = id ? byId.get(id) : undefined;
        if (!item) return;
        const x = item.x ?? 0;
        const y = item.y ?? 0;
        const [screenX, screenY] = view.apply([x, y]);
        const inset = screenRadius(item, view.k) + RING_GAP + 8;
        if (screenX < inset || screenX > width() - inset || screenY < inset || screenY > height() - inset) {
          svg.call(zoom.translateTo, x, y);
        }
      },
    };
    return () => {
      actions.current = null;
      simulation.stop();
      observer?.disconnect();
      window.removeEventListener("resize", resize);
      svg.on(".zoom", null).on(".pick", null);
      layer.remove();
    };
  }, [data, onSelect, phone]);

  useEffect(() => { actions.current?.select(selectedId); }, [data, phone, selectedId]);

  return (
    <Card as="section" variant="default" className="xuanshi-person-card xuanshi-person-atlas" aria-label="共现图谱" aria-busy={loading}>
      <SectionHeader className="xuanshi-person-graph-head" title="共现图谱" titleAs="h2"
        action={<ViewportControls subject="图谱" disabled={!hasGraph}
          pan={phone ? { enabled: !locked, toggle: () => setUnlocked(value => !value) } : undefined}
          onZoom={factor => actions.current?.zoom(factor)} onFit={() => actions.current?.fit()} />}
      />
      <div className="xuanshi-person-plot">
        <svg ref={svgRef} className="xuanshi-person-canvas" role="img" aria-label="人物共现关系图" data-locked={locked} tabIndex={-1} />
        {!hasGraph && <div className="xuanshi-person-plot-feedback"><ResultFeedback compact
          loading={loading} loadingText="正在载入共现图谱…"
          empty={data && !loading ? "当前门槛下暂无共现关系。" : undefined} /></div>}
      </div>
      <footer className="xuanshi-person-legend">
        <div className="xuanshi-person-legend-key" aria-label="加权共现度颜色">
          <span>共现度</span>
          <span><i data-weight="high" aria-hidden="true" />高</span>
          <span><i data-weight="medium" aria-hidden="true" />中</span>
          <span><i data-weight="low" aria-hidden="true" />低</span>
        </div>
        <span>{phone && !locked ? "拖动或双指缩放图谱，锁定后可继续滚动页面。" : "点越大，共现度越高。实线越粗，共现次数越多。"}</span>
      </footer>
    </Card>
  );
}
