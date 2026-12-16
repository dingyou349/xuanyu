import { useCallback, useEffect, useEffectEvent, useId, useRef, useState } from "react";
import { ArrowRight, BookOpen, ChevronDown, Search, X } from "lucide-react";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { preferredScrollBehavior } from "@/design/motion";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { getPersonsGraph, type PersonsGraphData } from "./dataService";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiPersonsGraph } from "./XuanShiPersonsGraph";

const PARAMS = {
  topN: { label: "人物上限", sliderLabel: "显示名家数量", min: 20, max: 200, initial: 100 },
  minWeight: { label: "最小共现", sliderLabel: "共现权重阈值", min: 1, max: 20, initial: 3 },
} as const;
const INDEX_PREVIEW = 7;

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
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });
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
  const detailRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const personTrigger = useRef<HTMLButtonElement | SVGSVGElement | null>(null);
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

  const selectPerson = useCallback((id: string, trigger: HTMLButtonElement | SVGSVGElement) => {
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
  const retry = () => setRequest(previous => ({ ...previous }));

  return (
    <div className="xuanshi-persons-container">
      <XuanShiPageHeader title="人物关系图谱" group="图谱" onHome={onHome}>
        连线表示两人在同一条史料事件中共同出现。点选人物可查看共现次数和列传。
      </XuanShiPageHeader>

      <Card variant="default" className="xuanshi-person-card">
        <form className="xuanshi-person-filters" aria-label="图谱筛选" onSubmit={event => {
          event.preventDefault();
          if (topN === undefined || minWeight === undefined || loading) return;
          setShowAll(false);
          setRequest({ filters: { topN, minWeight }, persist: true });
        }}>
          <GraphFilter name="topN" value={draft.topN} applied={applied.topN} onChange={value => setDraft(prev => ({ ...prev, topN: value }))} />
          <GraphFilter name="minWeight" value={draft.minWeight} applied={applied.minWeight} onChange={value => setDraft(prev => ({ ...prev, minWeight: value }))} />
          <Button type="submit" size="field" className="xuanshi-person-apply"
            disabled={topN === undefined || minWeight === undefined || loading} loading={loading && Boolean(result)}>应用</Button>
          <div className="xuanshi-person-filter-summary">
            <div className="xuanshi-person-status" role="status">
              {data && <>
                <span>共现 ≥ {applied.minWeight} 次</span>
                <strong>{data.count} 位人物 · {data.edgeCount} 条共现边</strong>
              </>}
              {loading && result && <span>正在更新图谱…</span>}
            </div>
            {phone && nodes.length > 0 && <Button type="button" size="field" variant="ghost"
              aria-controls={indexId} onClick={() => {
                searchRef.current?.focus({ preventScroll: true });
                indexRef.current?.scrollIntoView?.({ block: "start", behavior: preferredScrollBehavior() });
              }}>
              <Search aria-hidden="true" /> 找人物
            </Button>}
          </div>
        </form>
      </Card>

      {status === "error" && <ResultFeedback className="mt-3" error={result ? "图谱载入失败，仍显示上次结果。" : "图谱载入失败。"}
        action={<Button type="button" size="sm" variant="outline" onClick={retry}>重试</Button>} />}
      {data?.partial && <div className="xuanshi-person-notice">
        <ResultFeedback status="完整人物关系暂未加载完成，当前仅显示部分精选人物，点击「重新载入」获取全部内容。" />
        <Button type="button" size="sm" variant="ghost" disabled={loading} onClick={retry}>重新载入</Button>
      </div>}

      <div className="xuanshi-person-layout">
        <XuanShiPersonsGraph data={data} selectedId={selected?.id ?? null} phone={phone} loading={loading} onSelect={selectPerson} />
        <aside className="xuanshi-person-rail" aria-label="人物资料">
          {selected && <Card as="section" className="xuanshi-person-card xuanshi-person-detail" ref={detailRef} variant="default"
            aria-labelledby={headingId} tabIndex={-1}>
            <SectionHeader title={labelById.get(selected.id)} titleAs="h2" titleId={headingId}
              description={`加权共现度 ${selected.weight} · 图中 ${relations.length} 位关联人物`}
              action={<Button type="button" size="icon-sm" variant="ghost" aria-label="关闭共现详情" onClick={() => {
                setSelection(null);
                const trigger = personTrigger.current;
                (trigger?.isConnected ? trigger : searchRef.current)?.focus();
              }}><X aria-hidden="true" /></Button>}
            />
            {relations.length > 0 && <div className="xuanshi-person-neighbors">
              <h3>同案人物</h3>
              <div className="xuanshi-person-neighbor-list">
                {relations.map(relation => <Button key={relation.id} type="button" size="sm" variant="ghost"
                  className="xuanshi-person-row" onClick={event => selectPerson(relation.id, event.currentTarget)}>
                  <span>{labelById.get(relation.id) ?? relation.id}</span>
                  <small>{relation.weight} 次</small>
                </Button>)}
              </div>
            </div>}
            {onOpenPerson && <Button type="button" size="field" variant="outline" onClick={() => onOpenPerson(selected.id)}>
              <BookOpen aria-hidden="true" /> 查看列传 <ArrowRight aria-hidden="true" />
            </Button>}
          </Card>}

          <Card as="section" variant="default" className="xuanshi-person-card xuanshi-person-index"
            ref={indexRef} id={indexId} aria-label="人物索引">
            <SectionHeader title="人物索引" titleAs="h2"
              action={data && <span className="xuanshi-person-metadata">{matching ? `${found.length} 位匹配` : `${nodes.length} 位`}</span>} />
            <div className="xuanshi-person-search">
              <Search aria-hidden="true" />
              <Input type="search" ref={searchRef} aria-label="查找图谱人物" placeholder="输入人物姓名" value={query}
                onChange={event => { setQuery(event.currentTarget.value); setShowAll(false); }} />
            </div>
            {listed.length > 0 ? <div className="xuanshi-person-index-list">
              {listed.map(person => <Button key={person.id} type="button" size="sm" variant="ghost"
                className="xuanshi-person-row" aria-pressed={selected?.id === person.id} onClick={event => selectPerson(person.id, event.currentTarget)}>
                <span>{labelById.get(person.id)}</span>
                <small>共现度 {person.weight}</small>
              </Button>)}
            </div> : data && <ResultFeedback compact empty={matching ? "当前图谱中没有匹配的人物。" : "暂无可查看的人物。"} />}
            {found.length > INDEX_PREVIEW && <Button type="button" size="field" variant="ghost" aria-expanded={showAll}
              onClick={() => setShowAll(value => !value)}>{showAll ? "收起人物索引" : `显示其余 ${found.length - INDEX_PREVIEW} 位`} <ChevronDown aria-hidden="true" /></Button>}
          </Card>
        </aside>
      </div>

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
