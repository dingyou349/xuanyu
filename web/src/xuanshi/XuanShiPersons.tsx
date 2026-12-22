import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, Search, X } from "lucide-react";
import { BottomSheet } from "@/components/ui/adaptive-dialog";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { Slider } from "@/components/ui/slider";
import { MotionCollapse, MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { preferredScrollBehavior } from "@/design/motion";
import { getPersonsGraph, type PersonsGraphData } from "./dataService";
import { XuanShiMobileFilterSheet } from "./XuanShiMobileFilterSheet";
import { useXuanShiMobile } from "./XuanShiMobileShell";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiPersonsGraph } from "./XuanShiPersonsGraph";

const PARAMS = {
  topN: { label: "人物上限", sliderLabel: "显示名家数量", min: 20, max: 200, initial: 100 },
  minWeight: { label: "最小共现", sliderLabel: "共现权重阈值", min: 1, max: 20, initial: 3 },
} as const;
const INDEX_PREVIEW = 9;
const PERSON_PRESETS = [
  { key: "core", label: "核心网络", topN: 45, minWeight: 5 },
  { key: "standard", label: "标准脉络", topN: 100, minWeight: 3 },
  { key: "full", label: "全景图谱", topN: 160, minWeight: 2 },
] as const;
const PERSON_CHIP_PICKED =
  "is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast";

type FilterKey = keyof typeof PARAMS;
type PersonFilters = Record<FilterKey, number>;

export interface XuanShiPersonsProps {
  ui?: { persons?: Partial<PersonFilters> };
  onPersist?: (key: string, patch: PersonFilters) => void;
  onHome?: () => void;
  onOpenPerson?: (name: string) => void;
}

function validFilter(key: FilterKey, input: unknown) {
  const { min, max } = PARAMS[key];
  const value = Number(input);
  return Number.isInteger(value) && value >= min && value <= max ? value : undefined;
}

function GraphFilter({ name, value, applied, onChange }: {
  name: FilterKey;
  value: string;
  applied: number;
  onChange: (value: string) => void;
}) {
  const id = useId();
  const { label, min, max, sliderLabel } = PARAMS[name];
  return (
    <div className="xuanshi-person-field">
      <Label htmlFor={id}>{label}</Label>
      <div>
        <Input id={id} type="number" inputMode="numeric" min={min} max={max} step={1} required value={value}
          aria-invalid={validFilter(name, value) === undefined || undefined}
          onChange={event => onChange(event.currentTarget.value)} />
        <Slider thumbLabel={sliderLabel} min={min} max={max} value={validFilter(name, value) ?? applied}
          onValueChange={next => onChange(String(next))} />
      </div>
    </div>
  );
}

