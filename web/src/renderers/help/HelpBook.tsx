import {
  Component,
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { Search, X } from "lucide-react";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectGroup,
  SelectLabel,
  SelectItem,
} from "../../components/ui/select";
import { helpElementToText } from "./helpBookText";
import "./help-book.css";

export type HelpContext = {
  currentTab?: string;
  currentSubTab?: string;
  hostTechnique?: string;
  innerTab?: string;
};
export type HelpDocProps = { ctx?: HelpContext; compact?: boolean };
export const HelpBookContext = createContext<HelpContext>({});
export type HelpChapter = {
  key: string;
  label: string;
  aliases?: string[];
  render: () => ReactNode;
};
export type HelpGroup = {
  key: string;
  label: string;
  hint?: string;
  chapters: HelpChapter[];
};
export type HelpBookData = {
  title: string;
  groups: HelpGroup[];
  resolveActive?: (ctx: HelpContext) => string | undefined;
};

export function createHelpDoc(
  book: HelpBookData,
): ComponentType<HelpDocProps> & { book: HelpBookData } {
  return class extends Component<HelpDocProps> {
    static book = book;
    render() {
      return (
        <HelpBook
          book={book}
          ctx={this.props.ctx}
          compact={this.props.compact}
        />
      );
    }
  };
}

export function bookChapters(book: HelpBookData) {
  return book.groups.flatMap((group) =>
    group.chapters.map((chapter) => ({
      ...chapter,
      groupKey: group.key,
      groupLabel: group.label,
      groupHint: group.hint,
    })),
  );
}

export function resolveChapterKey(book: HelpBookData, ctx: HelpContext = {}) {
  const chapters = bookChapters(book);
  const choices = [book.resolveActive?.(ctx), ctx.currentSubTab, ctx.hostTechnique];
  return (
    choices
      .map((key) =>
        typeof key === "string"
          ? chapters.find(
              (chapter) => chapter.key === key || chapter.aliases?.includes(key),
            )?.key
          : undefined,
      )
      .find(Boolean) ??
    chapters[0]?.key ??
    ""
  );
}

interface ChapterSearchEntry {
  key: string;
  haystack: string;
  paragraphs: string[];
}

function tokenizeQuery(raw: string): string[] {
  return raw
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
}

function matchesAllTokens(text: string, tokens: readonly string[]): boolean {
  const lower = text.toLowerCase();
  return tokens.every((token) => lower.includes(token));
}

function buildSnippet(paragraph: string, token: string, maxLen = 96): string {
  if (paragraph.length <= maxLen) return paragraph;
  const idx = paragraph.toLowerCase().indexOf(token);
  if (idx < 0) return `${paragraph.slice(0, maxLen)}…`;
  const start = Math.max(0, idx - 24);
  const end = Math.min(paragraph.length, start + maxLen);
  return `${start > 0 ? "…" : ""}${paragraph.slice(start, end)}${end < paragraph.length ? "…" : ""}`;
}

