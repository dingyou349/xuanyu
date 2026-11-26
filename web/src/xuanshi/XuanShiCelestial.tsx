import { useBoundedFloating } from "@/components/shared/floatingPosition";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { FieldRow } from "@/components/shared/FieldLayout";
import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { RESPONSIVE_QUERIES } from "@/design/breakpoints";
import { ArrowLeft, ChartNoAxesCombined, ChevronDown, ChevronRight, List, Search, SlidersHorizontal } from "lucide-react";
import React, { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  fetchCelestial,
  fetchMicrochronology,
  fetchCelestialEvent,
  convertCelestialToProfile,
  type CelestialEventItem,
  formatCount,
} from "./dataService";
import type { UserProfile } from "../profile/profileManager";
import {
  resolveChartDate,
  collapseSoftBreaks,
  celestialCalendarLabel,
  celestialDateWithCalendar,
  chartDateExactLabel,
  gregYearShort,
} from "./xuanshiDate";
import { renderMarkdown } from "./xuanshiMarkdown";
import XuanShiStar from "./XuanShiStar";
import { XQSelect } from "../components/xq-ui/XQSelect";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiPagination } from "./XuanShiPagination";
import { CelestialDecadeChart, CelestialHeatmap, type CelestialSummary } from "./XuanShiCelestialCharts";

type CelestialRecord = CelestialEventItem & { source_label?: string; routing_theme?: string };
type CelestialView = "events" | "charts";
const EVENT_PAGE_SIZE = 20;
const MICRO_PAGE_SIZE = 50;

export function celBookmarkItem(e: CelestialRecord) {
  return {
    kind: "celestial",
    ref: e.event_id,
    title: e.date_phrase || (e.original || "").slice(0, 16) || e.event_id,
    subtitle: [e.omen, e.dynasty].filter(Boolean).join(" · "),
  };
}

// 白话与原文字符集重合 >0.85 视为近乎相同(硬古文白话≈原文)→ 隐藏白话免冗余
export function nearSame(a?: string | null, b?: string | null): boolean {
  if (!a || !b) return false;
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  sa.forEach((c) => {
    if (sb.has(c)) inter++;
  });
  return inter / Math.max(sa.size, sb.size, 1) > 0.85;
}

