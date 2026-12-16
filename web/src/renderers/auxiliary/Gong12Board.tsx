import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildCnTraditionPlainModel } from "./cntraditionPlainInsights";
import { FieldSelect, TabPanelGroup } from "../../components/shared";
import { AuxiliaryReadingCard, auxiliaryReading } from "./AuxiliaryReading";
import {
  GONG12_INPUTS,
  fetchGong12Catalog,
  fetchGong12Query,
  type Gong12Catalog,
  type Gong12QueryResult,
  type Gong12Star,
  type Gong12StarSu,
} from "./gong12";

const BRANCHES = Array.from("子丑寅卯辰巳午未申酉戌亥");
const STEMS = Array.from("甲乙丙丁戊己庚辛壬癸");
const BASIS_OPTIONS = [
  { value: "", label: "请选择" },
  ...GONG12_INPUTS.map((value) => ({ value, label: value })),
];

type Star = Gong12Star | Gong12StarSu;

function StarText({ item }: { item: Star }) {
  return <>
    <p>{item.event}</p>
    {"mind" in item && item.mind ? <p className="text-xy-text-secondary">{item.mind}</p> : null}
  </>;
}

function StarList({ items }: { items: Star[] }) {
  return <ul className={auxiliaryReading.list}>
    {items.map((item, index) => <li key={`${item.name}-${index}`} className={`${auxiliaryReading.item} space-y-1`}>
      <strong className="block font-semibold text-xy-accent">{item.name}：</strong>
      <StarText item={item} />
    </li>)}
  </ul>;
}

function ResultGroup({ title, items, labels, selected, onOpenChange }: {
  title: string;
  items: Star[];
  labels: string[];
  selected: Star | null;
  onOpenChange: (star: Star, open: boolean) => void;
}) {
  return (
    <div className="space-y-2">
      <h3 className={auxiliaryReading.subheading}>{title}</h3>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-1.5">
        {items.map((item, index) => (
          <Popover key={`${labels[index] || index}-${item.name}`} open={selected === item} onOpenChange={(open) => onOpenChange(item, open)}>
            <PopoverTrigger
              openOnHover
              render={<Button type="button" variant="outline" size="sm" className="h-auto min-h-8 min-w-0 justify-start gap-0.5 border-xy-border px-2 py-1.5 text-sm leading-tight whitespace-normal aria-expanded:bg-xy-accent-soft" />}
            >
              <strong className="shrink-0 font-semibold text-xy-text-secondary">{labels[index]}：</strong>
              <span className="min-w-0 wrap-anywhere text-start">{item.name}</span>
            </PopoverTrigger>
            <PopoverContent align="start" sideOffset={6} collisionPadding={12} className={`${auxiliaryReading.prose} max-h-[min(24rem,var(--available-height))] w-[min(24rem,calc(100vw-1.5rem))] overflow-y-auto p-4 wrap-anywhere`}>
              <PopoverTitle className="text-base font-semibold text-xy-accent">{item.name}</PopoverTitle>
              <StarText item={item} />
            </PopoverContent>
          </Popover>
        ))}
      </div>
    </div>
  );
}

