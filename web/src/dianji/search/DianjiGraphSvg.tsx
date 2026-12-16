import React from "react";
import { rareSafeText } from "../../platform/rareChars";
import { DIANJI_ENTITY_KIND_LABELS } from "../dianjiEntities";
import type { DianjiGraphLayout, DianjiGraphLayoutNode } from "../dianjiGraph";

export const GRAPH_FS = 11;

const KIND_TEXT: Record<string, string> = {
  ...DIANJI_ENTITY_KIND_LABELS,
  source: "出自的书",
};

/** Screen-reader label for a radial graph node (full word + co-occurrence count + shortest clause). */
export function nodeLabel(
  n: Pick<DianjiGraphLayoutNode, "kind" | "word" | "paras" | "clause">,
  centerWord: string,
): string {
  const kind = KIND_TEXT[n.kind] || "";
  if (n.kind === "source") {
    return `${kind}《${n.word}》：「${centerWord}」在这本书里 ${n.paras} 段`;
  }
  return `${kind}「${n.word}」：与「${centerWord}」同段 ${n.paras} 段${n.clause ? `，原文「${n.clause}」` : ""}`;
}

function NodeShape({ n }: { n: DianjiGraphLayoutNode }) {
  const r = n.r;
  if (n.kind === "person") {
    return <circle className="xy-dj-graph-shape" cx={n.x} cy={n.y} r={r} />;
  }
  if (n.kind === "book" || n.kind === "source") {
    const s = r * 1.6;
    return (
      <rect
        className="xy-dj-graph-shape"
        x={n.x - s / 2}
        y={n.y - s / 2}
        width={s}
        height={s}
        rx={1.5}
      />
    );
  }
  const d = r * 1.25;
  return (
    <polygon
      className="xy-dj-graph-shape"
      points={`${n.x},${n.y - d} ${n.x + d},${n.y} ${n.x},${n.y + d} ${n.x - d},${n.y}`}
    />
  );
}

export interface DianjiGraphSvgProps {
  q: string;
  layout: DianjiGraphLayout;
  centerSub: string;
  selectedId: string;
  onSelectId: (next: string) => void;
  onNodeClick: (n: DianjiGraphLayoutNode, detail: number) => void;
  onNodeDoubleClick: (n: DianjiGraphLayoutNode) => void;
}

export function DianjiGraphSvg({
  q,
  layout,
  centerSub,
  selectedId,
  onSelectId,
  onNodeClick,
  onNodeDoubleClick,
}: DianjiGraphSvgProps) {
  return (
    <svg
      className={`xy-dj-graph-svg xuanyu-script-keep${selectedId ? " has-pick" : ""}`}
      viewBox={`0 0 ${layout.w} ${layout.h}`}
      width={layout.w}
      height={layout.h}
      role="group"
      aria-label={`以「${q}」为中心的 ${layout.nodes.length} 个节点`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onSelectId("");
      }}
    >
      {layout.edges.map((edge) => {
        const target = layout.nodes.find((x) => x.id === edge.id);
        const isOn = selectedId === edge.id;
        return (
          <line
            key={`l-${edge.id}`}
            className={`xy-dj-graph-edge${target?.kind === "source" ? " is-source" : ""}${isOn ? " is-on" : ""}`}
            x1={edge.x1}
            y1={edge.y1}
            x2={edge.x2}
            y2={edge.y2}
            strokeWidth={isOn ? edge.width + 1.5 : edge.width}
          />
        );
      })}

      {layout.edges
        .filter((e) => e.label)
        .map((edge) => (
          <g
            key={`t-${edge.id}`}
            className={`xy-dj-graph-elabel${selectedId === edge.id ? " is-on" : ""}`}
            aria-hidden="true"
          >
            <rect
              x={edge.lx - edge.lw / 2}
              y={edge.ly - (GRAPH_FS + 6) / 2}
              width={edge.lw}
              height={GRAPH_FS + 6}
              rx={3}
            />
            <text
              x={edge.lx}
              y={edge.ly}
              fontSize={GRAPH_FS}
              textAnchor="middle"
              dominantBaseline="central"
            >
              {rareSafeText(edge.label)}
            </text>
          </g>
        ))}

      <g className="xy-dj-graph-center" aria-hidden="true">
        {layout.center.text !== q && <title>{q}</title>}
        <polygon
          points={`${layout.center.x},${layout.center.y - layout.center.r} ${layout.center.x + layout.center.r},${layout.center.y} ${layout.center.x},${layout.center.y + layout.center.r} ${layout.center.x - layout.center.r},${layout.center.y}`}
        />
        <text
          x={layout.center.x}
          y={layout.center.y}
          fontSize={layout.center.fs}
          textAnchor="middle"
          dominantBaseline="central"
        >
          {rareSafeText(layout.center.text)}
        </text>
        <text
          className="xy-dj-graph-sub"
          x={layout.center.x}
          y={layout.center.y + layout.center.r + GRAPH_FS + 2}
          fontSize={GRAPH_FS}
          textAnchor="middle"
        >
          {centerSub}
        </text>
      </g>

      {layout.nodes.map((n) => {
        const isOn = selectedId === n.id;
        return (
          <g
            key={n.id}
            className={`xy-dj-graph-node is-${n.kind}${isOn ? " is-on" : ""}`}
            role="button"
            tabIndex={0}
            aria-pressed={isOn}
            aria-label={nodeLabel(n, q)}
            data-graph-node={n.id}
            onClick={(e) => onNodeClick(n, e.detail)}
            onDoubleClick={() => onNodeDoubleClick(n)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onSelectId(selectedId === n.id ? "" : n.id);
              } else if (e.key === "Escape" && selectedId) {
                e.stopPropagation();
                onSelectId("");
              }
            }}
          >
            <circle className="xy-dj-graph-hit" cx={n.x} cy={n.y} r={Math.max(14, n.r + 6)} />
            <NodeShape n={n} />
            <text
              className="xy-dj-graph-word"
              x={n.lx}
              y={n.ly}
              fontSize={GRAPH_FS + 1}
              textAnchor={n.anchor}
            >
              {rareSafeText(n.label)}
            </text>
            <text
              className="xy-dj-graph-sub"
              x={n.lx}
              y={n.lsy}
              fontSize={GRAPH_FS - 1}
              textAnchor={n.anchor}
            >
              {n.paras} 段
            </text>
          </g>
        );
      })}
    </svg>
  );
}
