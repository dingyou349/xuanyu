import { VirtualListViewport } from "@/components/shared/dataTable/VirtualListViewport";
import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Button as ShadcnButton } from "@/components/ui/button";
import { MotionCollapse } from "@/components/motion/MotionPrimitives";
import { BarChart3, ChevronDown, Search, X } from "lucide-react";
import React, { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { useDismissOnOutsidePointer } from "@/hooks/useDismissOnOutsidePointer";
import {
  fetchMicrochronology,
  type MicrochronologyEventItem,
  type MicrochronologySummary,
} from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import { FieldSelect } from "../components/shared/FieldSelect";
import { gregYearShort } from "./xuanshiDate";
import {
  XuanShiMicroEventRow,
  XuanShiMicroHistogram,
  XuanShiMicroHoverCard,
  XuanShiMicroMobileSheet,
} from "./XuanShiMicroHoverCard";
import { XuanShiMobileFilterSheet } from "./XuanShiMobileFilterSheet";
import { useXuanShiMobile, XuanShiActiveFilterStrip, type ActiveFilterTag } from "./XuanShiMobileShell";
import { XuanShiListSkeleton } from "./XuanShiSkeleton";

const MICRO_RENDER_LIMIT = 300;
const getMicroRowKey = (e: MicrochronologyEventItem, i: number) => e.event_id || `mev-${i}`;
const QUICK_OMENS = ["日食", "月食", "彗孛", "流星", "客星", "五星", "月犯"] as const;
const CHIP_PICKED =
  "is-picked border-transparent bg-transparent text-xy-accent-contrast shadow-none aria-pressed:border-transparent aria-pressed:bg-transparent aria-pressed:font-medium aria-pressed:text-xy-accent-contrast hover:border-transparent hover:bg-transparent hover:text-xy-accent-contrast";

export interface XuanShiMicroPersistState {
  history: string;
  omen: string;
  decade: number | null;
}

export interface XuanShiMicroProps {
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onOpenCelestial?: (eventId: string) => void;
  onPersist?: (channel: string, state: XuanShiMicroPersistState) => void;
  ui?: {
    micro?: {
      history?: string;
      omen?: string;
      decade?: number | null;
    };
  };
}

export const XuanShiMicro: React.FC<XuanShiMicroProps> = ({
  onHome,
  onImportProfile,
  onOpenCelestial,
  onPersist,
  ui,
}) => {
  const initialMicro = ui?.micro || {};
  const [history, setHistory] = useState<string>(initialMicro.history || "");
  const [omen, setOmen] = useState<string>(initialMicro.omen || "");
  const [omenInput, setOmenInput] = useState<string>(initialMicro.omen || "");
  const [decade, setDecade] = useState<number | null>(
    initialMicro.decade != null ? initialMicro.decade : null,
  );

  const [events, setEvents] = useState<MicrochronologyEventItem[]>([]);
  const [summary, setSummary] = useState<MicrochronologySummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  const [hover, setHover] = useState<MicrochronologyEventItem | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<Element | null>(null);
  const [chartOpenMobile, setChartOpenMobile] = useState(false);
  const hoverRef = useRef<HTMLDivElement>(null);
  const { phone, compactHeader } = useXuanShiMobile();
  const hoverPos = useBoundedFloating(hoverRef, hoverAnchor, { side: "right", margin: 12, gapX: 12, flipX: true }, hover);
  const loadSeqRef = useRef<number>(0);

  const showHover = useCallback((e: React.MouseEvent | React.FocusEvent, ev: MicrochronologyEventItem) => {
    if (phone) return;
    setHover(ev);
    setHoverAnchor(e.currentTarget);
  }, [phone]);

  const hideHover = useCallback(() => {
    setHover(null);
    setHoverAnchor(null);
  }, []);

  const toggleHover = useCallback((e: React.MouseEvent, ev: MicrochronologyEventItem) => {
    if (phone) {
      setHover(ev);
      return;
    }
    setHover((prev) => {
      if (prev?.event_id === ev.event_id) {
        setHoverAnchor(null);
        return null;
      }
      setHoverAnchor(e.currentTarget);
      return ev;
    });
  }, [phone]);

  const visibleEvents = useMemo(() => events.slice(0, MICRO_RENDER_LIMIT), [events]);

  const renderMicroRow = useCallback(
    (e: MicrochronologyEventItem) => (
      <XuanShiMicroEventRow
        event={e}
        onShowHover={showHover}
        onToggleHover={toggleHover}
        onHideHover={hideHover}
        onOpenCelestial={onOpenCelestial}
        onImportProfile={onImportProfile}
      />
    ),
    [hideHover, onImportProfile, onOpenCelestial, showHover, toggleHover],
  );

  useDismissOnOutsidePointer(!phone && Boolean(hover), hideHover, [
    ".xuanshi-micro-hover",
    "[data-touch-tooltip-trigger]",
  ]);

  const load = async (curHistory = history, curOmen = omen, curDecade = decade) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErr("");
    try {
      const r = await fetchMicrochronology({
        history: curHistory || undefined,
        omen_type: curOmen || undefined,
        decade: curDecade != null ? curDecade : undefined,
        limit: MICRO_RENDER_LIMIT,
      });
      if (seq !== loadSeqRef.current) return;
      setEvents(r.events || []);
      setSummary(r.summary || null);
      setLoading(false);
    } catch (e: unknown) {
      if (seq !== loadSeqRef.current) return;
      setLoading(false);
      setErr(e instanceof Error ? e.message : String(e));
    }
    onPersist?.("micro", { history: curHistory, omen: curOmen, decade: curDecade });
  };

  useEffect(() => {
    void load(history, omen, decade);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setFilter = (patch: { history?: string; omen?: string; decade?: number | null }) => {
    const newHist = patch.history !== undefined ? patch.history : history;
    const newOmen = patch.omen !== undefined ? patch.omen : omen;
    const newDec = patch.decade !== undefined ? patch.decade : decade;
    setHistory(newHist);
    setOmen(newOmen);
    if (patch.omen !== undefined) setOmenInput(newOmen);
    setDecade(newDec);
    void load(newHist, newOmen, newDec);
  };

  const clearAllFilters = () => {
    setHistory("");
    setOmen("");
    setOmenInput("");
    setDecade(null);
    void load("", "", null);
  };

  const byDecade: Array<[number, number]> = (summary?.by_decade || []).map((row) => [
    Number(row[0]) || 0,
    Number(row[1]) || 0,
  ]);
  const byHistory: Array<[string, number]> = (summary?.by_history || []).map((row) => [
    String(row[0] ?? ""),
    Number(row[1]) || 0,
  ]);
  const byOmen: Array<[string, number]> = (summary?.by_omen || []).map((row) => [
    String(row[0] ?? ""),
    Number(row[1]) || 0,
  ]);
  const maxDec = byDecade.reduce((m, d) => Math.max(m, d[1] || 0), 1);
  const maxHist = byHistory[0]?.[1] || 1;
  const maxOmen = byOmen[0]?.[1] || 1;
  const isFiltered = !!(history || omen || decade != null);
  const totalCount = summary?.total || 0;
  const withYearCount = summary?.with_year || 0;

  const activeTags: ActiveFilterTag[] = [
    ...(history ? [{ key: "hist", label: `《${history}》`, onRemove: () => setFilter({ history: "" }) }] : []),
    ...(omen ? [{ key: "omen", label: `征兆：${omen}`, onRemove: () => setFilter({ omen: "" }) }] : []),
    ...(decade != null ? [{ key: "dec", label: `${gregYearShort(decade)}年代`, onRemove: () => setFilter({ decade: null }) }] : []),
  ];
  const topDecades = [...byDecade].sort((a, b) => b[1] - a[1]).slice(0, 14).sort((a, b) => a[0] - b[0]);
  const quickOmenList = QUICK_OMENS.filter((name) => byOmen.some(([o]) => o === name));

  return (
    <div className="xuanshi-micro-root">
      {!compactHeader && (
        <div className="xuanshi-crumbs">
          <ShadcnButton variant="ghost" size="xs" motionPreset="press" type="button" data-xuanshi-action className="xuanshi-crumb h-auto p-0 hover:border-transparent hover:bg-transparent" onClick={() => onHome?.()}>首页</ShadcnButton>
          <span className="xuanshi-crumb-sep">/</span><span>图谱</span><span className="xuanshi-crumb-sep">/</span><span>天象微年表</span>
        </div>
      )}
      {compactHeader ? (
        <div className="xy-xs-m-summary-bar" role="status" data-testid="xuanshi-compact-header">
          <span>当前 <strong>{totalCount.toLocaleString()}</strong> 条天象 · <strong>{withYearCount.toLocaleString()}</strong> 条可定公历年</span>
        </div>
      ) : (
        <header className="xuanshi-micro-header">
          <h1 className="xuanshi-display is-hero">天象微年表</h1>
          <div className="xuanshi-section-sub">
            来自星象大典公开事件库；当前筛选 <b className="text-xy-text">{totalCount.toLocaleString()}</b> 条事件，其中{" "}
            <b className="text-xy-accent">{withYearCount.toLocaleString()}</b> 条已有公历年份。
          </div>
        </header>
      )}

      <section className="xuanshi-ev-deck xuanshi-micro-deck" aria-label="微年表筛选栏">
        <div className="xuanshi-micro-toolbar-row">
          {!phone && (
            <div className="w-[172px] max-w-full shrink-0">
              <FieldSelect
                ariaLabel="微年表史书"
                density="compact"
                value={history}
                onChange={(value) => setFilter({ history: value })}
                options={[{ value: "", label: "全部史书" }, ...byHistory.map(([hName, count]) => ({ value: hName, label: `《${hName}》（${count}）` }))]}
              />
            </div>
          )}

          <div className="xuanshi-ov-search-field min-h-9 flex-1">
            <Search className="xuanshi-ov-search-ico" aria-hidden="true" />
            <ShadcnInput
              type="text"
              className="xuanshi-ov-search-input h-8 flex-1 border-0 bg-transparent px-0 text-[13px] shadow-none focus-visible:ring-0"
              placeholder="征兆筛选(如:日食 / 彗 / 流星)"
              aria-label="征兆筛选"
              value={omenInput}
              onChange={(e) => setOmenInput(e.target.value)}
              onKeyDown={(e) => { if (!e.nativeEvent.isComposing && e.keyCode !== 229 && e.key === "Enter") setFilter({ omen: omenInput.trim() }); }}
            />
            {omenInput ? (
              <ShadcnButton variant="ghost" size="icon-xs" motionPreset="press" type="button" aria-label="清空征兆输入" className="size-6 rounded-full text-xy-text-muted" onClick={() => setFilter({ omen: "" })}>
                <X className="size-3.5" aria-hidden="true" />
              </ShadcnButton>
            ) : null}
          </div>

          <ShadcnButton variant="default" size="sm" motionPreset="press" type="button" className="h-9 rounded-[12px] px-4" onClick={() => setFilter({ omen: omenInput.trim() })}>
            筛选
          </ShadcnButton>

          {phone && (
            <XuanShiMobileFilterSheet title="按史书与征兆筛选" activeCount={[history, omen, decade != null ? "1" : ""].filter(Boolean).length} summaryText={`查看 ${totalCount.toLocaleString()} 条天象`} onReset={clearAllFilters}>
              {(close) => (
                <>
                  <FieldSelect ariaLabel="微年表史书" label="按史书" value={history} onChange={(value) => { setFilter({ history: value }); close(); }}
                    options={[{ value: "", label: "全部史书" }, ...byHistory.map(([hName, count]) => ({ value: hName, label: `《${hName}》（${count}）` }))]} />
                  <div className="flex flex-wrap gap-1.5">
                    {byOmen.slice(0, 18).map(([oName, n]) => (
                      <ShadcnButton key={oName} variant="pill" size="xs" motionPreset="press" type="button" className={`xuanshi-ios-chip min-h-9 rounded-full${omen === oName ? ` ${CHIP_PICKED}` : ""}`} onClick={() => { setFilter({ omen: omen === oName ? "" : oName }); close(); }}>
                        {oName} ({n})
                      </ShadcnButton>
                    ))}
                  </div>
                </>
              )}
            </XuanShiMobileFilterSheet>
          )}

          {isFiltered && !phone && (
            <ShadcnButton variant="ghost" size="xs" motionPreset="press" type="button" data-xuanshi-action className="rounded-full text-xy-accent hover:border-transparent hover:bg-xy-accent-soft" onClick={clearAllFilters}>
              清空
            </ShadcnButton>
          )}
        </div>

        {!phone && quickOmenList.length > 0 && (
          <div className="xuanshi-ev-facet-row" role="group" aria-label="快捷征兆筛选">
            <span className="xuanshi-ev-facet-key">常见天象</span>
            <div className="xuanshi-ev-rail-primary">
              <ShadcnButton variant="pill" size="xs" motionPreset="press" type="button" aria-pressed={!omen}
                className={`xuanshi-ios-chip relative isolate rounded-full${!omen ? ` ${CHIP_PICKED}` : ""}`}
                onClick={() => setFilter({ omen: "" })}>
                全部征兆
              </ShadcnButton>
              {quickOmenList.map((name) => {
                const active = omen === name;
                return (
                  <ShadcnButton key={name} variant="pill" size="xs" motionPreset="press" type="button" aria-pressed={active}
                    className={`xuanshi-ios-chip relative isolate rounded-full${active ? ` ${CHIP_PICKED}` : ""}`}
                    onClick={() => setFilter({ omen: active ? "" : name })}>
                    {name}
                  </ShadcnButton>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {phone && <XuanShiActiveFilterStrip tags={activeTags} onClearAll={clearAllFilters} />}

      {phone && topDecades.length > 0 && (
        <div className="my-2 flex flex-col gap-2">
          <div className="xy-xs-m-decade-strip" role="group" aria-label="高频年代快捷筛选">
            <ShadcnButton variant="pill" size="xs" motionPreset="press" type="button" className={`xy-xs-m-decade-pill${decade == null ? " is-active" : ""}`} aria-pressed={decade == null} onClick={() => setFilter({ decade: null })}>
              全部年代
            </ShadcnButton>
            {topDecades.map(([decVal, count]) => (
              <ShadcnButton key={decVal} variant="pill" size="xs" motionPreset="press" type="button" className={`xy-xs-m-decade-pill${decade === decVal ? " is-active" : ""}`} aria-pressed={decade === decVal} onClick={() => setFilter({ decade: decade === decVal ? null : decVal })}>
                {decVal}s · {count}
              </ShadcnButton>
            ))}
          </div>
          <ShadcnButton variant="outline" size="sm" motionPreset="press" type="button" className="min-h-10 w-full justify-between rounded-xl" aria-expanded={chartOpenMobile} onClick={() => setChartOpenMobile((v) => !v)}>
            <span className="inline-flex items-center gap-1.5">
              <BarChart3 className="size-3.5 text-xy-accent" aria-hidden="true" />
              <span>十年期密度直方图{decade != null ? `（已选 ${decade}s）` : ""}</span>
            </span>
            <ChevronDown className={`xuanshi-ev-chev size-4${chartOpenMobile ? " is-open" : ""}`} aria-hidden="true" />
          </ShadcnButton>
        </div>
      )}

      {(!phone || chartOpenMobile) && (
        <MotionCollapse open={!phone || chartOpenMobile}>
          <XuanShiMicroHistogram
            byDecade={byDecade}
            maxDec={maxDec}
            decade={decade}
            phone={phone}
            onSelectDecade={(next) => setFilter({ decade: next })}
          />
        </MotionCollapse>
      )}

      <div className="xuanshi-micro-grid">
        {!phone && (
          <aside className="xuanshi-micro-aside">
            <div className="xuanshi-cel-panel xuanshi-micro-side-card">
              <div className="xuanshi-stat-label mb-2 text-left">按史书</div>
              <div className="xuanshi-celcol-list xuanshi-thin-scroll max-h-[256px] overflow-y-auto">
                {byHistory.map(([hName, n]) => (
                  <ShadcnButton
                    variant="ghost"
                    size="xs"
                    motionPreset="press"
                    type="button"
                    data-xuanshi-action
                    key={hName}
                    className={`xuanshi-celcol-row xuanshi-micro-facet-row h-auto w-full justify-between rounded-lg px-2 py-1.5 font-normal hover:border-transparent${history === hName ? " is-active" : ""}`}
                    style={{ "--xs-row-pct": `${Math.max(4, Math.round((Math.log1p(n) / Math.log1p(maxHist)) * 100))}%` } as CSSProperties}
                    aria-pressed={history === hName}
                    onClick={() => setFilter({ history: history === hName ? "" : hName })}
                  >
                    <span className="xuanshi-celcol-name">《{hName}》</span>
                    <span className="xuanshi-celcol-n">{(n || 0).toLocaleString()}</span>
                  </ShadcnButton>
                ))}
              </div>
            </div>

            <div className="xuanshi-cel-panel xuanshi-micro-side-card">
              <div className="xuanshi-stat-label mb-2 text-left">按征兆类型</div>
              <div className="xuanshi-celcol-list xuanshi-thin-scroll max-h-[256px] overflow-y-auto">
                {byOmen.map(([oName, n]) => (
                  <ShadcnButton
                    variant="ghost"
                    size="xs"
                    motionPreset="press"
                    type="button"
                    data-xuanshi-action
                    key={oName}
                    className={`xuanshi-celcol-row xuanshi-micro-facet-row h-auto w-full justify-between rounded-lg px-2 py-1.5 font-normal hover:border-transparent${omen === oName ? " is-active" : ""}`}
                    style={{ "--xs-row-pct": `${Math.max(4, Math.round((Math.log1p(n) / Math.log1p(maxOmen)) * 100))}%` } as CSSProperties}
                    aria-pressed={omen === oName}
                    onClick={() => setFilter({ omen: omen === oName ? "" : oName })}
                  >
                    <span className="xuanshi-celcol-name">{oName}</span>
                    <span className="xuanshi-celcol-n">{(n || 0).toLocaleString()}</span>
                  </ShadcnButton>
                ))}
              </div>
            </div>
          </aside>
        )}

        <div className="xuanshi-evlist is-spacious">
          {loading && events.length === 0 ? (
            <XuanShiListSkeleton rows={6} label="载入微年表…" />
          ) : err ? (
            <div className="xuanshi-ov-error">
              <div className="xuanshi-ov-error-text">微年表载入失败，请稍后重试</div>
              <ShadcnButton variant="ghost" size="sm" motionPreset="press" type="button" data-xuanshi-action className="xuanshi-link h-auto p-0" onClick={() => void load()}>
                重试
              </ShadcnButton>
            </div>
          ) : !events.length ? (
            <div className="xuanshi-ov-error">
              <div className="xuanshi-ov-empty-text">无匹配天象</div>
            </div>
          ) : (
            <div className={`flex flex-col gap-2.5 transition-opacity duration-150${loading ? " opacity-60" : ""}`}>
              <VirtualListViewport
                items={visibleEvents}
                getItemKey={getMicroRowKey}
                estimateSize={178}
                overscan={10}
                virtualizeThreshold={24}
                maxHeight={phone ? "72dvh" : "calc(100dvh - 220px)"}
                gap={10}
                className="xuanshi-thin-scroll"
                ariaLabel="天象微年表记录列表"
                renderItem={renderMicroRow}
              />

              {events.length >= MICRO_RENDER_LIMIT || totalCount > MICRO_RENDER_LIMIT ? (
                <div className="px-4 py-3 text-center text-xs text-xy-text-muted">
                  {phone ? "仅显示前 300 条；可点上方筛选收窄范围。" : "仅显示前 300 条；如需更细可结合左侧筛选。"}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {hover && !phone && hoverPos ? <XuanShiMicroHoverCard hover={hover} hoverPos={hoverPos} hoverRef={hoverRef} /> : null}
      {phone && hover && (
        <XuanShiMicroMobileSheet
          hover={hover}
          onClose={hideHover}
          onOpenCelestial={onOpenCelestial}
          onImportProfile={onImportProfile}
        />
      )}
    </div>
  );
};
