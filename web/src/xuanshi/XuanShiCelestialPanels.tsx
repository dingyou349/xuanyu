import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import React, { type CSSProperties } from "react";
import { formatCount } from "./dataService";
import { gregYearShort } from "./xuanshiDate";
import { FieldSelect } from "../components/shared/FieldSelect";
import { XuanShiPagination } from "./XuanShiPagination";
import { CelestialDecadeChart, CelestialHeatmap, type CelestialSummary } from "./XuanShiCelestialCharts";
import { CelestialEntry, type CelestialRecord } from "./XuanShiCelestialDetail";
import type { CelestialFilterPatch } from "./XuanShiCelestialList";

const MICRO_PAGE_SIZE = 50;

export function unwrapCelestialEvent(raw: unknown): CelestialRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const wrapped = raw as { event?: CelestialRecord; item?: CelestialRecord };
  const candidate = wrapped.event || wrapped.item || (raw as CelestialRecord);
  return candidate && (candidate.event_id || candidate.original || candidate.omen) ? candidate : null;
}

export function dedupeMicroEvents(rawEvents: unknown[]): CelestialRecord[] {
  const seen = new Set<string>();
  return (rawEvents as CelestialRecord[]).filter((e) => {
    const k = `${e.original || e.interpretation || ""}|${e.modern_date_disp || e.date_phrase || ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function countedOptions(
  items: ([string, number] | string)[] | undefined,
  placeholder: string,
  book = false,
) {
  return [
    { value: "", label: placeholder },
    ...(items || []).map((entry) => {
      const [name, count] = Array.isArray(entry) ? entry : [entry, 0];
      const shortLabel = book ? `《${name}》` : name;
      return { value: name, shortLabel, label: `${shortLabel} (${formatCount(count)})` };
    }),
  ];
}

export function CelestialYearsPanel({
  summary,
  microDecade,
  decadeRailRef,
  onSelectDecade,
}: {
  summary: CelestialSummary;
  microDecade: number | null;
  decadeRailRef: React.RefObject<HTMLDivElement | null>;
  onSelectDecade: (dec: number | null) => void;
}) {
  const decades = summary.by_decade || [];
  if (decades.length === 0) return null;
  const max = summary.max_decade_n || Math.max(1, ...decades.map(([, count]) => count));
  return (
    <Card as="section" className="xuanshi-cel-panel" aria-label="十年密度">
      <header className="xuanshi-cel-panel-head">
        <div>
          <h2 className="xuanshi-cel-heading">十年密度</h2>
          <p className="xuanshi-cel-note">选择十年期，打开逐年微年表。</p>
        </div>
        <FieldSelect
          ariaLabel="选择微年表十年期"
          density="compact"
          value={microDecade === null ? "" : String(microDecade)}
          onChange={(next) => onSelectDecade(next === "" ? null : Number(next))}
          options={[
            { value: "", label: "选择十年期" },
            ...decades.map(([year, count]) => ({
              value: String(year),
              label: `${gregYearShort(year)} 年代 · ${formatCount(count)} 条`,
            })),
          ]}
        />
      </header>
      <div ref={decadeRailRef} className="xuanshi-cel-decade-rail" role="region" aria-label="十年密度柱，可横向滚动" tabIndex={0}>
        {decades.map(([year, count], index) => {
          const label = `${gregYearShort(year)} 年代 · ${formatCount(count)} 条`;
          return (
            <Button
              key={year}
              type="button"
              variant="ghost"
              size="field"
              className="xuanshi-cel-decade"
              title={label}
              aria-label={label}
              aria-pressed={microDecade === year}
              style={{ "--xs-decade-height": `${(count / max) * 100}%` } as CSSProperties}
              onClick={() => onSelectDecade(year)}
            >
              <span aria-hidden="true"><i /></span>
              <span aria-hidden="true">
                {index === 0 || year % 200 === 0 || microDecade === year ? gregYearShort(year) : ""}
              </span>
            </Button>
          );
        })}
      </div>
    </Card>
  );
}

export function CelestialMicroPanel({
  microDecade,
  micro,
  microLoading,
  microError,
  microPage,
  onPageChange,
  onClose,
  onRetry,
  onOpenRecord,
}: {
  microDecade: number | null;
  micro: CelestialRecord[];
  microLoading: boolean;
  microError: boolean;
  microPage: number;
  onPageChange: (page: number) => void;
  onClose: () => void;
  onRetry: () => void;
  onOpenRecord: (record: CelestialRecord) => void;
}) {
  if (microDecade === null) return null;
  const totalPages = Math.ceil(micro.length / MICRO_PAGE_SIZE);
  const pageItems = micro.slice((microPage - 1) * MICRO_PAGE_SIZE, microPage * MICRO_PAGE_SIZE);
  return (
    <Card as="section" className="xuanshi-cel-panel" aria-label="逐年微年表">
      <header className="xuanshi-cel-panel-head">
        <div>
          <h2 className="xuanshi-cel-heading">{gregYearShort(microDecade)} 年代 · 微年表</h2>
          {micro.length > 0 && <p className="xuanshi-cel-note">{formatCount(micro.length)} 条天象</p>}
        </div>
        <Button type="button" size="sm" variant="outline" onClick={onClose}>收起</Button>
      </header>
      {microLoading ? (
        <ResultFeedback compact loading loadingText="载入微年表…" />
      ) : microError ? (
        <ResultFeedback
          error="微年表载入失败"
          action={<Button type="button" variant="outline" size="sm" onClick={onRetry}>重试</Button>}
        />
      ) : !pageItems.length ? (
        <ResultFeedback compact empty="该年代无带年天象" />
      ) : (
        <>
          <ul className="xuanshi-cel-records is-micro">
            {pageItems.map((event) => (
              <CelestialEntry key={event.event_id} event={event} onOpen={onOpenRecord} />
            ))}
          </ul>
          <XuanShiPagination label="微年表分页" page={microPage} pages={totalPages} onPage={onPageChange} />
        </>
      )}
    </Card>
  );
}

export function CelestialSourcesPanel({
  summary,
  source,
  history,
  onFilter,
}: {
  summary: CelestialSummary;
  source: string;
  history: string;
  onFilter: (patch: { source?: string; history?: string }) => void;
}) {
  const groups: Array<{ label: string; items?: [string, number][]; field: "source" | "history"; current: string }> = [
    { label: "原始条目", items: summary.by_source, field: "source", current: source },
    { label: "史书", items: summary.by_history, field: "history", current: history },
  ];
  if (groups.every((group) => !group.items?.length)) return null;
  return (
    <div className="xuanshi-cel-source-grid">
      {groups.map(({ label, items, field, current }) =>
        items?.length ? (
          <Card as="section" className="xuanshi-cel-panel" key={field}>
            <h2 className="xuanshi-cel-heading">{label}</h2>
            <ul className="xuanshi-cel-sources">
              {items.map(([name, count]) => (
                <li key={name}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="field"
                    aria-pressed={current === name}
                    onClick={() => onFilter({ [field]: current === name ? "" : name })}
                  >
                    <span>{field === "history" ? `《${name}》` : name}</span>
                    <strong>{formatCount(count)}</strong>
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        ) : null,
      )}
    </div>
  );
}

export function CelestialChartsPanel({
  summary,
  isFiltered,
  dynasty,
  omen,
  source,
  history,
  loading,
  err,
  microDecade,
  micro,
  microLoading,
  microError,
  microPage,
  decadeRailRef,
  onFilterFromChart,
  onSelectDecade,
  onMicroPageChange,
  onRetryMicro,
  onOpenRecord,
  onRetryList,
}: {
  summary: CelestialSummary | null;
  isFiltered: boolean;
  dynasty: string;
  omen: string;
  source: string;
  history: string;
  loading: boolean;
  err: string;
  microDecade: number | null;
  micro: CelestialRecord[];
  microLoading: boolean;
  microError: boolean;
  microPage: number;
  decadeRailRef: React.RefObject<HTMLDivElement | null>;
  onFilterFromChart: (patch: CelestialFilterPatch) => void;
  onSelectDecade: (dec: number | null) => void;
  onMicroPageChange: (page: number) => void;
  onRetryMicro: () => void;
  onOpenRecord: (record: CelestialRecord) => void;
  onRetryList: () => void;
}) {
  if (!summary) {
    return (
      <ResultFeedback
        compact
        loading={loading}
        loadingText="载入天象分布…"
        error={err ? "天象分布载入失败，请稍后重试。" : undefined}
        empty={!loading && !err ? "暂无天象分布数据。" : undefined}
        action={
          err ? (
            <Button type="button" size="sm" variant="outline" onClick={onRetryList}>
              重试
            </Button>
          ) : undefined
        }
      />
    );
  }
  return (
    <>
      {isFiltered && <p className="xuanshi-cel-note">图表按全库统计，点选图表时会保留其余检索条件。</p>}
      <CelestialHeatmap summary={summary} dynasty={dynasty} omen={omen} onFilter={onFilterFromChart} />
      <CelestialYearsPanel
        summary={summary}
        microDecade={microDecade}
        decadeRailRef={decadeRailRef}
        onSelectDecade={onSelectDecade}
      />
      <CelestialMicroPanel
        microDecade={microDecade}
        micro={micro}
        microLoading={microLoading}
        microError={microError}
        microPage={microPage}
        onPageChange={onMicroPageChange}
        onClose={() => onSelectDecade(null)}
        onRetry={onRetryMicro}
        onOpenRecord={onOpenRecord}
      />
      <CelestialDecadeChart />
      <CelestialSourcesPanel summary={summary} source={source} history={history} onFilter={onFilterFromChart} />
    </>
  );
}
