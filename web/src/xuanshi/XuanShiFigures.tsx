import { navigateAppPath } from "../routes/router";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ChevronRight, List, Sparkles } from "lucide-react";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { findBooksForFigure } from "../dianshi/data/dianshiBridge";
import { requestOpenDianjiAt } from "../verify/verifyNav";
import type { UserProfile } from "../profile/profileManager";
import {
  convertEventToProfile, fetchFigure, fetchFigures,
  formatCount, type FigureItem, type XuanxueEventItem,
} from "./dataService";
import {
  focusArchiveTarget, useXuanShiArchiveDetail, XuanShiArchiveDynasty, XuanShiArchiveEntry, XuanShiArchiveFilter,
  XuanShiArchiveHeader, XuanShiArchiveSection,
} from "./XuanShiArchive";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import { XuanShiPagination } from "./XuanShiPagination";
import { XuanShiMasterDetailSplit } from "./XuanShiMasterDetailSplit";
import { useXuanShiMobile, XuanShiMobileActionDock } from "./XuanShiMobileShell";
import XuanShiStar from "./XuanShiStar";
import { gregYearShort, gregYearLabel, resolveChartDate } from "./xuanshiDate";
import { renderMarkdown } from "./xuanshiMarkdown";

const PAGE_SIZE = 60;
const EVENT_PREVIEW = 5;

// 与名录之外的分馆入口保持联动。
const QUICKLINKS = [
  { label: "今日观象", key: "overview" },
  { label: "术数百科", key: "encyclopedia" },
  { label: "星象大典", key: "celestial" },
  { label: "故事专题", key: "stories" },
  { label: "玄学万象", key: "events" },
];

type DynastyFacet = [string, number] | Array<string | number> | { name: string; count: number } | string;

function lifeSpan(b?: number | null, d?: number | null): string {
  const a = gregYearShort(b), z = gregYearShort(d);
  return a || z ? `${a || "?"}—${z || "?"}` : "";
}

function splitList(s?: string | null): string[] {
  return (s || "").split(/[;,、，]\s*/).map(word => word.trim()).filter(Boolean);
}

// 同案人物与术数来自当前列传的已关联事件。
function tallyFrom(events: XuanxueEventItem[], fields: (keyof XuanxueEventItem)[], exclude?: string): [string, number][] {
  const counts = new Map<string, number>();
  for (const event of events) {
    for (const field of fields) {
      const value = event[field];
      if (typeof value !== "string") continue;
      for (const word of splitList(value)) {
        if (word !== exclude) counts.set(word, (counts.get(word) ?? 0) + 1);
      }
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]);
}

function figureAlias(figure: FigureItem) {
  return figure.alt_names && figure.alt_names !== "None" ? figure.alt_names : figure.pinyin;
}

function dynastyOption(facet: DynastyFacet) {
  let name: string;
  let count: number | undefined;
  if (typeof facet === "string") {
    name = facet;
  } else if (Array.isArray(facet)) {
    name = String(facet[0] ?? "");
    count = typeof facet[1] === "number" ? facet[1] : undefined;
  } else {
    name = facet.name;
    count = facet.count;
  }
  return { value: name, shortLabel: name, label: count == null ? name : `${name} (${formatCount(count)})` };
}

async function loadFigure(slug: string): Promise<FigureItem> {
  const result = await fetchFigure(slug);
  const figure = result?.figure ?? result;
  if (figure?._err || !figure?.name) throw new Error(figure?._err || "人物不存在");
  return {
    ...figure,
    links: result.links ?? figure.links,
    related_events: result.related_events ?? figure.related_events,
    stories: result.stories ?? figure.stories,
  };
}

export interface XuanShiFiguresProps {
  openFigureSlug?: string;
  onNav?: (key: string) => void;
  onHome?: () => void;
  onOpenEvent?: (eventId: string) => void;
  onOpenBook?: (bookId: string) => void;
  onAskAi?: (label: string, prompt: string) => void;
  onImportProfile?: (profile: UserProfile, title?: string) => void;
  ui?: { figures?: { dynasty?: string; q?: string; page?: number } };
  onPersist?: (channel: string, state: { dynasty: string; q: string; page: number }) => void;
}

