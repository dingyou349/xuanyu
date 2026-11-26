import { createContext, useContext, type CSSProperties, type ReactNode } from "react";
import { resolveSkeletonLayout, type SkeletonLayout, type SkeletonSpec } from "./techniqueSkeletonLayout";
import "./TechniqueSkeleton.css";

export type { SkeletonLayout, SkeletonSpec } from "./techniqueSkeletonLayout";
const SkeletonContext = createContext<SkeletonSpec>({});

/** Inherit the active technique without changing the chunk's loading lifecycle. */
export function TechniqueSkeletonProvider({ value, children }: { value?: SkeletonSpec; children: ReactNode }) {
  const inherited = useContext(SkeletonContext);
  return <SkeletonContext.Provider value={value ? { ...inherited, ...value } : inherited}>{children}</SkeletonContext.Provider>;
}

interface TechniqueSkeletonProps extends SkeletonSpec {
  label: string;
  action?: "加载" | "计算";
  className?: string;
}
const indices = (count: number) => Array.from({ length: count }, (_, index) => index);
const bounded = (value: number | undefined, fallback: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.max(1, Math.min(max, Math.round(value))) : fallback;

function Lines({ count = 3 }: { count?: number }) {
  return <>{indices(count).map(index => <i key={index} className={"technique-skeleton__line" + (index === 0 ? " technique-skeleton__line--short" : index === count - 1 ? " technique-skeleton__line--medium" : "")} />)}</>;
}
function Wheel() {
  return <div className="technique-skeleton__wheel"><i /><i /><span /></div>;
}
function PalaceGrid({ nine = false }: { nine?: boolean }) {
  return <div className={"technique-skeleton__palaces" + (nine ? " technique-skeleton__palaces--nine" : "")}>
    {indices(nine ? 9 : 16).filter(index => nine || ![5, 6, 9, 10].includes(index)).map(index => <div key={index} className="technique-skeleton__palace"
      style={{ gridRow: Math.floor(index / (nine ? 3 : 4)) + 1, gridColumn: index % (nine ? 3 : 4) + 1 }}><Lines count={2} /></div>)}
    {!nine && <div className="technique-skeleton__palace-center"><Lines /></div>}
  </div>;
}
function TableShape({ columns, rows }: { columns: number; rows: number }) {
  return <div className="technique-skeleton__table" style={{ "--skeleton-columns": columns } as CSSProperties}>
    {indices(rows + 1).map(row => <div className="technique-skeleton__table-row" key={row}>
      {indices(columns).map(col => <i key={col} className="technique-skeleton__line" />)}
    </div>)}
  </div>;
}
function MainShape({ layout, spec }: { layout: SkeletonLayout; spec: SkeletonSpec }) {
  switch (layout) {
    case "wheel": return <Wheel />;
    case "palaces": return <PalaceGrid />;
    case "nine-palaces": return <PalaceGrid nine />;
    case "six-palaces": return <div className="technique-skeleton__six-palaces">{indices(6).map(index => <div className="technique-skeleton__palace" key={index}><Lines count={3} /></div>)}</div>;
    case "shield": return <div className="technique-skeleton__shield">{indices(16).map(index => <div className="technique-skeleton__figure" key={index}><Lines count={1} /><span>{indices(8).map(dot => <i key={dot} />)}</span><Lines count={1} /></div>)}</div>;
    case "four-pillars": return <div className="technique-skeleton__pillars">{indices(4).map(index => <div className="technique-skeleton__pillar" key={index}><Lines count={1} /><b /><b /><Lines count={4} /></div>)}</div>;
    case "hexagram": return <div className="technique-skeleton__hexagrams">{indices(2).map(gua => <div className="technique-skeleton__hexagram" key={gua}><Lines count={1} />{indices(6).map(line => <div className="technique-skeleton__yao" key={line}><i /><i /><span /></div>)}</div>)}</div>;
    case "cards": return <div className="technique-skeleton__cards">{indices(bounded(spec.itemCount, 3, 36)).map(index => <div className="technique-skeleton__card" key={index}><i /><Lines count={2} /></div>)}</div>;
    case "table": return <TableShape columns={bounded(spec.columns, 6, 12)} rows={bounded(spec.rows, 8, 12)} />;
    case "timeline": return <div className="technique-skeleton__timeline">{indices(6).map(index => <div key={index}><i className="technique-skeleton__dot" /><Lines /></div>)}</div>;
    case "calendar": return <div className="technique-skeleton__calendar"><div className="technique-skeleton__calendar-heading"><Lines count={2} /></div><div className="technique-skeleton__days">{indices(35).map(index => <div className="technique-skeleton__day" key={index}><Lines count={2} /></div>)}</div></div>;
    case "catalog": return <div className="technique-skeleton__catalog">{indices(9).map(index => <div className="technique-skeleton__tile" key={index}><i className="technique-skeleton__icon" /><Lines /></div>)}</div>;
    case "list": return <div className="technique-skeleton__list">{indices(6).map(index => <div className="technique-skeleton__list-row" key={index}><i className="technique-skeleton__avatar" /><div><Lines /></div><i className="technique-skeleton__icon" /></div>)}</div>;
    case "chat": return <div className="technique-skeleton__chat"><div className="technique-skeleton__messages"><div><Lines count={2} /></div><div><Lines count={4} /></div><div><Lines count={2} /></div></div><div className="technique-skeleton__composer"><Lines count={2} /><i className="technique-skeleton__icon" /></div></div>;
    case "form": return <div className="technique-skeleton__form">{indices(8).map(index => <div key={index}><Lines count={1} /><b /></div>)}</div>;
    case "map": return <div className="technique-skeleton__map">{indices(6).map(index => <i key={index} style={{ left: (12 + index * 14) + "%" }} />)}<span /><span /></div>;
    case "sky": return <div className="technique-skeleton__sky"><Wheel /><i /><i /></div>;
    case "multi-board": return <div className="technique-skeleton__multi-board"><Wheel /><PalaceGrid nine /><PalaceGrid /></div>;
    case "coins": return <div className="technique-skeleton__coins">{indices(12).map(index => <i key={index} />)}</div>;
    case "dice": return <div className="technique-skeleton__dice">{indices(3).map(index => <div key={index}><i /></div>)}</div>;
    case "graph": return <div className="technique-skeleton__graph">{indices(4).map(index => <i key={index} style={{ top: (20 + index * 18) + "%" }} />)}</div>;
    default: return <div className="technique-skeleton__reading">{indices(3).map(index => <div key={index}><Lines count={5} /></div>)}</div>;
  }
}
const WORKBENCH_LAYOUTS = new Set<SkeletonLayout>(["wheel", "palaces", "nine-palaces", "six-palaces", "shield", "four-pillars", "hexagram", "cards", "table", "timeline", "calendar", "map", "sky", "multi-board", "coins", "dice", "graph"]);

/** Match pending content without fetching data or replacing an existing result. */
export function TechniqueSkeleton({ label, action = "加载", className = "", ...local }: TechniqueSkeletonProps) {
  const inherited = useContext(SkeletonContext);
  const spec = { ...inherited, ...local };
  const layout = resolveSkeletonLayout(spec);
  const scope = spec.scope ?? "workspace";
  const workbench = scope === "workspace" && !spec.page && WORKBENCH_LAYOUTS.has(layout);
  const sidebar = scope === "workspace" && ["chat", "list", "reading"].includes(layout);
  const inspector = workbench || (sidebar && layout === "chat");
  return <section className={"technique-skeleton " + className} role="status" aria-live="polite" aria-busy="true"
    data-testid="technique-skeleton" data-skeleton-layout={layout} data-skeleton-scope={scope}>
    <div className="technique-skeleton__heading"><span className="technique-skeleton__status-dot" aria-hidden="true" />正在{action}{label}…</div>
    <div className={"technique-skeleton__body" + (inspector ? " technique-skeleton__body--workbench" : sidebar ? " technique-skeleton__body--sidebar" : "")} aria-hidden="true">
      {workbench || sidebar ? <div className="technique-skeleton__settings"><Lines count={1} />{indices(sidebar ? 5 : 6).map(index => <div className="technique-skeleton__field" key={index}><Lines count={1} /><b /></div>)}</div> : null}
      <div className={"technique-skeleton__stage technique-skeleton__stage--" + layout}><MainShape layout={layout} spec={spec} /></div>
      {inspector && <div className="technique-skeleton__inspector"><div className="technique-skeleton__tabs"><i /><i /><i /></div><div className="technique-skeleton__block"><Lines count={5} /></div><div className="technique-skeleton__block"><Lines count={5} /></div></div>}
    </div>
  </section>;
}
