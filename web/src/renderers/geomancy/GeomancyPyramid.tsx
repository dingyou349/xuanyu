import { buttonVariants } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

import type { GeomancyFigure } from "../../platform/geomancy/shield";
import { haptic } from "../../mobile/mobileHaptics";
import { object } from "../../utils/resultValue";
import { GeoMancyFigureMarks } from "./GeomancyFigureMarks";

type Figure = GeomancyFigure & { tone?: string };
export type GeoMancyPyramidLine = "fire" | "air" | "water" | "earth";
export const GEO_PYRAMID_TRIAD_IDS = ["n0", "n1", "n2", "n3", "rw", "lw", "jd"] as const;
const LINES: { key: GeoMancyPyramidLine; label: string; title: string }[] = [
  { key: "fire", label: "火", title: "目的、目标、渴望、指引、意志" },
  { key: "air", label: "风", title: "交流、创造、思想、主意、逻辑、理论" },
  { key: "water", label: "水", title: "感情、情绪、灵性层面" },
  { key: "earth", label: "土", title: "结果、物质层面、隐藏、财富" },
];
const WIRING = [
  { child: "n0", parents: ["t0", "t1"] }, { child: "n1", parents: ["t2", "t3"] },
  { child: "n2", parents: ["t4", "t5"] }, { child: "n3", parents: ["t6", "t7"] },
  { child: "rw", parents: ["n0", "n1"] }, { child: "lw", parents: ["n2", "n3"] },
  { child: "jd", parents: ["rw", "lw"] },
];
const name = (figure: Figure) => figure.nameZh || figure.nameEn || figure.displayName || "";
const str = (value: unknown) => typeof value === "string" ? value : "";
function figure(value: unknown): value is Figure {
  const f = object(value);
  return [f.nameZh, f.nameEn, f.displayName].some((v) => typeof v === "string" && v.trim()) &&
    Array.isArray(f.dots) && f.dots.length === 4 && f.dots.every((v) => v === 0 || v === 1);
}
function figures(value: unknown): Figure[] | null {
  return Array.isArray(value) && value.length === 4 && value.every(figure) ? value : null;
}