/** 辅助菜单的串宫说明与按干支基点查询。 */
export function Gong12Board(_props: { chart?: unknown }) {
  const [tab, setTab] = useState("desc");
  const [catalog, setCatalog] = useState<Gong12Catalog | null>(null);
  const [catalogError, setCatalogError] = useState("");
  const [gz, setGz] = useState("");
  const [query, setQuery] = useState<Gong12QueryResult | null>(null);
  const [queryError, setQueryError] = useState("");
  const [queryLoading, setQueryLoading] = useState(false);
  const [selected, setSelected] = useState<Star | null>(null);
  const requestSequence = useRef(0);
  const basisId = useId();

  useEffect(() => {
    let alive = true;
    fetchGong12Catalog()
      .then((value) => { if (alive) { setCatalog(value); setCatalogError(""); } })
      .catch((error) => { if (alive) { setCatalog(null); setCatalogError(error instanceof Error ? error.message : "十二串宫表读取失败"); } });
    return () => { alive = false; requestSequence.current += 1; };
  }, []);

  async function runQuery(basis: string) {
    const sequence = ++requestSequence.current;
    setGz(basis);
    setSelected(null);
    setQuery(null);
    setQueryError("");
    setQueryLoading(Boolean(basis));
    if (!basis) return;
    try {
      const value = await fetchGong12Query(basis);
      if (sequence === requestSequence.current) setQuery(value);
    } catch (error) {
      if (sequence === requestSequence.current) setQueryError(error instanceof Error ? error.message : "十二串宫查询失败");
    } finally {
      if (sequence === requestSequence.current) setQueryLoading(false);
    }
  }

  function changeStarPopover(star: Star, open: boolean) {
    setSelected((current) => open ? star : current === star ? null : current);
  }

  const description = catalog ? (
    <div className={auxiliaryReading.columns}>
      <AuxiliaryReadingCard title="苏国圣十二串宫">
        <StarList items={catalog.starSu} />
        <div className="space-y-3">
          <h3 className={auxiliaryReading.subheading}>串宫星类</h3>
          <ul className={auxiliaryReading.list}>
            {Object.entries(catalog.starTypeSu).map(([key, value]) => (
              <li key={key} className={auxiliaryReading.item}>
                <strong className="font-semibold text-xy-accent">{key}：</strong>{value}
              </li>
            ))}
          </ul>
        </div>
      </AuxiliaryReadingCard>
      <AuxiliaryReadingCard title="金镖门十二串宫">
        <StarList items={catalog.stars} />
        <details className="border-t border-xy-border">
          <summary className="cursor-pointer py-2.5 text-sm leading-6 font-semibold text-xy-text-secondary marker:text-xy-accent focus-visible:outline-2 focus-visible:outline-xy-focus">宫位神煞与卦位</summary>
          <ul className={auxiliaryReading.list}>
            {catalog.gods.map((god) => (
              <li key={god.zhi} className={auxiliaryReading.item}>
                <strong className="font-semibold text-xy-accent">{god.zhi}：</strong> {god.gods.join("、")} · {god.star} · {god.gua}
              </li>
            ))}
          </ul>
        </details>
      </AuxiliaryReadingCard>
    </div>
  ) : catalogError ? (
    <ResultFeedback error={catalogError} />
  ) : (
    <ResultFeedback loading loadingText="正在读取串宫表…" className={auxiliaryReading.feedback} />
  );

  const results = <div className="space-y-4">
    <div className="grid grid-cols-[max-content_minmax(0,12rem)] items-center gap-3">
      <label htmlFor={basisId} className="text-sm text-xy-text-secondary">太岁基点</label>
      <FieldSelect id={basisId} ariaLabel="太岁基点" value={gz} onChange={runQuery} options={BASIS_OPTIONS} />
    </div>
    {queryError ? <ResultFeedback error={queryError} /> : null}
    {queryLoading ? <ResultFeedback loading loadingText="正在查询…" className={auxiliaryReading.feedback} /> : null}
    {!gz ? <ResultFeedback status="选择太岁基点后查看串宫。" className={auxiliaryReading.feedback} /> : null}
    {query ? (
      <div className={auxiliaryReading.columns}>
        <AuxiliaryReadingCard title="苏国圣十二串宫">
          <ResultGroup title="天干" items={query.干苏} labels={STEMS} selected={selected} onOpenChange={changeStarPopover} />
          <ResultGroup title="地支" items={query.支苏} labels={BRANCHES} selected={selected} onOpenChange={changeStarPopover} />
        </AuxiliaryReadingCard>
        <AuxiliaryReadingCard title="金镖门十二串宫">
          <ResultGroup title="天干" items={query.干} labels={STEMS} selected={selected} onOpenChange={changeStarPopover} />
          <ResultGroup title="地支" items={query.支} labels={BRANCHES} selected={selected} onOpenChange={changeStarPopover} />
        </AuxiliaryReadingCard>
      </div>
    ) : null}
  </div>;

  const plainBundle = useMemo(
    () =>
      buildCnTraditionPlainModel({
        kind: "gong12",
        gong12Summary: { basis: gz, loaded: Boolean(catalog), hasQuery: Boolean(query) },
      }),
    [gz, catalog, query],
  );

  return <DualPersonaStudioFrame
    studio="cntradition"
    title="十二串宫速查"
    testId="cntradition-gong12-dual-studio"
    guideSummary={plainBundle.model.guideLine}
    commandCenter={<span className="text-xs text-xy-text-secondary">{plainBundle.model.headline}</span>}
    getSummaryText={() => plainBundle.summaryText}
    aiPrompt={plainBundle.model.aiPrompts[0]?.prompt}
    plainDeck={({ setViewMode }) => (
      <StudioPlainInsightDeck
        model={plainBundle.model}
        onSwitchToPro={() => setViewMode("pro")}
        testId="cntradition-gong12-plain-deck"
      />
    )}
  >
  <div className={auxiliaryReading.page}>
    <TabPanelGroup aria-label="十二串宫" type="segmented" activeKey={tab} onChange={(next) => { setTab(next); setSelected(null); }} items={[
      { key: "desc", label: "说明", children: description },
      { key: "query", label: "查询", children: results },
    ]} />
  </div>
  </DualPersonaStudioFrame>;
}
