import { useEffect, useLayoutEffect, useRef, useState } from "react";
import * as d3 from "d3";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { ViewportControls } from "@/components/shared/ViewportControls";
import { Card } from "@/components/ui/card";
import type { PersonsGraphData } from "./dataService";
import {
  mountCanvasPersonsGraph,
  type PersonsGraphActions,
  type PersonsGraphEdge,
  type PersonsGraphNode,
} from "./charts/personsCanvasEngine";

function getCanvas2d(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  if (!canvas || typeof canvas.getContext !== "function") return null;
  if (typeof navigator !== "undefined" && /jsdom|happy-dom/i.test(navigator.userAgent)) return null;
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
}

export function XuanShiPersonsGraph({ data, selectedId, phone, loading, onSelect }: {
  data: PersonsGraphData | undefined;
  selectedId: string | null;
  phone: boolean;
  loading: boolean;
  onSelect: (id: string, trigger: HTMLCanvasElement | SVGSVGElement) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const actions = useRef<PersonsGraphActions>(null);
  const [unlocked, setUnlocked] = useState(false);
  const [canUseCanvas, setCanUseCanvas] = useState(false);
  const locked = phone && !unlocked;
  const hasGraph = Boolean(data?.nodes.length);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const svgEl = svgRef.current;
    if (!data?.nodes.length) return;
    const ctx = getCanvas2d(canvas);
    const useCanvas = Boolean(ctx && canvas);
    setCanUseCanvas(useCanvas);
    const hostEl = (useCanvas ? canvas : svgEl) as (HTMLCanvasElement | SVGSVGElement | null);
    if (!hostEl) return;

    const maxWeight = Math.max(1, ...data.nodes.map((node) => node.weight));
    const nodes: PersonsGraphNode[] = data.nodes.map((node) => ({
      ...node,
      radius: 5 + Math.sqrt(node.weight / maxWeight) * 19,
      labelWidth: Array.from(node.name || node.id).reduce(
        (width, ch) => width + (/^[ -~]$/.test(ch) ? 7 : 12),
        12,
      ),
      tier: node.weight > maxWeight * 0.45 ? "high" : node.weight > maxWeight * 0.18 ? "medium" : "low",
    }));
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const edges: PersonsGraphEdge[] = data.edges.flatMap((edge) => {
      const source = byId.get(edge.source);
      const target = byId.get(edge.target);
      return source && target ? [{ source, target, weight: edge.weight }] : [];
    });
    const maxEdge = Math.max(1, ...edges.map((edge) => edge.weight));
    const neighbors = new Map(nodes.map((node) => [node.id, new Map<string, number>()]));
    for (const { source, target, weight } of edges) {
      neighbors.get(source.id)?.set(target.id, weight);
      neighbors.get(target.id)?.set(source.id, weight);
    }

    const width = () => hostEl.clientWidth || 800;
    const height = () => hostEl.clientHeight || 440;
    const aspect = width() / Math.max(1, height());
    const xStrength = phone ? 0.042 : aspect < 1.35 ? 0.044 : 0.028;
    const yStrength = phone ? 0.038 : aspect < 1.35 ? 0.038 : 0.046;

    const simulation = d3
      .forceSimulation(nodes)
      .force("link", d3.forceLink<PersonsGraphNode, PersonsGraphEdge>(edges).distance((link) => 42 + 108 / (link.weight + 1)))
      .force("charge", d3.forceManyBody().strength(-155))
      .force("x", d3.forceX().strength(xStrength))
      .force("y", d3.forceY().strength(yStrength))
      .force("collision", d3.forceCollide<PersonsGraphNode>().radius((item) => item.radius + 15))
      .stop()
      .tick(140);

    if (useCanvas && ctx && canvas) {
      const mounted = mountCanvasPersonsGraph({
        canvas,
        ctx,
        nodes,
        edges,
        byId,
        neighbors,
        maxEdge,
        simulation,
        locked,
        onSelect,
      });
      actions.current = mounted.actions;
      return () => {
        actions.current = null;
        simulation.stop();
        mounted.cleanup();
      };
    }

    if (!svgEl) return () => { simulation.stop(); };
    const svgSel = d3.select(svgEl);
    svgSel.selectAll("*").remove();
    const layer = svgSel.append("g").attr("class", "xuanshi-person-graph-layer");
    const edgeSel = layer.append("g").selectAll("line").data(edges).join("line")
      .attr("class", "xuanshi-person-edge")
      .attr("x1", (l) => l.source.x ?? 0).attr("y1", (l) => l.source.y ?? 0)
      .attr("x2", (l) => l.target.x ?? 0).attr("y2", (l) => l.target.y ?? 0);
    const nodeSel = layer.append("g").selectAll<SVGGElement, PersonsGraphNode>("g").data(nodes).join("g")
      .attr("class", "xuanshi-person-node")
      .attr("transform", (n) => `translate(${n.x ?? 0},${n.y ?? 0})`)
      .on("click", (_, item) => onSelect(item.id, svgEl));
    nodeSel.append("title").text((item) => `${item.name || item.id} · 加权共现度 ${item.weight}`);
    const dotSel = nodeSel.append("circle").attr("class", "xuanshi-person-dot").attr("r", (n) => n.radius);
    const labelSel = nodeSel.append("g").attr("class", "xuanshi-person-label");
    labelSel.append("text").text((item) => item.name || item.id);

    let svgSelection: string | null = null;
    let svgHover: string | null = null;
    const syncSvgHighlight = () => {
      const activeId = svgSelection ?? svgHover;
      const rel = activeId ? neighbors.get(activeId) : undefined;
      layer.attr("data-highlight", activeId ? "true" : null);
      nodeSel
        .attr("data-active", (n) => (n.id === activeId ? "true" : null))
        .attr("data-selected", (n) => (n.id === svgSelection ? "true" : null))
        .attr("data-hovered", (n) => (n.id === svgHover ? "true" : null))
        .attr("data-related", (n) => (rel?.has(n.id) ? "true" : null));
      edgeSel.attr("data-related", (l) => (l.source.id === activeId || l.target.id === activeId ? "true" : null));
      labelSel.attr("data-visible", (n) => (n.id === activeId || rel?.has(n.id) ? "true" : null));
    };
    dotSel
      .on("pointerenter", (ev: PointerEvent, item) => {
        if (ev.pointerType === "touch") return;
        svgHover = item.id;
        syncSvgHighlight();
      })
      .on("pointerleave", () => {
        svgHover = null;
        syncSvgHighlight();
      });
    const svgZoom = d3.zoom<SVGSVGElement, unknown>()
      .extent(() => [[0, 0], [width(), height()]])
      .on("zoom", ({ transform }) => {
        layer.attr("transform", transform.toString());
      });
    svgSel.call(svgZoom);
    const fitSvg = () => {
      const x0 = Math.min(...nodes.map((n) => (n.x ?? 0) - n.radius));
      const x1 = Math.max(...nodes.map((n) => (n.x ?? 0) + n.radius));
      const y0 = Math.min(...nodes.map((n) => (n.y ?? 0) - n.radius));
      const y1 = Math.max(...nodes.map((n) => (n.y ?? 0) + n.radius));
      const scale = Math.min(1.45, Math.max(1, width() - 56) / Math.max(1, x1 - x0), Math.max(1, height() - 56) / Math.max(1, y1 - y0));
      svgSel.call(svgZoom.transform, d3.zoomIdentity.translate(width() / 2, height() / 2).scale(scale).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
    };
    fitSvg();
    actions.current = {
      fit: fitSvg,
      zoom: (factor) => svgSel.call(svgZoom.scaleBy, factor),
      select: (id) => {
        svgSelection = id;
        syncSvgHighlight();
      },
    };
    return () => {
      actions.current = null;
      simulation.stop();
      svgSel.on(".zoom", null);
      svgSel.selectAll("*").remove();
    };
  }, [data, locked, onSelect, phone]);

  useEffect(() => {
    actions.current?.select(selectedId);
  }, [data, phone, selectedId]);

  return (
    <Card as="section" variant="default" className="xuanshi-person-card xuanshi-person-atlas" aria-label="共现图谱" aria-busy={loading}>
      <SectionHeader
        className="xuanshi-person-graph-head"
        title="共现图谱"
        titleAs="h2"
        action={
          <div className="xuanshi-viewport-pill">
            <ViewportControls
              subject="图谱"
              disabled={!hasGraph}
              pan={phone ? { enabled: !locked, toggle: () => setUnlocked((v) => !v) } : undefined}
              onZoom={(factor) => actions.current?.zoom(factor)}
              onFit={() => actions.current?.fit()}
            />
          </div>
        }
      />
      <div className="xuanshi-person-plot relative">
        <canvas
          ref={canvasRef}
          className={canUseCanvas ? "xuanshi-person-canvas block size-full" : "sr-only"}
          role={canUseCanvas ? "img" : undefined}
          aria-label={canUseCanvas ? "人物共现关系图" : undefined}
          aria-hidden={!canUseCanvas || undefined}
          data-locked={locked}
          tabIndex={canUseCanvas ? -1 : undefined}
        />
        <svg
          ref={svgRef}
          className={canUseCanvas ? "sr-only" : "xuanshi-person-canvas"}
          role={!canUseCanvas ? "img" : undefined}
          aria-label={!canUseCanvas ? "人物共现关系图" : undefined}
          aria-hidden={canUseCanvas || undefined}
          data-locked={locked}
          tabIndex={!canUseCanvas ? -1 : undefined}
        />
        {!hasGraph && (
          <div className="xuanshi-person-plot-feedback">
            <ResultFeedback
              compact
              loading={loading}
              loadingText="正在载入共现图谱…"
              empty={data && !loading ? "当前门槛下暂无共现关系。" : undefined}
            />
          </div>
        )}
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
