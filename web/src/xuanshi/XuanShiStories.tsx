import { useEffect, useEffectEvent, useRef, useState } from "react";
import { BookOpenText, Clock3 } from "lucide-react";
import { KeyValueRow } from "@/components/shared/KeyValueRow";
import { ResultFeedback } from "@/components/ui/feedback";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { MotionContentSwap } from "@/components/motion/MotionPrimitives";
import { fetchStories, fetchStory, formatCount, type StoryItem } from "./dataService";
import {
  focusArchiveTarget, XuanShiArchiveDynasty, XuanShiArchiveEntry, XuanShiArchiveFilter,
  XuanShiArchiveHeader, XuanShiArchiveSection, useXuanShiArchiveDetail,
} from "./XuanShiArchive";
import { XuanShiMasterDetailSplit } from "./XuanShiMasterDetailSplit";
import { XuanShiPageHeader } from "./XuanShiPageHeader";
import XuanShiStar from "./XuanShiStar";
import { renderMarkdown } from "./xuanshiMarkdown";

const LIMIT = 200;

type StorySource = {
  label?: string;
  citation?: string;
  title?: string;
  ref?: string;
  source?: string;
  citation_label?: string;
  quote_excerpt?: string;
  source_ref?: string;
};

type StoryRecord = StoryItem & {
  body_html?: string;
  channel_name?: string;
  difficulty?: string;
  sources?: StorySource[];
  tags?: { name?: string; label?: string; slug?: string }[];
};

export interface XuanShiStoriesProps {
  ui?: { stories?: { dynasty?: string; q?: string; page?: number } };
  openStorySlug?: string | null;
  onHome?: () => void;
  onPersist?: (subpageKey: string, patch: { dynasty: string; q: string; page: number }) => void;
}

function storyItems(result: StoryRecord[] | { items?: StoryRecord[]; stories?: StoryRecord[] } | null | undefined) {
  return Array.isArray(result) ? result : result?.items ?? result?.stories ?? [];
}

function formatStorySummary(raw?: string | null): string | undefined {
  const text = (raw || "").trim();
  if (!text) return undefined;
  const cleaned = text.replace(/\s*[;；]\s*/g, " · ");
  const commaIdx = cleaned.indexOf(",");
  if (commaIdx > 0 && commaIdx < 24 && !cleaned.includes("，")) {
    const lead = cleaned.slice(0, commaIdx).trim();
    const rest = cleaned.slice(commaIdx + 1).trim();
    if (lead && rest) return `${lead} — ${rest}`;
  }
  return cleaned.replace(/\s*,\s*/g, "，");
}

function storyCitation(source?: StorySource) {
  return source && (source.label || source.citation || source.title || source.ref || source.source ||
    source.citation_label || source.quote_excerpt || source.source_ref);
}

async function loadStory(slug: string): Promise<StoryRecord> {
  const result = await fetchStory(slug);
  const story = result?.story ?? result;
  if (!story?.title) throw new Error("故事不存在");
  return story;
}

