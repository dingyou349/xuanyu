import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { ArrowLeft, ChevronRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { type FieldSelectOption } from "@/components/shared/FieldSelect";
import { dynClass } from "./xuanshiDynClass";

function splitOptionCount(label: string): [string, string | null] {
  const match = label.match(/^(.+?)\s*\(([^)]+)\)$/);
  return match ? [match[1], match[2]] : [label, null];
}

export function XuanShiArchiveFilter({ query, searchLabel, placeholder, onQuery, onSearch, onClear,
  dynasty, dynastyLabel, dynastyOptions, onDynasty }: {
  query: string;
  searchLabel: string;
  placeholder: string;
  onQuery: (query: string) => void;
  onSearch: () => void;
  onClear?: () => void;
  dynasty: string;
  dynastyLabel: string;
  dynastyOptions: FieldSelectOption<string>[];
  onDynasty: (dynasty: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <Card className="xuanshi-archive-filter" variant="default">
      <form role="search" aria-label={searchLabel} className="xuanshi-archive-search" onSubmit={event => {
        event.preventDefault();
        onSearch();
      }}>
        <div className="xuanshi-archive-search-field">
          <Search aria-hidden="true" />
          <Input ref={input} type="text" aria-label={searchLabel} placeholder={placeholder}
            className={onClear ? "ps-9 pe-10" : "ps-9"} value={query} onChange={event => onQuery(event.currentTarget.value)} />
          {onClear && <Button type="button" size="icon-sm" variant="ghost" aria-label="清除搜索"
            onClick={() => { onClear(); input.current?.focus(); }}><X aria-hidden="true" /></Button>}
        </div>
        <Button type="submit" size="sm">搜索</Button>
      </form>
      {dynastyOptions.length > 0 && (
        <div className="xuanshi-archive-dynasties">
          <span className="xuanshi-archive-dynasty-key" aria-hidden="true">朝代</span>
          <div className="xuanshi-archive-dynasty-pills" role="group" aria-label={dynastyLabel}>
            <Button type="button" size="xs" variant={dynasty === "" ? "default" : "pill"}
              className="xuanshi-archive-dynasty-pill" aria-pressed={dynasty === ""}
              onClick={() => onDynasty("")}>
              全部朝代
            </Button>
            {dynastyOptions.map(option => {
              const active = dynasty === option.value;
              const [name, count] = splitOptionCount(option.label);
              return (
                <Button key={option.value} type="button" size="xs" variant={active ? "default" : "pill"}
                  className="xuanshi-archive-dynasty-pill" aria-pressed={active}
                  onClick={() => onDynasty(active ? "" : option.value)}>
                  <span>{name}</span>
                  {count && <span className="xuanshi-archive-pill-count">{count}</span>}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

export function XuanShiArchiveEntry({ slug, title, meta, summary, alias, seal, onOpen }: {
  slug: string;
  title: string;
  meta: ReactNode;
  summary?: string;
  alias?: string;
  seal?: string;
  onOpen: () => void;
}) {
  const descriptionId = useId();
  return (
    <li>
      <Card as="article" className="xuanshi-archive-entry">
        <Button type="button" variant="ghost" size="field" aria-label={title} aria-describedby={summary ? descriptionId : undefined}
          data-archive-entry={slug} className="xuanshi-archive-entry-open" onClick={onOpen}>
          {seal && <span className="xuanshi-seal xuanshi-archive-entry-seal" aria-hidden="true">{seal}</span>}
          <span className="xuanshi-archive-entry-text">
            <span className="xuanshi-archive-entry-title">{title}</span>
            <span className="xuanshi-archive-meta">{meta}</span>
            {alias && <span className="xuanshi-archive-alias">{alias}</span>}
          </span>
          <ChevronRight className="xuanshi-archive-entry-arrow" aria-hidden="true" />
          {summary && <span className="xuanshi-archive-entry-summary" id={descriptionId}>{summary}</span>}
        </Button>
      </Card>
    </li>
  );
}

export function XuanShiArchiveDynasty({ dynasty }: { dynasty?: string | null }) {
  if (!dynasty) return null;
  return <span className={`chip chip-dyn chip-dyn-${dynClass(dynasty)}`}>{dynasty}</span>;
}

export function XuanShiArchiveHeader({ title, titleRef, backLabel, onBack, seal, subtitle, summary, meta, action }: {
  title: string;
  titleRef: Ref<HTMLHeadingElement>;
  backLabel: string;
  onBack: () => void;
  seal?: string;
  subtitle?: string;
  summary?: string;
  meta?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="xuanshi-archive-heading">
      <div className="xuanshi-archive-heading-actions">
        <Button type="button" variant="ghost" size="field" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> {backLabel}
        </Button>
        {action}
      </div>
      <div className="xuanshi-archive-title-row">
        {seal && <span className="xuanshi-seal is-lg" aria-hidden="true">{seal}</span>}
        <div className="min-w-0 flex-1">
          <h1 ref={titleRef} className="xuanshi-display is-hero" tabIndex={-1}>{title}</h1>
          {subtitle && <p className="xuanshi-archive-subtitle">{subtitle}</p>}
          {meta && <div className="xuanshi-archive-meta">{meta}</div>}
        </div>
      </div>
      {summary && summary !== subtitle && <p className="xuanshi-archive-lede">{summary}</p>}
    </header>
  );
}

export function XuanShiArchiveSection({ title, titleRef, children }: {
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <Card as="section" className="xuanshi-archive-panel" variant="default">
      <h2 className="xuanshi-archive-section-title" ref={titleRef} tabIndex={titleRef ? -1 : undefined}>{title}</h2>
      {children}
    </Card>
  );
}

export function focusArchiveTarget(element: HTMLElement | null | undefined, block: ScrollLogicalPosition = "start") {
  element?.focus({ preventScroll: true });
  element?.scrollIntoView?.({ block, behavior: "instant" });
}

type DetailResponse<T> = { data: T; error?: never } | { data?: never; error: string };

export function useXuanShiArchiveDetail<T>(load: (slug: string) => Promise<T>, deepLink?: string | null) {
  const [request, setRequest] = useState(() => deepLink ? { slug: deepLink } : null);
  const [response, setResponse] = useState<{ request: object; outcome: DetailResponse<T> }>();
  const previousLink = useRef(deepLink);
  const returnTo = useRef<string | null>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const listRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (deepLink && deepLink !== previousLink.current) {
      returnTo.current = null;
      setRequest({ slug: deepLink });
    }
    previousLink.current = deepLink;
  }, [deepLink]);

  useEffect(() => {
    if (!request) return;
    let active = true;
    void load(request.slug).then(data => {
      if (active) setResponse({ request, outcome: { data } });
    }, error => {
      if (active) setResponse({ request, outcome: { error: error instanceof Error ? error.message : String(error) } });
    });
    return () => { active = false; };
  }, [request, load]);

  useLayoutEffect(() => {
    if (request) {
      const title = titleRef.current;
      title?.focus({ preventScroll: true });
      title?.closest("header")?.scrollIntoView?.({ block: "start", behavior: "instant" });
    } else if (returnTo.current !== null) {
      const entry = Array.from(listRef.current?.closest("section")?.querySelectorAll<HTMLElement>("[data-archive-entry]") ?? [])
        .find(node => node.dataset.archiveEntry === returnTo.current);
      focusArchiveTarget(entry ?? listRef.current, entry ? "nearest" : "start");
      returnTo.current = null;
    }
  }, [request]);

  return {
    open: (slug: string, fromList = false) => {
      if (fromList) returnTo.current = slug;
      setRequest({ slug });
    },
    close: () => {
      returnTo.current ??= "";
      setRequest(null);
    },
    retry: () => setRequest(current => current ? { ...current } : null),
    isOpen: request !== null,
    response: response?.request === request ? response.outcome : undefined,
    listRef,
    titleRef,
  };
}
