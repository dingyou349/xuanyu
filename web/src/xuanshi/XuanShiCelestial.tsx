import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { ResultFeedback } from "@/components/ui/feedback";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useDismissOnOutsidePointer } from "@/hooks/useDismissOnOutsidePointer";
import { ArrowLeft, ChartNoAxesCombined, List } from "lucide-react";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  fetchCelestial,
  fetchMicrochronology,
  fetchCelestialEvent,
  formatCount,
} from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import { XuanShiMasterDetailSplit } from "./XuanShiMasterDetailSplit";
import { useXuanShiMobile } from "./XuanShiMobileShell";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import type { CelestialSummary } from "./XuanShiCelestialCharts";
import {
  CelestialHoverCard,
  XuanShiCelestialDetail,
  nearSame,
  type CelestialChartTarget,
  type CelestialRecord,
} from "./XuanShiCelestialDetail";
import {
  XuanShiCelestialFilterBar,
  XuanShiCelestialResultsSection,
  type CelestialFilterPatch,
} from "./XuanShiCelestialList";
import {
  CelestialChartsPanel,
  dedupeMicroEvents,
  unwrapCelestialEvent,
} from "./XuanShiCelestialPanels";

export { nearSame };

type CelestialView = "events" | "charts";
const EVENT_PAGE_SIZE = 20;

export interface XuanShiCelestialPersistState {
  dynasty?: string;
  omen?: string;
  q?: string;
  page?: number;
  history?: string;
  source?: string;
  yearFrom?: number | string;
  yearTo?: number | string;
  crosswalk?: string;
  inChapter?: string;
  view?: CelestialView;
}

export interface XuanShiCelestialProps {
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (d: CelestialRecord, target: CelestialChartTarget) => void;
  onPersist?: (channel: string, state: XuanShiCelestialPersistState) => void;
  openCelestialEvent?: string | null;
  ui?: {
    celestial?: XuanShiCelestialPersistState;
  };
}