export default function XuanShiStories({ ui, openStorySlug, onHome, onPersist }: XuanShiStoriesProps) {
  const [query, setQuery] = useState(ui?.stories?.q ?? "");
  const [filters, setFilters] = useState(() => ({ dynasty: ui?.stories?.dynasty ?? "", q: ui?.stories?.q ?? "" }));
  const [items, setItems] = useState<StoryRecord[]>([]);
  const [dynasties, setDynasties] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const detail = useXuanShiArchiveDetail(loadStory, openStorySlug);
  const persist = useEffectEvent(() => onPersist?.("stories", { ...filters, page: 1 }));

  useEffect(() => {
    let active = true;
    void fetchStories({ status: "published", limit: LIMIT, offset: 0 }).then(result => {
      if (!active) return;
      const options = [...new Set(storyItems(result).flatMap(story => story.dynasty ? [story.dynasty] : []))];
      if (options.length) setDynasties(options);
    }, () => { /* 保留当前列表提供的朝代选项。 */ });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    void fetchStories({
      status: "published", dynasty: filters.dynasty || undefined, q: filters.q || undefined, limit: LIMIT, offset: 0,
    }).then(result => {
      if (!active) return;
      setItems(storyItems(result));
      setLoading(false);
      persist();
    }, failure => {
      if (!active) return;
      setError(failure instanceof Error ? failure.message : String(failure));
      setLoading(false);
      persist();
    });
    return () => { active = false; };
  }, [filters]);

  const storySeal = (icon?: string | null) => (icon && /[\u4e00-\u9fff]/.test(icon) ? icon : undefined);

  const story = detail.isOpen ? detail.response?.data : undefined;
  const detailTitle = story?.title || "专题详情";
  const detailView = detail.isOpen ? (
    <MotionContentSwap contentKey={detail.activeSlug ?? "story"} offsetY={5} className="xuanshi-archive xuanshi-archive--stories">
      <XuanShiArchiveHeader title={detailTitle} titleRef={detail.titleRef} backLabel="返回专题" onBack={detail.close}
        seal={storySeal(story?.cover_icon) || (story ? Array.from(detailTitle)[0] : undefined)}
        subtitle={story?.subtitle} summary={formatStorySummary(story?.summary)}
        meta={story && <StoryMetadata story={story} />}
        action={story && <XuanShiStar item={{ kind: "story", ref: story.slug, title: detailTitle, subtitle: story.dynasty || story.period_label || "" }} />} />
      {story ? <StoryReading story={story} /> : detail.response?.error
        ? <ResultFeedback error="专题详情载入失败，请稍后重试。" action={
            <Button type="button" size="field" variant="outline" onClick={detail.retry}>重试</Button>
          } />
        : <ResultFeedback loading loadingText="载入故事…" />}
    </MotionContentSwap>
  ) : null;

  const dynastyOptions = [...new Set([
    ...dynasties, ...items.flatMap(story => story.dynasty ? [story.dynasty] : []),
  ])].map(dynasty => ({ value: dynasty, label: dynasty }));

  const masterView = (
    <div className="xuanshi-archive xuanshi-archive--stories">
      <XuanShiPageHeader title="玄学史话 · 专题" group="史料" onHome={onHome} />
      <XuanShiArchiveFilter query={query} searchLabel="故事标题或关键词" placeholder="标题 / 关键词"
        dynasty={filters.dynasty} dynastyLabel="故事朝代" dynastyOptions={dynastyOptions}
        onQuery={setQuery} onSearch={() => setFilters({ ...filters, q: query })}
        onDynasty={dynasty => setFilters({ dynasty, q: query })}
        onClear={query || filters.q ? () => { setQuery(""); setFilters({ ...filters, q: "" }); } : undefined} />

      <section aria-label="专题目录" aria-busy={loading} className="xuanshi-archive-results">
        <header className="xuanshi-archive-results-head">
          <h2 className="xuanshi-archive-section-title" tabIndex={-1} ref={detail.listRef}>专题目录</h2>
          {!loading && !error && <span className="xuanshi-archive-count" role="status">{formatCount(items.length)} 篇专题</span>}
        </header>
        {loading ? <ResultFeedback loading loadingText="载入专题…" />
          : error ? <ResultFeedback error="专题目录载入失败，请稍后重试。" action={
              <Button type="button" size="field" variant="outline" onClick={() => setFilters({ ...filters })}>重试</Button>
            } />
          : !items.length ? <ResultFeedback empty="没有符合条件的专题" />
          : <ul className="xuanshi-archive-entries">
              {items.map(story => (
                <XuanShiArchiveEntry key={story.slug || story.id} slug={story.slug} title={story.title}
                  selected={detail.activeSlug === story.slug}
                  seal={storySeal(story.cover_icon) || Array.from(story.title || "史")[0]}
                  summary={formatStorySummary(story.summary || story.subtitle)}
                  onOpen={() => detail.open(story.slug, true)} meta={<StoryMetadata story={story} catalog />} />
              ))}
            </ul>}
      </section>
    </div>
  );

  return (
    <XuanShiMasterDetailSplit
      hasDetail={detail.isOpen}
      master={masterView}
      detail={detailView}
      detailLabel="专题详情"
      detailKey={detail.activeSlug ?? null}
      onCloseDetail={detail.close}
    />
  );
}