/** Read the generation tree and trace returned for this cast, not the static catalog. */
export function GeoMancyPyramid({ reading, requestedLine, onLineChange, selected, onSelect }: {
  reading: Record<string, unknown>; requestedLine: GeoMancyPyramidLine; onLineChange: (line: GeoMancyPyramidLine) => void;
  selected: string | null; onSelect: (id: string | null) => void;
}) {
  const mothers = figures(reading.motherFigures), daughters = figures(reading.daughterFigures), nieces = figures(reading.nieceFigures);
  const rw = reading.rightWitness, lw = reading.leftWitness, judge = reading.judge;
  if (!mothers || !daughters || !nieces || !figure(rw) || !figure(lw) || !figure(judge)) {
    return <p role="status">生成树数据缺失或不完整，无法显示金字塔盘。</p>;
  }

  const settings = object(reading.settings), tech = object(reading.technique), via = object(tech.via_elements);
  const available = LINES.filter(({ key }) => via[key] && typeof via[key] === "object" && !Array.isArray(via[key]));
  const activeLine = available.find(({ key }) => key === requestedLine) || available[0];
  const trace = activeLine ? object(via[activeLine.key]) : object(tech.via_puncti);
  const path = new Set(Array.isArray(trace.path) ? trace.path.filter((v): v is string => typeof v === "string") : []);
  const lineLabel = activeLine ? `${activeLine.label}线` : "点之路";
  const terminus = object(trace.terminus);
  let traceMessage = "";
  if (activeLine && trace.traceable === false) traceMessage = `${lineLabel}：法官此行阴爻，不可由此寻源`;
  else if (trace.through === true) {
    const side = terminus.side === "self" ? "我方(个人宫位)" : terminus.side === "other" ? "对方(人际宫位)" : "";
    const destination = typeof terminus.position === "number" ? ` → 盾位${terminus.position}${side ? `·${side}` : ""}` : "";
    traceMessage = `${lineLabel}贯通${destination}`;
  } else if (str(trace.broken_at)) traceMessage = `${lineLabel}断于${str(trace.broken_at)}`;
  else if (!Object.keys(trace).length) traceMessage = "当前盘未提供寻源数据";

  const triadIndex = WIRING.findIndex((w) => w.child === selected);
  const triads = Array.isArray(tech.shield_triads) ? tech.shield_triads : [];
  const triad = object(triads[triadIndex]);
  const parentNames = Array.isArray(triad.parents) ? triad.parents.filter((v): v is string => typeof v === "string") : [];
  const triadMessage = selected && str(triad.label) && parentNames.length === 2 && str(triad.child)
    ? `亲缘三元 ${str(triad.label)}：${parentNames.join(" ⊕ ")} = ${str(triad.child)}（再点取消）`
    : selected ? "已高亮其两源（再点取消）" : "点判官、证或甥可溯其亲缘三元（父·父→子）";
  const sources = new Set(triadIndex < 0 ? [] : WIRING[triadIndex].parents);
  const rtl = settings.direction === "RTL", markStyle = str(settings.mark_style) || "dots";
  const xOf = (col: number, span: number) => {
    const raw = (col + 0.5) * (1010 / span);
    return rtl ? 1010 - raw : raw;
  };
  const nodes: { id: string; tag: string; f: Figure; x: number; y: number }[] = [
    ...[...mothers, ...daughters].map((f, i) => ({ id: `t${i}`, tag: i < 4 ? `母${"一二三四"[i]}` : `女${"一二三四"[i - 4]}`, f, x: xOf(i, 8), y: 86 })),
    ...nieces.map((f, i) => ({ id: `n${i}`, tag: `甥${"一二三四"[i]}`, f, x: xOf(i, 4), y: 256 })),
    { id: "rw", tag: "右证", f: rw, x: xOf(0, 2), y: 426 },
    { id: "lw", tag: "左证", f: lw, x: xOf(1, 2), y: 426 },
    { id: "jd", tag: "判官", f: judge, x: xOf(0, 1), y: 588 },
  ];
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const toggle = (id: string) => {
    haptic("selection");
    onSelect(selected === id ? null : id);
  };
  const recon = reading.reconciler;

  return <section className="xy-geomancy-pyramid" aria-label="金字塔盘">
    <div className="xy-geomancy-pyramid-header">
      <h3>金字塔盘 · 生成树{rtl ? " · 自右向左" : ""}</h3>
      <p>{triadMessage}</p>
      {available.length > 0 && <RadioGroup<GeoMancyPyramidLine> className="xy-geomancy-pyramid-lines flex"
        aria-label="寻源线" value={activeLine?.key} onValueChange={onLineChange}>
        {available.map(({ key, label, title }) => <RadioGroupItem variant="segment" nativeButton
          render={<button type="button" />} key={key} value={key}
          className={`${buttonVariants({ size: "sm", variant: activeLine?.key === key ? "default" : "outline" })} ${activeLine?.key === key ? "border-transparent" : ""}`}
          aria-label={`${label}线`} title={title}>{label}</RadioGroupItem>)}
      </RadioGroup>}
      {traceMessage && <p role="status">{traceMessage}</p>}
    </div>
    <p className="xy-geomancy-pyramid-hint">空间较窄时可左右滚动查看完整生成树。</p>
    <div className="xy-geomancy-pyramid-scroll" role="region" aria-label="生成树画布（可左右滚动）" tabIndex={0}>
      <svg viewBox="0 0 1010 700" role="group" aria-label="地占金字塔生成树">
        {WIRING.flatMap(({ child, parents }) => parents.map((parent) => {
          const from = byId.get(parent)!, to = byId.get(child)!;
          const middle = (from.y + to.y) / 2;
          return <path key={`${child}-${parent}`} data-link={`${child}-${parent}`}
            d={`M ${from.x} ${from.y + 58} L ${from.x} ${middle} L ${to.x} ${middle} L ${to.x} ${to.y - 58}`}
            className={`xy-geomancy-pyramid-link${path.has(str(to.f.nameEn)) ? " is-onpath" : ""}${selected === child ? " is-triad" : ""}`} />;
        }))}
        {nodes.map((node) => {
          const interactive = WIRING.some((w) => w.child === node.id);
          const tone = str(node.f.tone).toLowerCase();
          const classes = ["xy-geomancy-pyramid-node", path.has(str(node.f.nameEn)) && "is-onpath",
            sources.has(node.id) && "is-source", selected === node.id && "is-selected",
            tone === "good" && "is-good", tone === "bad" && "is-bad", interactive && "is-clickable"].filter(Boolean).join(" ");
          return <g key={node.id} data-node={node.id} className={classes} transform={`translate(${node.x},${node.y})`}
            role={interactive ? "button" : undefined} tabIndex={interactive ? 0 : undefined}
            aria-label={interactive ? `${node.tag} ${name(node.f)} 溯源` : undefined}
            aria-pressed={interactive ? selected === node.id : undefined}
            onClick={interactive ? () => toggle(node.id) : undefined}
            onKeyDown={interactive ? (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); toggle(node.id); } } : undefined}>
            <rect className="xy-geomancy-pyramid-box" x="-50" y="-58" width="100" height="116" rx="9" />
            <text className="xy-geomancy-pyramid-tag" x="0" y="-43" textAnchor="middle">{node.tag}</text>
            <GeoMancyFigureMarks name={name(node.f)} dots={node.f.dots} style={markStyle} x={-32} y={-34} width={64} height={70} decorative />
            <text className="xy-geomancy-pyramid-name" x="0" y="51" textAnchor="middle">{name(node.f)}</text>
          </g>;
        })}
      </svg>
    </div>
    {figure(recon) ? <div className="xy-geomancy-pyramid-recon"><span>调和者(盘外)</span>
      <GeoMancyFigureMarks name={name(recon)} dots={recon.dots} style={markStyle} /><strong>{name(recon)}</strong></div>
      : settings.reconciler !== false && <p role="status">当前盘未提供调和者数据。</p>}
  </section>;
}