export interface XuanShiCelestialProps {
  onHome?: () => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  onChartLink?: (d: any, target: "astrochart" | "guolao" | "planetarium") => void;
  onPersist?: (channel: string, state: any) => void;
  openCelestialEvent?: string | null;
  ui?: {
    celestial?: {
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
    };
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

  // 筛选状态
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
  const phone = useMediaQuery(RESPONSIVE_QUERIES.workbenchPhone, false, { widthFallback: true });

  // 列表与聚合数据
  const [events, setEvents] = useState<CelestialRecord[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [pages, setPages] = useState<number>(0);
  const [summary, setSummary] = useState<CelestialSummary | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [err, setErr] = useState<string>("");

  // 详情模式：选中的天象事件
  const [selected, setSelected] = useState<CelestialRecord | { _loading: true } | null>(
    openCelestialEvent ? { _loading: true } : null
  );

  // 微年表下钻
  const [microDecade, setMicroDecade] = useState<number | null>(null);
  const [micro, setMicro] = useState<CelestialRecord[]>([]);
  const [microLoading, setMicroLoading] = useState<boolean>(false);
  const [microError, setMicroError] = useState(false);
  const [microPage, setMicroPage] = useState<number>(1);

  // 浮窗 hover
  const [hover, setHover] = useState<CelestialRecord | null>(null);
  const [hoverAnchor, setHoverAnchor] = useState<Element | null>(null);
  const hoverRef = useRef<HTMLDivElement>(null);
  const hoverPos = useBoundedFloating(hoverRef,hoverAnchor,{side:"right",margin:12,gapX:12,flipX:true},hover);

  // Refs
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

  // 浮窗卡展示与位置定位
  const showHover = (anchor: Element, record: CelestialRecord) => {
    if (phone) return;
    setHover(record);
    setHoverAnchor(anchor);
  };

  const hideHover = () => {
    setHover(null);
  };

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

  useEffect(() => {
    if (selected) {
      detailTitleRef.current?.focus({ preventScroll: true });
      detailHeaderRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
      return;
    }
    const recordId = restoreEntryRef.current;
    if (recordId) {
      restoreEntryRef.current = null;
      const entry = Array.from(catalogRef.current?.querySelectorAll<HTMLElement>("[data-celestial-entry]") || [])
        .find(element => element.dataset.celestialEntry === recordId);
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

  function revealResults() {
    resultsTitleRef.current?.focus({ preventScroll: true });
    resultsTitleRef.current?.scrollIntoView?.({ block: "start", behavior: "instant" });
  }

  // 持久化当前 UI 状态
  const persistState = (curPage: number) => {
    if (onPersist) {
      onPersist("celestial", {
        dynasty,
        omen,
        q,
        page: curPage,
        history,
        source,
        yearFrom,
        yearTo,
        crosswalk,
        inChapter,
      });
    }
  };

  // 加载事件列表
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
      if (r.global_summary) {
        setSummary(r.global_summary);
      }
      setLoading(false);
    } catch (e: any) {
      if (seq !== loadSeqRef.current) return;
      setLoading(false);
      setErr(e?.message || String(e));
    }
    persistState(targetPage);
  };

  // 筛选器变化时调用
  const applyFilter = (patch: {
    dynasty?: string;
    omen?: string;
    history?: string;
    source?: string;
    yearFrom?: string;
    yearTo?: string;
    crosswalk?: string;
    inChapter?: string;
    q?: string;
  }) => {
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

  // 年份输入防抖，其他筛选立即查询；每次变化都使旧请求失效。
  useEffect(() => {
    const previous = previousYearsRef.current;
    const yearsChanged = previous[0] !== yearFrom || previous[1] !== yearTo;
    previousYearsRef.current = [yearFrom, yearTo];
    ++loadSeqRef.current;
    if (yearsChanged) {
      setLoading(true);
      const timer = setTimeout(() => loadList(page), 450);
      return () => { clearTimeout(timer); ++loadSeqRef.current; };
    }
    void loadList(page);
    return () => { ++loadSeqRef.current; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynasty, omen, history, source, crosswalk, inChapter, q, page, yearFrom, yearTo]);

  // 十年密度下钻: 取该年代逐年天象(微年表)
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
      const seen = new Set<string>();
      const evs = (r.events || []).filter((e: CelestialRecord) => {
        const k = `${e.original || e.interpretation || ""}|${
          e.modern_date_disp || e.date_phrase || ""
        }`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      setMicro(evs);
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
    fetchCelestialEvent(openCelestialEvent).then(result => {
      if (request !== detailSeqRef.current) return;
      const event = result?.event || result?.item || result;
      setSelected(event && (event.event_id || event.original || event.omen) ? event : null);
    }).catch(() => {
      if (request === detailSeqRef.current) setSelected(null);
    });
    return () => { detailSeqRef.current += 1; };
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

  function renderYears(s: CelestialSummary) {
    const decades = s.by_decade || [];
    if (decades.length === 0) return null;
    const max = s.max_decade_n || Math.max(1, ...decades.map(([, count]) => count));
    return (
      <Card as="section" className="xuanshi-cel-panel" aria-label="十年密度">
        <header className="xuanshi-cel-panel-head">
          <div>
            <h2 className="xuanshi-cel-heading">十年密度</h2>
            <p className="xuanshi-cel-note">选择十年期，打开逐年微年表。</p>
          </div>
          <NativeSelect aria-label="选择微年表十年期" value={microDecade ?? ""}
            onChange={event => void loadMicro(event.target.value === "" ? null : Number(event.target.value))}>
            <NativeSelectOption value="">选择十年期</NativeSelectOption>
            {decades.map(([year, count]) => (
              <NativeSelectOption key={year} value={year}>{gregYearShort(year)} 年代 · {formatCount(count)} 条</NativeSelectOption>
            ))}
          </NativeSelect>
        </header>
        <div ref={decadeRailRef} className="xuanshi-cel-decade-rail" role="region" aria-label="十年密度柱，可横向滚动" tabIndex={0}>
          {decades.map(([year, count], index) => {
            const label = `${gregYearShort(year)} 年代 · ${formatCount(count)} 条`;
            return (
              <Button key={year} type="button" variant="ghost" size="field" className="xuanshi-cel-decade"
                title={label} aria-label={label} aria-pressed={microDecade === year}
                style={{ "--xs-decade-height": `${count / max * 100}%` } as CSSProperties}
                onClick={() => void loadMicro(year)}>
                <span aria-hidden="true"><i /></span>
                <span aria-hidden="true">{index === 0 || year % 200 === 0 || microDecade === year ? gregYearShort(year) : ""}</span>
              </Button>
            );
          })}
        </div>
      </Card>
    );
  }

  function renderMicro() {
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
          <Button type="button" size="sm" variant="outline" onClick={() => void loadMicro(null)}>收起</Button>
        </header>
        {microLoading ? <ResultFeedback compact loading loadingText="载入微年表…" />
          : microError ? <ResultFeedback error="微年表载入失败" action={<Button type="button" variant="outline" size="sm"
              onClick={() => void loadMicro(microDecade, true)}>重试</Button>} />
          : !pageItems.length ? <ResultFeedback compact empty="该年代无带年天象" />
          : <>
            <ul className="xuanshi-cel-records is-micro">
              {pageItems.map(event => <CelestialEntry key={event.event_id} event={event} onOpen={showRecord} />)}
            </ul>
            <XuanShiPagination label="微年表分页" page={microPage} pages={totalPages} onPage={setMicroPage} />
          </>}
      </Card>
    );
  }

  function renderSources(s: CelestialSummary) {
    const groups = [
      { label: "原始条目", items: s.by_source, field: "source", current: source },
      { label: "史书", items: s.by_history, field: "history", current: history },
    ];
    if (groups.every(group => !group.items?.length)) return null;
    return (
      <div className="xuanshi-cel-source-grid">
        {groups.map(({ label, items, field, current }) => items?.length ? (
          <Card as="section" className="xuanshi-cel-panel" key={field}>
            <h2 className="xuanshi-cel-heading">{label}</h2>
            <ul className="xuanshi-cel-sources">
              {items.map(([name, count]) => (
                <li key={name}>
                  <Button type="button" variant="ghost" size="field" aria-pressed={current === name}
                    onClick={() => filterFromChart({ [field]: current === name ? "" : name })}>
                    <span>{field === "history" ? `《${name}》` : name}</span><strong>{formatCount(count)}</strong>
                  </Button>
                </li>
              ))}
            </ul>
          </Card>
        ) : null)}
      </div>
    );
  }

  function renderDetail(event: CelestialRecord) {
    const date = resolveChartDate(event);
    const calendarDate = celestialDateWithCalendar(event);
    const archive = [
      { label: "出处", value: event.citation },
      { label: "原历日", value: event.date_phrase },
      { label: "纪年", value: event.era },
      { label: "主体", value: event.subject },
      { label: "动作", value: event.action },
      { label: "对象", value: event.target },
      { label: celestialCalendarLabel(event) || "公历", value: event.modern_date_disp || event.modern_date },
      { label: "主题", value: event.routing_theme },
    ].filter(field => field.value);
    const readings = [
      { label: "原文", text: event.original, classic: true },
      { label: "白话", text: nearSame(event.modern, event.original) ? undefined : event.modern },
      { label: "解读", text: event.interpretation },
    ].filter(reading => reading.text);

    const openChart = (target: "astrochart" | "guolao" | "planetarium") => {
      if (onChartLink) {
        onChartLink(event, target);
      } else if (onImportProfile) {
        const profile = convertCelestialToProfile(event);
        if (profile) onImportProfile(profile, `天象·${event.date_phrase || event.omen || ""}`);
      }
    };
    return (
      <div className="xuanshi-celestial">
        <header ref={detailHeaderRef} className="xuanshi-cel-detail-heading">
          <Button type="button" size="sm" variant="ghost" className="justify-self-start" onClick={closeRecord}>
            <ArrowLeft aria-hidden="true" /> 返回列表
          </Button>
          <div className="xuanshi-cel-panel-head">
            <div className="min-w-0">
              <h1 className="xuanshi-display is-hero" ref={detailTitleRef} tabIndex={-1}>{[event.omen || "天象", event.dynasty].filter(Boolean).join(" · ")}</h1>
              {(calendarDate || event.date_phrase) && <p className="xuanshi-cel-detail-date">{calendarDate || event.date_phrase}</p>}
            </div>
            <XuanShiStar item={celBookmarkItem(event)} />
          </div>
          <div className="xuanshi-cel-meta">
            {event.history && <span className="xuanshi-chip is-gold">《{event.history}》{event.volume_no && (String(event.volume_no).startsWith("卷") ? event.volume_no : `卷${event.volume_no}`)}</span>}
            {event.has_crosswalk && <span className="xuanshi-chip is-jade">有交叉</span>}
          </div>
        </header>
        <div className="xuanshi-cel-detail-layout">
          <Card as="article" className="xuanshi-cel-panel xuanshi-cel-reading">
            {readings.map(reading => (
              <section key={reading.label}>
                <h2 className="xuanshi-cel-heading">{reading.label}</h2>
                <div className={`xuanshi-prose${reading.classic ? " horosa-script-classic" : ""}`}
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(collapseSoftBreaks(String(reading.text))) }} />
              </section>
            ))}
            {!readings.length && <ResultFeedback compact empty="该条天象暂无正文。" />}
          </Card>
          <div className="xuanshi-cel-detail-rail">
            {archive.length > 0 && (
              <Card as="section" className="xuanshi-cel-panel">
                <h2 className="xuanshi-cel-heading">天象档案</h2>
                <dl className="xuanshi-cel-archive">
                  {archive.map(field => <KeyValueRow as="div" key={field.label} label={field.label} value={field.value} />)}
                </dl>
              </Card>
            )}
            {date && (
              <Card as="section" className="xuanshi-cel-panel">
                <h2 className="xuanshi-cel-heading">排盘与观测</h2>
                <p className="xuanshi-cel-note">
                  {date.exact ? chartDateExactLabel(date) : `${date.disp}（${date.note || "按年份最早"}${date.calendar === "julian" ? "·儒略历" : ""}）`}
                  <br />采用朝代都城的近似经纬与地方平时。
                </p>
                <div className="xuanshi-cel-chart-actions">
                  <Button type="button" size="field" onClick={() => openChart("astrochart")}>排此日 · 占星盘</Button>
                  <Button type="button" variant="outline" size="field" onClick={() => openChart("guolao")}>排此日 · 七政四余</Button>
                  <Button type="button" variant="outline" size="field" onClick={() => openChart("planetarium")}>此时此地 · 天文馆</Button>
                </div>
              </Card>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (selected) {
    if ("_loading" in selected) {
      return (
        <div className="xuanshi-celestial">
          <header ref={detailHeaderRef} className="xuanshi-cel-detail-heading">
            <Button type="button" variant="ghost" size="sm" onClick={closeRecord}>
              <ArrowLeft aria-hidden="true" /> 返回列表
            </Button>
            <h1 ref={detailTitleRef} tabIndex={-1} className="xuanshi-display is-hero">天象详情</h1>
          </header>
          <ResultFeedback loading loadingText="载入天象…" />
        </div>
      );
    }
    return renderDetail(selected);
  }

  const sm = summary || {};
  const metrics = [
    { label: "可推公历年", number: sm.with_year },
    { label: "已交叉社会事件", number: sm.has_crosswalk },
    { label: "精选章稿样本", number: sm.in_chapter },
  ];
  const isFiltered = [q, qInput, dynasty, omen, history, source, yearFrom, yearTo, crosswalk, inChapter].some(Boolean);

  return (
    <div className="xuanshi-celestial" ref={catalogRef}>
      <XuanShiPageHeader title="星象大典" group="天象" onHome={onHome}>
        收录历代正史天文志 {formatCount(sm.total)} 条天象实录
      </XuanShiPageHeader>
      <dl className="xuanshi-cel-metrics">
        {metrics.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{formatCount(item.number)}</dd></div>)}
      </dl>

      <Tabs value={view} onValueChange={next => changeView(next as CelestialView)} className="xuanshi-cel-tabs">
        <TabsList aria-label="星象大典视图">
          <TabsTrigger value="events"><List aria-hidden="true" /> 天象记录</TabsTrigger>
          <TabsTrigger value="charts"><ChartNoAxesCombined aria-hidden="true" /> 分布图表</TabsTrigger>
        </TabsList>

        <TabsContent value="events" className="xuanshi-cel-pane">
          <Card as="section" aria-label="筛选天象" className="xuanshi-cel-panel xuanshi-cel-filter">
            <div className="xuanshi-cel-primary-filters">
              <form className="xuanshi-cel-search" role="search" aria-label="按关键词检索天象"
                onSubmit={event => { event.preventDefault(); applyFilter({ q: qInput }); }}>
                <div className="relative min-w-0">
                  <Search aria-hidden="true" className="xuanshi-cel-search-icon" />
                  <Input type="text" className="ps-9" value={qInput}
                    placeholder="搜索原文、解读或干支" aria-label="星象关键词"
                    onChange={event => setQInput(event.target.value)}
                    onBlur={() => { if (qInput !== q) applyFilter({ q: qInput }); }} />
                </div>
                <Button type="submit" size="sm">检索</Button>
              </form>
              <XQSelect ariaLabel="星象朝代" value={dynasty} onChange={value => applyFilter({ dynasty: value })}
                options={countedOptions(sm.by_dynasty, "全部朝代")} />
              <XQSelect ariaLabel="星象天象类" value={omen} onChange={value => applyFilter({ omen: value })}
                options={countedOptions(sm.by_omen, "全部天象")} />
            </div>

            <Collapsible open={advancedOpen} onOpenChange={setAdvancedOpen}>
              <div className="xuanshi-cel-filter-actions">
                <CollapsibleTrigger render={<Button type="button" variant="ghost" size="sm" className="xuanshi-cel-filter-toggle" />}>
                  <SlidersHorizontal aria-hidden="true" /> 更多筛选
                  {advancedCount > 0 && <span className="xuanshi-cel-filter-count">{advancedCount}</span>}
                  <ChevronDown aria-hidden="true" />
                </CollapsibleTrigger>
                {isFiltered && (
                  <Button type="button" size="sm" variant="ghost"
                    onClick={() => applyFilter({ dynasty: "", omen: "", history: "", source: "", yearFrom: "", yearTo: "", crosswalk: "", inChapter: "", q: "" })}>
                    清空筛选
                  </Button>
                )}
              </div>
              <CollapsibleContent>
                <div className="xuanshi-cel-advanced-filters">
                  <XQSelect ariaLabel="星象史书" label="史书" value={history} onChange={value => applyFilter({ history: value })}
                    options={countedOptions(sm.by_history, "史书: 全部", true)} />
                  <XQSelect ariaLabel="星象原始条目" label="原始条目" value={source} onChange={value => applyFilter({ source: value })}
                    options={countedOptions(sm.by_source, "原始条目: 全部")} />
                  <FieldRow label="公历起年" htmlFor={yearId + "-from"}>
                    <Input id={yearId + "-from"} type="number" placeholder="起年" aria-label="星象起年"
                      value={yearFrom} onChange={event => applyFilter({ yearFrom: event.target.value })} />
                  </FieldRow>
                  <FieldRow label="公历终年" htmlFor={yearId + "-to"}>
                    <Input id={yearId + "-to"} type="number" placeholder="终年" aria-label="星象终年"
                      value={yearTo} onChange={event => applyFilter({ yearTo: event.target.value })} />
                  </FieldRow>
                  <XQSelect ariaLabel="星象同日近日" label="同日近日" value={crosswalk} onChange={value => applyFilter({ crosswalk: value })}
                    options={[{ value: "", label: "同日近日: 不限" }, { value: "1", label: "仅 ✓ 有交叉" }, { value: "0", label: "仅 ✗ 无交叉" }]} />
                  <XQSelect ariaLabel="星象章稿" label="章稿" value={inChapter} onChange={value => applyFilter({ inChapter: value })}
                    options={[{ value: "", label: "章稿: 不限" }, { value: "1", label: "仅 ✓ 已收" }, { value: "0", label: "仅 ✗ 未收" }]} />
                </div>
              </CollapsibleContent>
            </Collapsible>
          </Card>

          <section aria-label="天象检索结果" aria-busy={loading} className="xuanshi-cel-results">
            <header className="xuanshi-cel-panel-head xuanshi-cel-results-head">
              <h2 className="xuanshi-cel-heading" tabIndex={-1} ref={resultsTitleRef}>检索结果</h2>
              {!loading && !err && <span role="status" className="xuanshi-cel-result-count">{formatCount(total)} 条天象</span>}
            </header>
            {loading ? <ResultFeedback compact className="xuanshi-cel-feedback" loading loadingText="检索天象…" />
              : err ? <ResultFeedback error={`载入失败：${err}`} action={<Button type="button" size="sm" variant="outline"
                onClick={() => void loadList(page)}>重试</Button>} />
              : !events.length ? <ResultFeedback empty="无匹配天象，可尝试调整筛选条件。" />
              : <ul className="xuanshi-cel-records">
                {events.map(event => (
                  <CelestialEntry key={event.event_id} event={event} onOpen={showRecord} bookmark
                    onPreview={showHover} onPreviewEnd={hideHover} />
                ))}
              </ul>}
            <XuanShiPagination label="天象记录分页" page={page} pages={pages} edges onPage={next => {
              hideHover();
              setPage(next);
              revealResults();
            }} />
          </section>
        </TabsContent>

        <TabsContent value="charts" className="xuanshi-cel-pane">
          {summary ? <>
            {isFiltered && <p className="xuanshi-cel-note">图表按全库统计，点选图表时会保留其余检索条件。</p>}
            <CelestialHeatmap summary={summary} dynasty={dynasty} omen={omen} onFilter={filterFromChart} />
            {renderYears(summary)}
            {renderMicro()}
            <CelestialDecadeChart />
            {renderSources(summary)}
          </> : <ResultFeedback compact loading={loading} loadingText="载入天象分布…"
            error={err || undefined} empty={!loading && !err ? "暂无天象分布数据。" : undefined}
            action={err ? <Button type="button" size="sm" variant="outline" onClick={() => void loadList(page)}>重试</Button> : undefined} />}
        </TabsContent>
      </Tabs>

      {hover && !phone && (
        <div ref={hoverRef} role="tooltip" className="xuanshi-micro-hover" style={hoverPos}>
          {hover.omen && <span className="xuanshi-chip is-jade">{hover.omen}</span>}
          <div className="xuanshi-mh-field">
            <div className="k">日期</div>
            <div className="v">{hover.date_phrase || "—"}
              {celestialDateWithCalendar(hover) && ` · ${celestialDateWithCalendar(hover, { prefix: true })}`}
            </div>
          </div>
          {hover.original && <div className="xuanshi-mh-field"><div className="k">原文</div>
            <div className="v horosa-script-classic">{collapseSoftBreaks(hover.original)}</div>
          </div>}
          {hover.modern && !nearSame(hover.modern, hover.original) &&
            <div className="xuanshi-mh-field"><div className="k">白话译文</div><div className="v">{collapseSoftBreaks(hover.modern)}</div></div>}
          {hover.interpretation &&
            <div className="xuanshi-mh-field"><div className="k">解读</div><div className="v">{collapseSoftBreaks(hover.interpretation)}</div></div>}
          <div className="xuanshi-mh-meta">
            {[hover.source_label || (hover.history ? `《${hover.history}》` : ""), hover.event_id].filter(Boolean).join(" · ")}
          </div>
        </div>
      )}
    </div>
  );
};

function countedOptions(items: ([string, number] | string)[] | undefined, placeholder: string, book = false) {
  return [{ value: "", label: placeholder }, ...(items || []).map(entry => {
    const [name, count] = Array.isArray(entry) ? entry : [entry, 0];
    const shortLabel = book ? `《${name}》` : name;
    return { value: name, shortLabel, label: `${shortLabel} (${formatCount(count)})` };
  })];
}

function CelestialEntry({ event, onOpen, bookmark, onPreview, onPreviewEnd }: {
  event: CelestialRecord;
  onOpen: (event: CelestialRecord) => void;
  bookmark?: boolean;
  onPreview?: (anchor: Element, event: CelestialRecord) => void;
  onPreviewEnd?: () => void;
}) {
  const date = celestialDateWithCalendar(event)
    || (event.year != null ? gregYearShort(event.year) + " 年" : event.date_phrase || "日期未详");
  return (
    <li>
      <Card as="article" className="xuanshi-cel-entry" variant="default">
        <Button type="button" size="field" variant="ghost" className="xuanshi-cel-entry-open"
          data-celestial-entry={event.event_id}
          onPointerEnter={pointer => { if (pointer.pointerType === "mouse") onPreview?.(pointer.currentTarget, event); }}
          onPointerLeave={onPreviewEnd}
          onFocus={focus => { if (focus.currentTarget.matches(":focus-visible")) onPreview?.(focus.currentTarget, event); }}
          onBlur={onPreviewEnd}
          onKeyDown={key => { if (key.key === "Escape") onPreviewEnd?.(); }}
          onClick={() => onOpen(event)}>
          <span className="xuanshi-cel-entry-date">
            {date} <ChevronRight aria-hidden="true" />
          </span>
          <span className="xuanshi-cel-meta">
            {event.omen && <span className="xuanshi-chip is-vermilion">{event.omen}</span>}
            {event.dynasty && <span>{event.dynasty}</span>}
            {event.history && <span>《{event.history}》</span>}
          </span>
          <span className={`xuanshi-cel-entry-excerpt${event.original ? " horosa-script-classic" : ""}`}>
            {collapseSoftBreaks(event.original || event.interpretation || event.date_phrase || event.event_id)}
          </span>
        </Button>
        {bookmark && <XuanShiStar item={celBookmarkItem(event)} />}
      </Card>
    </li>
  );
}

export default XuanShiCelestial;