function StoryMetadata({ story, catalog = false }: { story: StoryRecord; catalog?: boolean }) {
  // 列表接口含史事正文，详情接口另有精确到段的引用。
  const book = catalog && (story.body_md?.match(/\*\*史书\*\*[：:]([^\r\n]+)/)?.[1]?.trim()
    || storyCitation(story.sources?.[0]));
  return <>
    <XuanShiArchiveDynasty dynasty={story.dynasty} />
    {book ? <span className="xuanshi-archive-book"><BookOpenText aria-hidden="true" /> {book}</span> : null}
    {!catalog && story.difficulty && <span className="xuanshi-archive-category">{story.difficulty}</span>}
    {!catalog && !!story.reading_minutes && <span className="xuanshi-archive-duration">
      <Clock3 aria-hidden="true" /> 约 {story.reading_minutes} 分钟
    </span>}
  </>;
}

function StoryReading({ story }: { story: StoryRecord }) {
  const html = story.body_html || (story.body_md ? renderMarkdown(story.body_md) : "");
  const facts = [
    ["频道", story.channel_name],
    ["朝代", story.dynasty],
    ["时期", story.period_label],
    ["难度", story.difficulty],
    ["阅读", story.reading_minutes ? `约 ${story.reading_minutes} 分钟` : ""],
  ].filter(([, value]) => String(value ?? "").trim());
  const sources = (story.sources ?? []).map(storyCitation).filter(Boolean);
  const tags = (story.tags ?? []).map(tag => tag.name || tag.label || tag.slug).filter(Boolean);
  const sourcesTitle = useRef<HTMLHeadingElement>(null);

  return (
    <>
      {sources.length > 0 && <nav className="xuanshi-archive-reader-links" aria-label="专题导航">
        <Button type="button" size="field" variant="outline" onClick={() => focusArchiveTarget(sourcesTitle.current)}>
          <BookOpenText aria-hidden="true" /> 查看出处
        </Button>
      </nav>}
      <div className="xuanshi-archive-reading">
        <Card as="article" aria-label="专题正文" className="xuanshi-archive-panel xuanshi-archive-body">
          {html ? <SafeHtml className="xuanshi-prose xuanshi-archive-prose" html={html} />
            : <ResultFeedback compact empty="暂无正文" />}
        </Card>
        {(facts.length > 0 || sources.length > 0 || tags.length > 0) && (
          <aside className="xuanshi-archive-rail" aria-label="专题资料">
            <XuanShiArchiveSection title="专题档案">
              {sources.length > 0 && <section className="xuanshi-archive-citations">
                <h3 tabIndex={-1} ref={sourcesTitle}>出处({sources.length})</h3>
                <ul>{sources.map((source, index) => <li key={index}>{source}</li>)}</ul>
              </section>}
              {facts.length > 0 && <dl className="xuanshi-archive-facts">
                {facts.map(([label, value]) => <KeyValueRow as="div" key={label} label={label} value={value} />)}
              </dl>}
              {tags.length > 0 && <section className="xuanshi-archive-note-group">
                <h3>标签</h3>
                <div className="xuanshi-archive-meta">
                  {tags.map((tag, index) => <span className="xuanshi-chip is-jade" key={index}>{tag}</span>)}
                </div>
              </section>}
            </XuanShiArchiveSection>
          </aside>
        )}
      </div>
    </>
  );
}