export const XuanShiCelestial: React.FC<XuanShiCelestialProps> = ({
  onHome,
  onImportProfile,
  onChartLink,
  onPersist,
  openCelestialEvent,
  ui,
}) => {
  const f = ui?.celestial || {};

  const [dynasty, setDynasty] = useState<string>(f.dynasty || "");
  const [omen, setOmen] = useState<string>(typeof f.omen === "string" ? f.omen : "");
  const [history, setHistory] = useState<string>(f.history || "");
  const [source, setSource] = useState<string>(f.source || "");
  const [yearFrom, setYearFrom] = useState<string>(f.yearFrom != null ? String(f.yearFrom) : "");
  const [yearTo, setYearTo] = useState<string>(f.yearTo != null ? String(f.yearTo) : "");
  const [crosswalk, setCrosswalk] = useState<string>(f.crosswalk || "");
  const [inChapter, setInChapter] = useState<string>(f.inChapter || "");
  const [q, setQ] = useState<string>(f.q || "");
  const [qInput, setQInput] = useState<string>(f.q || "");
  const [page, setPage] = useState<number>(f.page || 1);
  const [view, setView] = useState<CelestialView>(f.view === "charts" ? "charts" : "events");
  const advancedCount = [history, source, yearFrom, yearTo, crosswalk, inChapter].filter(Boolean).length;
  const [advancedOpen, setAdvancedOpen] = useState(advancedCount > 0);
  const yearId = useId();
  const { phone } = useXuanShiMobile();

  const [events, setEvents] = useState<CelestialRecord[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [pages, setPages] = useState<number>(0);
  const [summary, setSummary] = useState<CelestialSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  const [selected, setSelected] = useState<CelestialRecord | { _loading: true } | null>(
    openCelestialEvent ? { _loading: true } : null,
  );

  const [microDecade, setMicroDecade] = useState<number | null>(null);
  const [micro, setMicro] = useState<CelestialRecord[]>([]);
  const [microLoading, setMicroLoading] = useState<boolean>(false);
  const [microError, setMicroError] = useState(false);
  const [microPage, setMicroPage] = useState<number>(1);

  const [hover, setHover] = useState<CelestialRecord | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<Element | null>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const hoverPos = useBoundedFloating(hoverRef, hoverAnchor, { side: "right", margin: 12, gapX: 12, flipX: true }, hover);

  const catalogRef = useRef<HTMLDivElement>(null);
  const detailHeaderRef = useRef<HTMLElement>(null);
  const detailTitleRef = useRef<HTMLHeadingElement>(null);
  const resultsTitleRef = useRef<HTMLHeadingElement>(null);
  const decadeRailRef = useRef<HTMLDivElement>(null);
  const restoreEntryRef = useRef<string | null>(null);
  const focusResultsRef = useRef(false);
  const detailSeqRef = useRef(0);
  const loadSeqRef = useRef<number>(0);
  const microSeqRef = useRef<number>(0);
  const previousYearsRef = useRef([yearFrom, yearTo]);

  const showHover = (anchor: Element, record: CelestialRecord) => {
    if (phone) return;
    setHover(record);
    setHoverAnchor(anchor);
  };

  const hideHover = useCallback(() => {
    setHover(null);
    setHoverAnchor(null);
  }, []);

  useDismissOnOutsidePointer(Boolean(hover), hideHover, [".xuanshi-micro-hover", ".xuanshi-cel-records"]);

  function showRecord(record: CelestialRecord) {
    detailSeqRef.current += 1;
    restoreEntryRef.current = record.event_id;
    hideHover();
    setSelected(record);
  }

  function closeRecord() {
    detailSeqRef.current += 1;
    setSelected(null);
  }

  function revealResults() {
    resultsTitleRef.current?.focus({ preventScroll: true });
    resultsTitleRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }

  useEffect(() => {
    if (selected) {
      detailTitleRef.current?.focus({ preventScroll: true });
      detailHeaderRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
      return;
    }
    const recordId = restoreEntryRef.current;
    if (recordId) {
      restoreEntryRef.current = null;
      const entry = Array.from(catalogRef.current?.querySelectorAll<HTMLElement>("[data-celestial-entry]") || []).find(
        (element) => element.dataset.celestialEntry === recordId,
      );
      if (entry) {
        entry.focus({ preventScroll: true });
        entry.scrollIntoView?.({ block: "nearest", behavior: "instant" });
      }
    }
    if (view === "events" && focusResultsRef.current) {
      focusResultsRef.current = false;
      revealResults();
    }
  }, [selected, view]);

  useEffect(() => {
    if (selected || view !== "charts" || microDecade === null) return;
    const rail = decadeRailRef.current;
    const activeBar = rail?.querySelector('button[aria-pressed="true"]');
    if (!rail || !activeBar || rail.scrollWidth <= rail.clientWidth) return;
    const bounds = rail.getBoundingClientRect();
    const active = activeBar.getBoundingClientRect();
    if (active.left < bounds.left || active.right > bounds.right) {
      rail.scrollLeft += active.left - bounds.left - (rail.clientWidth - active.width) / 2;
    }
  }, [microDecade, selected, view]);

  const persistState = (curPage: number) => {
    onPersist?.("celestial", {
      dynasty, omen, q, page: curPage, history, source, yearFrom, yearTo, crosswalk, inChapter,
    });
  };

  const loadList = async (targetPage = page) => {
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setErr("");
    try {
      const r = await fetchCelestial({
        dynasty: dynasty || undefined,
        omen: omen || undefined,
        history: history || undefined,
        source: source || undefined,
        year_from: yearFrom !== "" ? parseInt(yearFrom, 10) : undefined,
        year_to: yearTo !== "" ? parseInt(yearTo, 10) : undefined,
        has_crosswalk: crosswalk !== "" ? crosswalk : undefined,
        in_chapter: inChapter !== "" ? inChapter : undefined,
        q: q || undefined,
        page: targetPage,
        page_size: EVENT_PAGE_SIZE,
      });
      if (seq !== loadSeqRef.current) return;
      setEvents(r.events || r.items || []);
      setTotal(r.total || 0);
      setPages(r.pages || 0);
      if (r.global_summary) setSummary(r.global_summary);
      setLoading(false);
    } catch (e: unknown) {
      if (seq !== loadSeqRef.current) return;
      setLoading(false);
      setErr(e instanceof Error ? e.message : String(e));
    }
    persistState(targetPage);
  };

  const applyFilter = (patch: CelestialFilterPatch) => {
    if (patch.dynasty !== undefined) setDynasty(patch.dynasty);
    if (patch.omen !== undefined) setOmen(patch.omen);
    if (patch.history !== undefined) setHistory(patch.history);
    if (patch.source !== undefined) setSource(patch.source);
    if (patch.yearFrom !== undefined) setYearFrom(patch.yearFrom);
    if (patch.yearTo !== undefined) setYearTo(patch.yearTo);
    if (patch.crosswalk !== undefined) setCrosswalk(patch.crosswalk);
    if (patch.inChapter !== undefined) setInChapter(patch.inChapter);
    if (patch.q !== undefined) {
      setQ(patch.q);
      setQInput(patch.q);
    }
    setPage(1);
  };

  useEffect(() => {
    const previous = previousYearsRef.current;
    const yearsChanged = previous[0] !== yearFrom || previous[1] !== yearTo;
    previousYearsRef.current = [yearFrom, yearTo];
    ++loadSeqRef.current;
    if (yearsChanged) {
      setLoading(true);
      const timer = setTimeout(() => void loadList(page), 450);
      return () => {
        clearTimeout(timer);
        ++loadSeqRef.current;
      };
    }
    void loadList(page);
    return () => {
      ++loadSeqRef.current;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynasty, omen, history, source, crosswalk, inChapter, q, page, yearFrom, yearTo]);

  const loadMicro = async (dec: number | null, retry = false) => {
    const seq = ++microSeqRef.current;
    setMicro([]);
    setMicroError(false);
    if (dec === null || (!retry && microDecade === dec)) {
      setMicroDecade(null);
      setMicroLoading(false);
      return;
    }
    setMicroDecade(dec);
    setMicroLoading(true);
    setMicroPage(1);
    try {
      const r = await fetchMicrochronology({ decade: dec });
      if (seq !== microSeqRef.current) return;
      setMicro(dedupeMicroEvents(r.events || []));
      setMicroLoading(false);
    } catch {
      if (seq !== microSeqRef.current) return;
      setMicroLoading(false);
      setMicroError(true);
    }
  };

  useEffect(() => {
    if (!openCelestialEvent) return;
    const request = ++detailSeqRef.current;
    setSelected({ _loading: true });
    fetchCelestialEvent(openCelestialEvent)
      .then((result) => {
        if (request !== detailSeqRef.current) return;
        setSelected(unwrapCelestialEvent(result));
      })
      .catch(() => {
        if (request === detailSeqRef.current) setSelected(null);
      });
    return () => {
      detailSeqRef.current += 1;
    };
  }, [openCelestialEvent]);

  function changeView(next: CelestialView) {
    hideHover();
    setView(next);
    onPersist?.("celestial", { view: next });
  }

  function filterFromChart(patch: Parameters<typeof applyFilter>[0]) {
    focusResultsRef.current = true;
    if (patch.history || patch.source) setAdvancedOpen(true);
    applyFilter(patch);
    changeView("events");
  }

  const detailView = selected ? (
    "_loading" in selected ? (
      <div className="xuanshi-celestial">
        <header ref={detailHeaderRef} className="xuanshi-cel-detail-heading">
          <Button type="button" variant="ghost" size="sm" onClick={closeRecord}>
            <ArrowLeft aria-hidden="true" /> 返回列表
          </Button>
          <h1 ref={detailTitleRef} tabIndex={-1} className="xuanshi-display is-hero">天象详情</h1>
        </header>
        <ResultFeedback loading loadingText="载入天象…" />
      </div>
    ) : (
      <XuanShiCelestialDetail event={selected} detailHeaderRef={detailHeaderRef} detailTitleRef={detailTitleRef} onClose={closeRecord} onChartLink={onChartLink} onImportProfile={onImportProfile} />
    )
  ) : null;

  const sm = summary || {};
  const hasChapterSamples = typeof sm.in_chapter === "number" && sm.in_chapter > 0;
  const metrics = [
    { label: "可推公历年", number: sm.with_year, emptyText: null },
    { label: "已交叉社会事件", number: sm.has_crosswalk, emptyText: null },
    { label: "精选章稿样本", number: hasChapterSamples ? sm.in_chapter : null, emptyText: "编校中" },
  ];
  const isFiltered = [q, qInput, dynasty, omen, history, source, yearFrom, yearTo, crosswalk, inChapter].some(Boolean);

  const masterView = (
    <div className="xuanshi-celestial" ref={catalogRef}>
      <XuanShiPageHeader title="星象大典" group="天象" onHome={onHome}>
        收录历代正史天文志 {formatCount(sm.total)} 条天象实录
      </XuanShiPageHeader>
      <dl className="xuanshi-cel-metrics">
        {metrics.map((item) => (
          <div key={item.label}>
            <dt>{item.label}</dt>
            <dd className={item.emptyText ? "is-muted" : undefined}>
              {item.emptyText ?? formatCount(item.number)}
            </dd>
          </div>
        ))}
      </dl>

      <Tabs value={view} onValueChange={(next) => changeView(next as CelestialView)} className="xuanshi-cel-tabs">
        <TabsList variant="segmented" shape="pill" fill={false} className="xuanshi-cel-seg-list" aria-label="星象大典视图">
          <TabsTrigger value="events"><List aria-hidden="true" /> 天象记录</TabsTrigger>
          <TabsTrigger value="charts"><ChartNoAxesCombined aria-hidden="true" /> 分布图表</TabsTrigger>
        </TabsList>

        <TabsContent value="events" className="xuanshi-cel-pane">
          <XuanShiCelestialFilterBar
            sm={sm}
            yearId={yearId}
            q={q}
            qInput={qInput}
            dynasty={dynasty}
            omen={omen}
            history={history}
            source={source}
            yearFrom={yearFrom}
            yearTo={yearTo}
            crosswalk={crosswalk}
            inChapter={inChapter}
            advancedCount={advancedCount}
            advancedOpen={advancedOpen}
            isFiltered={isFiltered}
            onQInputChange={setQInput}
            onAdvancedOpenChange={setAdvancedOpen}
            onApplyFilter={applyFilter}
          />
          <XuanShiCelestialResultsSection
            resultsTitleRef={resultsTitleRef}
            loading={loading}
            err={err}
            total={total}
            events={events}
            page={page}
            pages={pages}
            onRetry={() => void loadList(page)}
            onOpenRecord={showRecord}
            onPreview={showHover}
            onPreviewEnd={hideHover}
            onPageChange={(next) => {
              hideHover();
              setPage(next);
              revealResults();
            }}
          />
        </TabsContent>

        <TabsContent value="charts" className="xuanshi-cel-pane">
          <CelestialChartsPanel
            summary={summary}
            isFiltered={isFiltered}
            dynasty={dynasty}
            omen={omen}
            source={source}
            history={history}
            loading={loading}
            err={err}
            microDecade={microDecade}
            micro={micro}
            microLoading={microLoading}
            microError={microError}
            microPage={microPage}
            decadeRailRef={decadeRailRef}
            onFilterFromChart={filterFromChart}
            onSelectDecade={(dec) => void loadMicro(dec)}
            onMicroPageChange={setMicroPage}
            onRetryMicro={() => void loadMicro(microDecade, true)}
            onOpenRecord={showRecord}
            onRetryList={() => void loadList(page)}
          />
        </TabsContent>
      </Tabs>

      {hover && !phone && hoverPos && <CelestialHoverCard hover={hover} hoverPos={hoverPos} hoverRef={hoverRef} />}
    </div>
  );

  const detailKey = selected ? ("_loading" in selected ? "loading" : String(selected.event_id ?? "selected")) : null;
  return <XuanShiMasterDetailSplit hasDetail={Boolean(selected)} master={masterView} detail={detailView} detailLabel="天象详情" detailKey={detailKey} onCloseDetail={closeRecord} />;
};