function XuanShiPersons({ ui, onPersist, onHome, onOpenPerson }: XuanShiPersonsProps) {
  const { phone } = useXuanShiMobile();
  const [request, setRequest] = useState(() => ({
    filters: {
      topN: validFilter("topN", ui?.persons?.topN) ?? PARAMS.topN.initial,
      minWeight: validFilter("minWeight", ui?.persons?.minWeight) ?? PARAMS.minWeight.initial,
    },
    persist: false,
  }));
  const [draft, setDraft] = useState(() => ({
    topN: String(request.filters.topN),
    minWeight: String(request.filters.minWeight),
  }));
  const [result, setResult] = useState<{ data: PersonsGraphData; filters: PersonFilters }>();
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [selection, setSelection] = useState<{ id: string } | null>(null);
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [mobileView, setMobileView] = useState<"list" | "graph">("list");
  const detailRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const personTrigger = useRef<HTMLButtonElement | HTMLCanvasElement | SVGSVGElement | null>(null);
  const headingId = useId();
  const indexId = useId();
  const persist = useEffectEvent((filters: PersonFilters) => onPersist?.("persons", filters));

  useEffect(() => {
    let current = true;
    const { filters } = request;
    setStatus("loading");
    void getPersonsGraph(filters.minWeight, filters.topN).then(data => {
      if (!current) return;
      setResult({ data, filters });
      setSelection(currentSelection => data.nodes.some(node => node.id === currentSelection?.id) ? currentSelection : null);
      setStatus("ready");
      if (request.persist) persist(filters);
    }, () => {
      if (current) setStatus("error");
    });
    return () => { current = false; };
  }, [request]);

  const selectPerson = useCallback((id: string, trigger: HTMLButtonElement | HTMLCanvasElement | SVGSVGElement) => {
    if (!detailRef.current?.contains(trigger)) personTrigger.current = trigger;
    setSelection({ id });
  }, []);

  const revealDetails = useEffectEvent(() => {
    const detail = detailRef.current;
    detail?.focus({ preventScroll: true });
    if (phone) detail?.scrollIntoView?.({ block: "start", behavior: preferredScrollBehavior() });
  });
  useEffect(() => {
    if (selection) revealDetails();
  }, [selection]);

  const data = result?.data;
  const nodes = data?.nodes ?? [];
  const selected = nodes.find(node => node.id === selection?.id);
  const labelById = new Map(nodes.map(node => [node.id, node.name || node.id]));
  const matching = query.trim();
  const found = matching ? nodes.filter(node => node.id.includes(matching) || node.name?.includes(matching)) : nodes;
  const listed = showAll ? found : found.slice(0, INDEX_PREVIEW);
  const relations = selected && data ? data.edges.flatMap(edge => {
    if (edge.source === selected.id) return [{ id: edge.target, weight: edge.weight }];
    if (edge.target === selected.id) return [{ id: edge.source, weight: edge.weight }];
    return [];
  }) : [];
  const pairs = data?.edges.slice(0, 12) ?? [];
  const topN = validFilter("topN", draft.topN);
  const minWeight = validFilter("minWeight", draft.minWeight);
  const loading = status === "loading";
  const applied = result?.filters ?? request.filters;
  const isDirty = topN !== applied.topN || minWeight !== applied.minWeight;
  const retry = () => setRequest(previous => ({ ...previous }));
  const applyPreset = (preset: { topN: number; minWeight: number }) => {
    setDraft({ topN: String(preset.topN), minWeight: String(preset.minWeight) });
    setShowAll(false);
    setRequest({ filters: { topN: preset.topN, minWeight: preset.minWeight }, persist: true });
  };

  return (
    <div className="xuanshi-persons-container">
      <XuanShiPageHeader title="人物关系图谱" group="图谱" onHome={onHome}>
        连线表示两人在同一条史料事件中共同出现。点选人物可查看共现次数和列传。
      </XuanShiPageHeader>

      {phone ? (
        <div className="mb-3 flex flex-col gap-2.5" data-testid="xuanshi-persons-mobile-bar">
          <div className="flex items-center justify-between gap-2">
            <div className="xuanshi-person-status text-xs" role="status">
              {data && <strong>{data.count} 位人物 · {data.edgeCount} 条共现边</strong>}
            </div>
            <XuanShiMobileFilterSheet
              title="人物关系图谱参数"
              triggerLabel="图谱参数"
              activeCount={applied.topN !== PARAMS.topN.initial || applied.minWeight !== PARAMS.minWeight.initial ? 1 : 0}
              summaryText="应用参数"
            >
              {(close) => (
                <form className="flex flex-col gap-3" onSubmit={(event) => {
                  event.preventDefault();
                  if (topN === undefined || minWeight === undefined || loading) return;
                  setShowAll(false);
                  setRequest({ filters: { topN, minWeight }, persist: true });
                  close();
                }}>
                  <GraphFilter name="topN" value={draft.topN} applied={applied.topN} onChange={value => setDraft(prev => ({ ...prev, topN: value }))} />
                  <GraphFilter name="minWeight" value={draft.minWeight} applied={applied.minWeight} onChange={value => setDraft(prev => ({ ...prev, minWeight: value }))} />
                  <Button type="submit" size="sm" className="min-h-10 rounded-full" disabled={topN === undefined || minWeight === undefined || loading}>
                    更新图谱
                  </Button>
                </form>
              )}
            </XuanShiMobileFilterSheet>
          </div>
          <SegmentedControl<"list" | "graph">
            ariaLabel="人物关系视图切换"
            fullWidth
            size="sm"
            value={mobileView}
            onValueChange={setMobileView}
            options={[
              { value: "list", label: `人物名录 (${nodes.length})` },
              { value: "graph", label: "关系图谱" },
            ]}
          />
        </div>
      ) : (
        <Card variant="default" className="xuanshi-person-card xuanshi-person-filter-deck">
          <div className="xuanshi-person-preset-row" role="group" aria-label="快捷图谱密度预设">
            <span className="xuanshi-ev-facet-key">密度预设</span>
            <div className="xuanshi-ev-rail-primary">
              {PERSON_PRESETS.map((preset) => {
                const active = applied.topN === preset.topN && applied.minWeight === preset.minWeight;
                return (
                  <Button
                    key={preset.key}
                    type="button"
                    size="xs"
                    variant="pill"
                    motionPreset="press"
                    aria-pressed={active}
                    className={`xuanshi-ios-chip relative isolate rounded-full${active ? ` ${PERSON_CHIP_PICKED}` : ""}`}
                    onClick={() => applyPreset(preset)}
                  >
                    {preset.label}
                  </Button>
                );
              })}
            </div>
            {isDirty && <span className="xuanshi-ev-trad-note text-xy-accent">参数已调，点「应用」更新</span>}
          </div>
          <form className="xuanshi-person-filters" aria-label="图谱筛选" onSubmit={event => {
            event.preventDefault();
            if (topN === undefined || minWeight === undefined || loading) return;
            setShowAll(false);
            setRequest({ filters: { topN, minWeight }, persist: true });
          }}>
            <GraphFilter name="topN" value={draft.topN} applied={applied.topN} onChange={value => setDraft(prev => ({ ...prev, topN: value }))} />
            <GraphFilter name="minWeight" value={draft.minWeight} applied={applied.minWeight} onChange={value => setDraft(prev => ({ ...prev, minWeight: value }))} />
            <Button type="submit" size="field" motionPreset="press" className="xuanshi-person-apply rounded-[12px]"
              disabled={topN === undefined || minWeight === undefined || loading} loading={loading && Boolean(result)}>应用</Button>
            <div className="xuanshi-person-filter-summary">
              <div className="xuanshi-person-status" role="status">
                {data && <>
                  <span>共现 ≥ {applied.minWeight} 次</span>
                  <strong>{data.count} 位人物 · {data.edgeCount} 条共现边</strong>
                </>}
                {loading && result && <span>正在更新图谱…</span>}
              </div>
            </div>
          </form>
        </Card>
      )}

      {status === "error" && <ResultFeedback className="mt-3" error={result ? "图谱载入失败，仍显示上次结果。" : "图谱载入失败。"}
        action={<Button type="button" size="sm" variant="outline" onClick={retry}>重试</Button>} />}
      {data?.partial && <div className="xuanshi-person-notice">
        <ResultFeedback status="完整人物关系暂未加载完成，当前仅显示部分精选人物，点击「重新载入」获取全部内容。" />
        <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={retry}>重新载入</Button>
      </div>}

      <MotionContentSwap contentKey={phone ? mobileView : "desktop"} offsetY={phone ? 6 : 0}>
        <div className="xuanshi-person-layout">
          {(!phone || mobileView === "graph") && (
            <XuanShiPersonsGraph data={data} selectedId={selected?.id ?? null} phone={phone} loading={loading} onSelect={selectPerson} />
          )}
          {(!phone || mobileView === "list") && (
          <aside className="xuanshi-person-rail" aria-label="人物资料">
            {!phone && (
              <MotionCollapse open={Boolean(selected)}>
                {selected ? (
                  <MotionContentSwap contentKey={selected.id} offsetY={4}>
                    <Card as="section" className="xuanshi-person-card xuanshi-person-detail" ref={detailRef} variant="default"
                      aria-labelledby={headingId} tabIndex={-1}>
                      <SectionHeader title={labelById.get(selected.id)} titleAs="h2" titleId={headingId}
                        description={`加权共现度 ${selected.weight} · 图中 ${relations.length} 位关联人物`}
                        action={<Button type="button" size="icon-sm" variant="ghost" motionPreset="press" className="rounded-full hover:border-transparent" aria-label="关闭共现详情" onClick={() => {
                          setSelection(null);
                          const trigger = personTrigger.current;
                          (trigger?.isConnected ? trigger : searchRef.current)?.focus();
                        }}><X aria-hidden="true" /></Button>}
                      />
                      {relations.length > 0 && <div className="xuanshi-person-neighbors">
                        <h3>同案人物</h3>
                        <div className="xuanshi-person-neighbor-list xuanshi-thin-scroll">
                          {relations.map(relation => <Button key={relation.id} type="button" size="sm" variant="ghost" motionPreset="press"
                            className="xuanshi-person-row w-full justify-between rounded-xl hover:border-transparent" onClick={event => selectPerson(relation.id, event.currentTarget)}>
                            <span>{labelById.get(relation.id) ?? relation.id}</span>
                            <small>{relation.weight} 次</small>
                          </Button>)}
                        </div>
                      </div>}
                      {onOpenPerson && <Button type="button" size="sm" variant="secondary" motionPreset="press" className="w-full rounded-xl" onClick={() => onOpenPerson(selected.id)}>
                        <BookOpen className="size-3.5" aria-hidden="true" /> 查看列传 <ArrowRight className="size-3.5" aria-hidden="true" />
                      </Button>}
                    </Card>
                  </MotionContentSwap>
                ) : null}
              </MotionCollapse>
            )}

            <Card as="section" variant="default" className="xuanshi-person-card xuanshi-person-index"
              ref={indexRef} id={indexId} aria-label="人物索引">
              <SectionHeader title="人物索引" titleAs="h2"
                action={data && <span className="xuanshi-person-metadata">{matching ? `${found.length} 位匹配` : `${nodes.length} 位`}</span>} />
              <div className="xuanshi-person-search">
                <Search aria-hidden="true" />
                <Input type="search" ref={searchRef} className="ps-9" aria-label="查找图谱人物" placeholder="输入人物姓名" value={query}
                  onChange={event => { setQuery(event.currentTarget.value); setShowAll(false); }} />
              </div>
              {listed.length > 0 ? <div className={`xuanshi-person-index-list xuanshi-thin-scroll${!phone && selected ? " has-detail" : ""}`}>
                {listed.map(person => <Button key={person.id} type="button" size="sm" variant="ghost" motionPreset="press"
                  className="xuanshi-person-row w-full justify-between rounded-xl hover:border-transparent" aria-pressed={selected?.id === person.id} onClick={event => selectPerson(person.id, event.currentTarget)}>
                  <span>{labelById.get(person.id)}</span>
                  <small>共现度 {person.weight}</small>
                </Button>)}
              </div> : data && <ResultFeedback compact empty={matching ? "当前图谱中没有匹配的人物。" : "暂无可查看的人物。"} />}
              {found.length > INDEX_PREVIEW && <Button type="button" size="xs" variant="ghost" motionPreset="press" className="w-full rounded-xl text-xy-text-secondary hover:border-transparent" aria-expanded={showAll}
                onClick={() => setShowAll(value => !value)}>{showAll ? "收起人物索引" : `显示其余 ${found.length - INDEX_PREVIEW} 位`} <ChevronDown className={`xuanshi-ev-chev size-3.5${showAll ? " is-open" : ""}`} aria-hidden="true" /></Button>}
            </Card>
          </aside>
          )}
        </div>
      </MotionContentSwap>

      {phone && selected && (
        <BottomSheet
          open
          title={labelById.get(selected.id) || selected.id}
          onClose={() => setSelection(null)}
          footer={
            onOpenPerson ? (
              <div className="border-t border-xy-hairline bg-xy-surface px-4 py-3">
                <Button type="button" size="sm" className="min-h-10 w-full rounded-full" onClick={() => { const id = selected.id; setSelection(null); onOpenPerson(id); }}>
                  <BookOpen className="size-4" aria-hidden="true" /> 查看完整列传 <ArrowRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            ) : undefined
          }
        >
          <div className="flex max-h-[60dvh] flex-col gap-3 overflow-y-auto px-4 pb-5">
            <div className="text-xs text-xy-text-muted">加权共现度 {selected.weight} · 图中 {relations.length} 位关联人物</div>
            {relations.length > 0 && (
              <div className="flex flex-col gap-1.5">
                {relations.map(relation => (
                  <Button key={relation.id} type="button" size="sm" variant="ghost" className="xuanshi-person-row justify-between" onClick={event => selectPerson(relation.id, event.currentTarget)}>
                    <span>{labelById.get(relation.id) ?? relation.id}</span>
                    <small>{relation.weight} 次</small>
                  </Button>
                ))}
              </div>
            )}
          </div>
        </BottomSheet>
      )}

      {pairs.length > 0 && <Card variant="default" className="xuanshi-person-card xuanshi-person-pairs">
        <Collapsible>
          <CollapsibleTrigger render={<Button type="button" size="field" variant="ghost" className="xuanshi-person-pairs-trigger" />}>
            共现次数最高的 {pairs.length} 组人物 <ChevronDown aria-hidden="true" />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="xuanshi-person-pair-list">
              {pairs.map(edge => <li key={JSON.stringify([edge.source, edge.target])}>
                <span>{labelById.get(edge.source)} · {labelById.get(edge.target)}</span><small>{edge.weight} 次</small>
              </li>)}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </Card>}
    </div>
  );
}

export default XuanShiPersons;