function XuanShiFigures({ openFigureSlug, onNav, onHome, onOpenEvent, onOpenBook, onAskAi, onImportProfile, ui, onPersist }: XuanShiFiguresProps) {
  const { compactHeader } = useXuanShiMobile();
  const [dynasty, setDynasty] = useState(ui?.figures?.dynasty ?? "");
  const [q, setQ] = useState(ui?.figures?.q ?? "");
  const [query, setQuery] = useState(ui?.figures?.q ?? "");
  const [page, setPage] = useState(ui?.figures?.page || 1);
  const [items, setItems] = useState<FigureItem[]>([]);
  const [total, setTotal] = useState(0);
  const [dynasties, setDynasties] = useState<DynastyFacet[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const detail = useXuanShiArchiveDetail(loadFigure, openFigureSlug);
  const loadSequence = useRef(0);
  async function load() {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const result = await fetchFigures({
        status: "all", dynasty: dynasty || undefined, q: q || undefined, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE,
      });
      if (sequence !== loadSequence.current) return;
      setItems(result.items ?? result.figures ?? []);
      setTotal(result.total ?? 0);
      if (result.dynasties) setDynasties(result.dynasties);
    } catch (failure) {
      if (sequence !== loadSequence.current) return;
      setError(failure instanceof Error ? failure.message : String(failure));
    }
    setLoading(false);
    onPersist?.("figures", { dynasty, q, page });
  }

  useEffect(() => {
    void load();
    return () => { loadSequence.current += 1; };
    // 仅查询参数变化时重新加载列表。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dynasty, q, page]);

  const figure = detail.isOpen ? detail.response?.data : undefined;
  const detailView = detail.isOpen ? (
    <MotionContentSwap contentKey={detail.activeSlug ?? "figure"} offsetY={5} className="xuanshi-archive xuanshi-archive--figures">
      <XuanShiArchiveHeader title={figure?.name ?? "列传详情"} titleRef={detail.titleRef} backLabel="返回列传"
        onBack={detail.close} seal={figure && Array.from(figure.name)[0]} subtitle={figure && figureAlias(figure)}
        summary={figure?.one_liner} meta={figure && <FigureMetadata figure={figure} showPublished={false} />}
        action={figure && <XuanShiStar item={{ kind: "figure", ref: figure.slug || figure.id, title: figure.name, subtitle: figure.dynasty }} />} />
      {figure ? <FigureReading key={figure.slug || figure.id} figure={figure} onOpenPerson={detail.open} onOpenEvent={onOpenEvent}
        onOpenBook={onOpenBook} onAskAi={onAskAi} onImportProfile={onImportProfile} />
        : detail.response?.error ? <ResultFeedback error="列传详情载入失败，请稍后重试。" action={
            <Button type="button" size="field" variant="outline" onClick={detail.retry}>重试</Button>
          } />
        : <ResultFeedback loading loadingText="载入列传…" />}
    </MotionContentSwap>
  ) : null;

  const masterView = (
    <div className="xuanshi-archive xuanshi-archive--figures">
      <XuanShiPageHeader title="玄学名家" group="史料" onHome={onHome} />
      <XuanShiArchiveFilter query={query} searchLabel="搜索人物" placeholder="姓名、别名或拼音"
        dynasty={dynasty} dynastyLabel="人物朝代" dynastyOptions={dynasties.map(dynastyOption)}
        onQuery={setQuery} onSearch={() => { setQ(query); setPage(1); }}
        onDynasty={value => { setDynasty(value); setPage(1); }}
        onClear={query || q ? () => { setQuery(""); setQ(""); setPage(1); } : undefined} />

      <section aria-label="人物名录" aria-busy={loading} className="xuanshi-archive-results">
        <header className="xuanshi-archive-results-head">
          <h2 className="xuanshi-archive-section-title" tabIndex={-1} ref={detail.listRef}>人物名录</h2>
          {!loading && !error && <span className="xuanshi-archive-count" role="status">{formatCount(total || items.length)} 位人物</span>}
        </header>
        {loading ? <ResultFeedback loading loadingText="载入名家列传…" />
          : error ? <ResultFeedback error="人物名录载入失败，请稍后重试。" action={
              <Button type="button" size="field" variant="outline" onClick={() => void load()}>重试</Button>
            } />
          : !items.length ? <ResultFeedback empty="没有符合条件的人物" />
          : <ul className="xuanshi-archive-entries">
              {items.map(figure => (
                <XuanShiArchiveEntry key={figure.slug || figure.id} slug={figure.slug} title={figure.name || "姓名未详"}
                  selected={detail.activeSlug === figure.slug}
                  seal={Array.from(figure.name || "·")[0]} meta={<FigureMetadata figure={figure} />}
                  alias={figureAlias(figure)} summary={figure.one_liner} onOpen={() => detail.open(figure.slug, true)} />
              ))}
            </ul>}
        <XuanShiPagination label="人物名录分页" page={page} pages={Math.ceil(total / PAGE_SIZE)} edges onPage={next => {
          setPage(next);
          focusArchiveTarget(detail.listRef.current);
        }} />
      </section>

      {onNav && !compactHeader && <nav className="xuanshi-archive-links" aria-label="其他分馆">
        {QUICKLINKS.map(link => <Button key={link.key} variant="ghost" type="button" size="field"
          onClick={() => onNav(link.key)}>{link.label}</Button>)}
      </nav>}
    </div>
  );

  return (
    <XuanShiMasterDetailSplit
      hasDetail={detail.isOpen}
      master={masterView}
      detail={detailView}
      detailLabel="人物列传详情"
      detailKey={detail.activeSlug ?? null}
      onCloseDetail={detail.close}
    />
  );
}

function FigureMetadata({ figure, showPublished = true }: { figure: FigureItem; showPublished?: boolean }) {
  const span = lifeSpan(figure.birth_year, figure.death_year);
  return <>
    <XuanShiArchiveDynasty dynasty={figure.dynasty} />
    {span && <span className="xuanshi-archive-years">{span}</span>}
    {showPublished && figure.status === "published" && <span className="xuanshi-archive-category">精撰</span>}
  </>;
}

function FigureReading({ figure, onOpenPerson, onOpenEvent, onOpenBook, onAskAi, onImportProfile }: {
  figure: FigureItem;
  onOpenPerson: (name: string) => void;
  onOpenEvent?: XuanShiFiguresProps["onOpenEvent"];
  onOpenBook?: (bookId: string) => void;
  onAskAi?: (label: string, prompt: string) => void;
  onImportProfile?: XuanShiFiguresProps["onImportProfile"];
}) {
  const { phone } = useXuanShiMobile();
  const events = figure.related_events ?? [];
  const linkStories = figure.links as { stories?: { slug?: string; title?: string; name?: string }[] } | undefined;
  const stories = figure.stories ?? linkStories?.stories ?? [];
  const people = tallyFrom(events, ["operators", "consultants", "targets"], figure.name).slice(0, 12);
  const techniques = tallyFrom(events, ["techniques"]).slice(0, 10);
  const linkedBooks = findBooksForFigure(figure.slug, figure.name);
  const openLinkedBook = (bookId: string) => {
    if (onOpenBook) {
      onOpenBook(bookId);
      return;
    }
    requestOpenDianjiAt({ bookId, chapter: 0 });
    navigateAppPath("/dianji");
  };
  const html = figure.biography_html || (figure.biography_md ? renderMarkdown(figure.biography_md) : "");
  const years = lifeSpan(figure.birth_year, figure.death_year);
  const birth = Number(figure.birth_year);
  const factsTitle = useRef<HTMLHeadingElement>(null);
  const eventIndexTitle = useRef<HTMLHeadingElement>(null);

  return (
    <>
      <nav className="xuanshi-archive-reader-links" aria-label="列传导航">
        <Button type="button" size="field" variant="outline" onClick={() => focusArchiveTarget(factsTitle.current)}>
          <CalendarDays aria-hidden="true" /> 纪年资料
        </Button>
        {events.length > 0 && <Button type="button" size="field" variant="outline" onClick={() => focusArchiveTarget(eventIndexTitle.current)}>
          <List aria-hidden="true" /> 事件目录 · {formatCount(events.length)}
        </Button>}
        {onAskAi && <Button type="button" size="field" variant="outline" onClick={() => onAskAi(
          `先贤考据 · ${figure.name}`,
          `请用通俗易懂的白话为我介绍「${figure.name}」（${figure.dynasty || "历代"}）的生平事迹、术数传承与代表典籍，并说明其学说对今天实务排盘有何启示。`,
        )}>
          <Sparkles aria-hidden="true" /> 问灵枢深读
        </Button>}
      </nav>
      <div className="xuanshi-archive-reading">
        <Card as="article" aria-label="列传正文" className="xuanshi-archive-panel xuanshi-archive-body">
          {html ? <SafeHtml className="xuanshi-prose xuanshi-archive-prose" html={html} />
            : <ResultFeedback compact empty="暂无列传正文" />}
        </Card>

        <aside className="xuanshi-archive-rail" aria-label="人物资料">
          <XuanShiArchiveSection title="生平纪年" titleRef={factsTitle}>
            <dl className="xuanshi-archive-facts">
              <KeyValueRow as="div" label="朝代" value={figure.dynasty || "未知"} />
              <KeyValueRow as="div" label="纪年" value={years || "生卒待考"} />
              {Number.isFinite(birth) && birth !== 0 && <KeyValueRow as="div" label="生年" value={gregYearLabel(birth)} />}
            </dl>
          </XuanShiArchiveSection>

          {linkedBooks.length > 0 && <XuanShiArchiveSection title={`传世典籍直达 (${linkedBooks.length})`}>
            <div className="xuanshi-archive-pills">
              {linkedBooks.map((book) => (
                <Button key={book.bookId} type="button" size="sm" variant="outline" onClick={() => openLinkedBook(book.bookId)}>
                  <BookOpen className="size-3.5" aria-hidden="true" />
                  <span>翻阅《{book.title}》</span>
                </Button>
              ))}
            </div>
          </XuanShiArchiveSection>}

          {events.length > 0 && <XuanShiArchiveSection title={`相关事件目录 (${formatCount(events.length)})`} titleRef={eventIndexTitle}>
            <div className="xuanshi-archive-directory">
              <FigureEventLinks events={events.slice(0, EVENT_PREVIEW)} />
              {events.length > EVENT_PREVIEW && <Collapsible>
                <CollapsibleTrigger render={<Button type="button" size="field" variant="ghost" className="xuanshi-archive-more" />}>
                  其余 {formatCount(events.length - EVENT_PREVIEW)} 起 <ChevronDown aria-hidden="true" />
                </CollapsibleTrigger>
                <CollapsibleContent><FigureEventLinks events={events.slice(EVENT_PREVIEW)} /></CollapsibleContent>
              </Collapsible>}
            </div>
          </XuanShiArchiveSection>}

          {stories.length > 0 && <XuanShiArchiveSection title={`相关故事 (${formatCount(stories.length)})`}>
            <ul className="xuanshi-archive-plain-list">
              {stories.map((story, index) => <li key={story.slug || index}>{story.title || story.name}</li>)}
            </ul>
          </XuanShiArchiveSection>}

          {people.length > 0 && <XuanShiArchiveSection title="同案合作人物">
            <div className="xuanshi-archive-pills">
              {people.map(([name, count]) => <Button key={name} type="button" size="sm" variant="outline"
                onClick={() => onOpenPerson(name)}>{name} · {count}</Button>)}
            </div>
          </XuanShiArchiveSection>}

          {techniques.length > 0 && <XuanShiArchiveSection title="主要术数">
            <div className="xuanshi-archive-pills">
              {techniques.map(([name, count]) => <span className="xuanshi-chip is-jade" key={name}>{name} · {count}</span>)}
            </div>
          </XuanShiArchiveSection>}
        </aside>

        {events.length > 0 && <section className="xuanshi-archive-events" aria-label="相关玄学事件">
          <header className="xuanshi-archive-results-head">
            <h2 className="xuanshi-archive-section-title">相关玄学事件</h2>
            <span className="xuanshi-archive-count">共 {formatCount(events.length)} 起</span>
          </header>
          {events.map(event => <FigureEvent key={event.event_id} event={event} onOpenEvent={onOpenEvent} onImportProfile={onImportProfile} />)}
        </section>}
      </div>
      {phone && (linkedBooks.length > 0 || onAskAi) && (
        <XuanShiMobileActionDock ariaLabel="列传快捷操作">
          {linkedBooks[0] && (
            <Button type="button" size="sm" variant="outline" onClick={() => openLinkedBook(linkedBooks[0].bookId)}>
              <BookOpen className="size-3.5" aria-hidden="true" />
              <span>翻阅《{linkedBooks[0].title}》</span>
            </Button>
          )}
          {onAskAi && (
            <Button type="button" size="sm" onClick={() => onAskAi(
              `先贤考据 · ${figure.name}`,
              `请用通俗易懂的白话为我介绍「${figure.name}」（${figure.dynasty || "历代"}）的生平事迹、术数传承与代表典籍，并说明其学说对今天实务排盘有何启示。`,
            )}>
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>问灵枢深读</span>
            </Button>
          )}
        </XuanShiMobileActionDock>
      )}
    </>
  );
}

function FigureEventLinks({ events }: { events: XuanxueEventItem[] }) {
  return (
    <ul className="xuanshi-archive-event-links">
      {events.map(event => <li key={event.event_id}>
        <Button type="button" size="field" variant="ghost" onClick={() => focusArchiveTarget(document.getElementById(`xsf-ev-${event.event_id}`))}>
          <span>{event.title || event.event_id}</span><ChevronRight aria-hidden="true" />
        </Button>
      </li>)}
    </ul>
  );
}

function FigureEvent({ event, onOpenEvent, onImportProfile }: {
  event: XuanxueEventItem;
  onOpenEvent?: XuanShiFiguresProps["onOpenEvent"];
  onImportProfile?: XuanShiFiguresProps["onImportProfile"];
}) {
  const volume = event.volume_no || event.volume;
  const facts = [
    { label: "参与", value: event.operators && [event.operators, event.consultants].filter(Boolean).join(" → ") },
    { label: "触发", value: event.trigger },
    { label: "过程", value: event.procedure },
    { label: "结果", value: event.outcome },
  ].filter(item => item.value);
  const chart = onImportProfile && resolveChartDate(event);

  return (
    <Card as="article" variant="default" className="xuanshi-archive-panel">
      <header className="xuanshi-archive-event-head">
        <h3 className="xuanshi-archive-section-title" id={`xsf-ev-${event.event_id}`} tabIndex={-1}>{event.title || event.event_id}</h3>
        <div className="xuanshi-archive-meta">
          {event.period && <span>{event.period}</span>}
          {event.history && <span>《{event.history}》{volume && (String(volume).startsWith("卷") ? volume : `卷${volume}`)}</span>}
          {event.evidence && <span className="xuanshi-archive-category">证据 · {event.evidence}</span>}
          {splitList(event.techniques).slice(0, 2).map(technique => <span key={technique}>{technique}</span>)}
        </div>
      </header>

      {facts.length > 0 && <dl className="xuanshi-archive-facts">
        {facts.map(fact => <KeyValueRow as="div" key={fact.label} label={fact.label} value={fact.value} />)}
      </dl>}

      {(event.original_text || event.modern_text) && <div className="xuanshi-ev-cols xuanshi-archive-translation">
        <section className="xuanshi-ev-col is-original">
          <h4 className="xuanshi-ev-col-label">史书原文</h4>
          <p className="xuanshi-ev-col-body xuanyu-script-classic">{event.original_text || "原文待整理"}</p>
        </section>
        <section className="xuanshi-ev-col is-modern">
          <h4 className="xuanshi-ev-col-label">白话译文</h4>
          <p className="xuanshi-ev-col-body">{event.modern_text || "译文待补"}</p>
        </section>
      </div>}

      {event.citation && <p className="xuanshi-archive-event-citation">出处：{event.citation}</p>}

      {(onOpenEvent || chart) && <div className="xuanshi-archive-pills">
        {onOpenEvent && <Button type="button" size="field" variant="outline" onClick={() => onOpenEvent(event.event_id)}>
          查看事件详情 <ArrowRight aria-hidden="true" />
        </Button>}
        {chart && <Button type="button" size="field" onClick={() => {
          const profile = convertEventToProfile(event);
          if (profile) onImportProfile(profile, `事件·${event.title}`);
        }}>以此事件排盘</Button>}
      </div>}
    </Card>
  );
}

export default XuanShiFigures;