export default function HelpBook({
  book,
  ctx,
  compact = false,
}: { book: HelpBookData } & HelpDocProps) {
  const inherited = useContext(HelpBookContext);
  const chapters = useMemo(() => bookChapters(book), [book]);
  const here = resolveChapterKey(book, ctx ?? inherited);
  const [key, setKey] = useState(here);
  const [query, setQuery] = useState("");
  const id = useId();
  const searchId = useId();
  const main = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);

  const tokens = useMemo(() => tokenizeQuery(query), [query]);
  const isSearching = tokens.length > 0;

  // Build plain-text chapter index asynchronously during idle time to avoid first-keystroke stalls.
  const [searchIndex, setSearchIndex] = useState<Map<string, ChapterSearchEntry> | null>(null);
  useEffect(() => {
    setSearchIndex(null);
  }, [chapters]);

  useEffect(() => {
    if (!isSearching || searchIndex) return;
    let cancelled = false;
    const entries = new Map<string, ChapterSearchEntry>();
    let idx = 0;
    const schedule = (fn: () => void) => {
      if (typeof window !== "undefined" && "requestIdleCallback" in window) {
        return (window as Window & { requestIdleCallback: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(fn, { timeout: 50 });
      }
      return setTimeout(fn, 0) as unknown as number;
    };
    const cancelSchedule = (handle: number) => {
      if (typeof window !== "undefined" && "cancelIdleCallback" in window) {
        (window as Window & { cancelIdleCallback: (id: number) => void }).cancelIdleCallback(handle);
      } else {
        clearTimeout(handle);
      }
    };
    let handle = 0;
    const step = () => {
      if (cancelled) return;
      const chunkEnd = Math.min(chapters.length, idx + 6);
      for (; idx < chunkEnd; idx++) {
        const item = chapters[idx];
        const text = helpElementToText(item.render());
        const paragraphs = text.split(/\r?\n+/).map((line) => line.replace(/\s+/g, " ").trim()).filter((line) => line.length > 0);
        entries.set(item.key, { key: item.key, haystack: `${item.groupLabel}\n${item.label}\n${text}`.toLowerCase(), paragraphs });
      }
      if (idx < chapters.length) {
        handle = schedule(step);
      } else if (!cancelled) {
        setSearchIndex(new Map(entries));
      }
    };
    handle = schedule(step);
    return () => {
      cancelled = true;
      cancelSchedule(handle);
    };
  }, [chapters, isSearching, searchIndex]);

  const matchedChapterSet = useMemo(() => {
    if (!isSearching || !searchIndex) return null;
    const matched = new Set<string>();
    for (const item of chapters) {
      const entry = searchIndex.get(item.key);
      if (entry && tokens.every((token) => entry.haystack.includes(token))) {
        matched.add(item.key);
      }
    }
    return matched;
  }, [chapters, isSearching, searchIndex, tokens]);

  const visibleGroups = useMemo(() => {
    if (!matchedChapterSet) return book.groups;
    return book.groups
      .map((group) => ({
        ...group,
        chapters: group.chapters.filter((item) => matchedChapterSet.has(item.key)),
      }))
      .filter((group) => group.chapters.length > 0);
  }, [book.groups, matchedChapterSet]);

  const visibleChapters = useMemo(
    () =>
      matchedChapterSet
        ? chapters.filter((item) => matchedChapterSet.has(item.key))
        : chapters,
    [chapters, matchedChapterSet],
  );

  useEffect(() => {
    setKey(here);
    setQuery("");
  }, [here, book]);

  const activeIndex = useMemo(() => {
    if (visibleChapters.length === 0) return -1;
    const found = visibleChapters.findIndex((item) => item.key === key);
    return found >= 0 ? found : 0;
  }, [visibleChapters, key]);

  const chapter = activeIndex >= 0 ? visibleChapters[activeIndex] : null;

  const activeSnippets = useMemo(() => {
    if (!isSearching || !chapter || !searchIndex) return [];
    const entry = searchIndex.get(chapter.key);
    if (!entry) return [];
    const hits = entry.paragraphs.filter((line) => matchesAllTokens(line, tokens));
    const fallbackHits =
      hits.length > 0
        ? hits
        : entry.paragraphs.filter((line) =>
            tokens.some((token) => line.toLowerCase().includes(token)),
          );
    return fallbackHits.slice(0, 3).map((line) => buildSnippet(line, tokens[0]));
  }, [chapter, isSearching, searchIndex, tokens]);

  useEffect(() => {
    const viewport = nav.current;
    const item = viewport?.querySelector<HTMLElement>('button[aria-current="page"]');
    if (!viewport?.clientHeight || !item) return;
    const outer = viewport.getBoundingClientRect();
    const inner = item.getBoundingClientRect();
    const scale = outer.height / viewport.clientHeight || 1;
    if (inner.top < outer.top) viewport.scrollTop += (inner.top - outer.top) / scale;
    else if (inner.bottom > outer.bottom)
      viewport.scrollTop += (inner.bottom - outer.bottom) / scale;
  }, [chapter?.key, here]);

  useEffect(() => {
    if (main.current) main.current.scrollTop = 0;
  }, [chapter?.key]);

  if (chapters.length === 0) return null;

  return (
    <div className={`help-book${compact ? " is-compact" : ""}`}>
      <div className="help-book-search" role="search" aria-label="检索本手册内容">
        <div className="help-book-search-box">
          <Search className="help-book-search-icon" size={16} aria-hidden="true" />
          <Input
            unstyled
            id={searchId}
            type="search"
            className="help-book-search-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={`搜索「${book.title.replace(/\s*·\s*操作手册$/, "")}」章节与正文…`}
            aria-label="搜索手册章节与正文"
            autoComplete="off"
          />
          {query ? (
            <button
              type="button"
              className="help-book-search-clear"
              aria-label="清除搜索"
              onClick={() => setQuery("")}
            >
              <X size={15} aria-hidden="true" />
            </button>
          ) : null}
        </div>
        {isSearching ? (
          <p className="help-book-search-meta" role="status" aria-live="polite">
            {visibleChapters.length > 0
              ? `命中 ${visibleChapters.length} / ${chapters.length} 章`
              : `未找到包含「${query.trim()}」的章节`}
          </p>
        ) : null}
      </div>

      <nav ref={nav} className="help-book-nav" aria-label="手册章节">
        {visibleGroups.map((group) => (
          <div key={group.key}>
            <strong>{group.label}</strong>
            {group.chapters.map((item) => (
              <Button
                key={item.key}
                variant="ghost"
                aria-current={item.key === chapter?.key ? "page" : undefined}
                onClick={() => setKey(item.key)}
              >
                {item.label}
                {item.key === here ? "（当前）" : ""}
              </Button>
            ))}
          </div>
        ))}
      </nav>

      {chapter ? (
        <div className="help-book-select">
          <label htmlFor={id}>手册章节</label>
          <Select
            value={chapter.key}
            onValueChange={(value) => {
              if (value) setKey(value);
            }}
          >
            <SelectTrigger id={id}>
              <span>{chapter.label}</span>
            </SelectTrigger>
            <SelectContent>
              {visibleGroups.map((group) => (
                <SelectGroup key={group.key}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.chapters.map((item) => (
                    <SelectItem key={item.key} value={item.key}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : null}

      <div
        ref={main}
        className="help-book-main"
        role="region"
        aria-label={chapter ? `${chapter.label}章节正文` : "手册搜索结果"}
        tabIndex={0}
      >
        {chapter ? (
          <>
            <p className="help-book-crumb">{book.title}</p>
            <h2>{chapter.label}</h2>
            {isSearching && activeSnippets.length > 0 ? (
              <div className="help-book-search-hits" role="note" aria-label="本章匹配片段">
                <p className="help-book-search-hits-title">
                  本章匹配片段（{activeSnippets.length} 条）
                </p>
                <ul>
                  {activeSnippets.map((snippet, idx) => (
                    <li key={`${chapter.key}-hit-${idx}`}>{snippet}</li>
                  ))}
                </ul>
              </div>
            ) : null}
            {chapter.render()}
            <div className="help-book-pager">
              {visibleChapters[activeIndex - 1] ? (
                <Button
                  variant="outline"
                  onClick={() => setKey(visibleChapters[activeIndex - 1].key)}
                >
                  ‹ {visibleChapters[activeIndex - 1].label}
                </Button>
              ) : (
                <span />
              )}
              {visibleChapters[activeIndex + 1] && (
                <Button
                  variant="outline"
                  onClick={() => setKey(visibleChapters[activeIndex + 1].key)}
                >
                  {visibleChapters[activeIndex + 1].label} ›
                </Button>
              )}
            </div>
          </>
        ) : (
          <div className="help-book-search-empty">
            <p>未在本手册中找到包含「{query.trim()}」的内容，请换一个关键词试试。</p>
            <Button type="button" variant="outline" size="sm" onClick={() => setQuery("")}>
              清除搜索
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
