import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
import { FEATURES } from "../content";
import type { FeatureStatus, Locale, SiteCopy } from "../content/types";
import { FeatureCard } from "../components/FeatureCard";
import { CloseIcon, SearchIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { StatusBadge } from "../components/StatusBadge";

interface Props {
  locale: Locale;
  copy: SiteCopy;
}

const STATUS_ORDER: FeatureStatus[] = ["ready", "partial", "needs-backend", "upcoming"];

type GroupFilter = "all" | string;
type StatusFilter = "all" | FeatureStatus;

export function Features({ locale, copy }: Props) {
  const [query, setQuery] = useState("");
  const [groupFilter, setGroupFilter] = useState<GroupFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const deferredQuery = useDeferredValue(query);

  const normalizedQuery = deferredQuery.trim().toLocaleLowerCase(locale === "zh" ? "zh-CN" : "en");

  const filtered = useMemo(() => {
    return FEATURES.items.filter((item) => {
      if (groupFilter !== "all" && item.group !== groupFilter) return false;
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!normalizedQuery) return true;
      const haystack = [
        item.name,
        item.nameEn,
        item.summary,
        item.summaryEn,
        ...item.capabilities,
        ...item.capabilitiesEn,
        ...item.subtabs.flatMap((subtab) => [subtab.label, subtab.labelEn, subtab.note, subtab.noteEn]),
      ]
        .join(" ")
        .toLocaleLowerCase(locale === "zh" ? "zh-CN" : "en");
      return haystack.includes(normalizedQuery);
    });
  }, [groupFilter, statusFilter, normalizedQuery, locale]);

  const groupsShown = FEATURES.groups.filter((group) => filtered.some((item) => item.group === group.id));
  const hasFilters = Boolean(query) || groupFilter !== "all" || statusFilter !== "all";
  const resultCount = filtered.length;

  const reset = () => {
    setQuery("");
    setGroupFilter("all");
    setStatusFilter("all");
  };

  return (
    <div className="page page--features">
      <PageHero eyebrow={copy.features.eyebrow} title={copy.features.title} lead={copy.features.lead} index={`${FEATURES.counts.menus} / ${FEATURES.counts.subtabs}`}>
        <p className="page-hero__counts">
          {copy.features.countTemplate
            .replace("{menus}", String(FEATURES.counts.menus))
            .replace("{subtabs}", String(FEATURES.counts.subtabs))}
        </p>
      </PageHero>

      <section className="features-note" aria-labelledby="features-note-title">
        <div>
          <p className="eyebrow">{copy.features.noteTitle}</p>
          <h2 id="features-note-title">{copy.features.noteTitle}</h2>
          <p>{copy.features.noteText}</p>
        </div>
        <div className="features-note__meta">
          <span>
            {copy.features.reviewedLabel}: <time dateTime={FEATURES.reviewedOn}>{FEATURES.reviewedOn}</time>
          </span>
          <span>{copy.features.sourceNote}</span>
        </div>
      </section>

      <section className="status-legend-section" aria-labelledby="status-legend-title">
        <div className="status-legend__head">
          <h2 id="status-legend-title">{copy.features.statusLegendTitle}</h2>
          <span>{copy.features.countsLabel}</span>
        </div>
        <div className="status-legend">
          {STATUS_ORDER.map((status) => (
            <div key={status} className={`status-legend__item status-legend__item--${status}`}>
              <StatusBadge status={status} copy={copy} />
              <p>{copy.statusDescription[status]}</p>
              <span className="status-legend__count">{FEATURES.counts.byStatus[status]}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="feature-toolbar" aria-label={copy.features.filterLabel}>
        <div className="feature-search">
          <label className="sr-only" htmlFor="feature-search-input">
            {copy.features.searchLabel}
          </label>
          <SearchIcon width={18} height={18} />
          <Input unstyled
            id="feature-search-input"
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={copy.features.searchPlaceholder}
            autoComplete="off"
          />
          {query ? (
            <Button unstyled type="button" className="feature-search__clear" onClick={() => setQuery("")} aria-label={copy.features.clearSearch}>
              <CloseIcon width={16} height={16} />
            </Button>
          ) : null}
        </div>

        <div className="feature-filters">
          <span className="feature-filters__label">{copy.features.filterLabel}</span>
          <RadioGroup className="filter-pills" aria-label={copy.features.filterLabel} value={groupFilter}
            onValueChange={(value) => { if (value) setGroupFilter(value); }}>
            <RadioGroupItem variant="segment" value="all" nativeButton render={<button type="button" />}>
              {copy.common.all}
            </RadioGroupItem>
            {FEATURES.groups.map((group) => (
              <RadioGroupItem
                key={group.id}
                variant="segment"
                value={group.id}
                nativeButton
                render={<button type="button" />}
              >
                {copy.groups[group.id]?.name || group.id}
                <span>{group.menuCount}</span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
          <div className="status-select">
            <span id="feature-status-label">{copy.features.filterStatusLabel}</span>
            <Select value={statusFilter} onValueChange={(value) => { if (value) setStatusFilter(value as StatusFilter); }}>
              <SelectTrigger className="site-select-trigger" aria-labelledby="feature-status-label">
                {statusFilter === "all" ? copy.common.all : copy.status[statusFilter]}
              </SelectTrigger>
              <SelectContent className="site-select-content"><SelectGroup>
                <SelectItem className="site-select-item" value="all">{copy.common.all}</SelectItem>
                {STATUS_ORDER.map((status) => (
                  <SelectItem className="site-select-item" key={status} value={status}>{copy.status[status]}</SelectItem>
                ))}
              </SelectGroup></SelectContent>
            </Select>
          </div>
        </div>

        <div className="feature-toolbar__result" aria-live="polite">
          <span>{resultCount}</span>
          <span>{locale === "zh" ? "项结果" : "results"}</span>
          {hasFilters ? (
            <Button unstyled type="button" className="text-button" onClick={reset}>
              {copy.features.clearSearch}
            </Button>
          ) : null}
        </div>
      </section>

      {resultCount === 0 ? (
        <section className="empty-state">
          <p className="eyebrow">0 / {FEATURES.counts.menus}</p>
          <h2>{copy.features.noResultsTitle}</h2>
          <p>{copy.features.noResultsText}</p>
          <Button unstyled type="button" className="button button--quiet" onClick={reset}>
            {copy.features.clearSearch}
          </Button>
        </section>
      ) : (
        <div className="feature-groups">
          {groupsShown.map((group) => {
            const items = filtered.filter((item) => item.group === group.id);
            return (
              <section className="feature-group" key={group.id} id={`group-${group.id}`} aria-labelledby={`group-title-${group.id}`}>
                <div className="feature-group__head">
                  <div>
                    <span className="eyebrow">{copy.groups[group.id]?.index || group.id}</span>
                    <h2 id={`group-title-${group.id}`}>{copy.groups[group.id]?.name || group.id}</h2>
                  </div>
                  <p>{copy.groups[group.id]?.tagline}</p>
                  <span className="feature-group__count">
                    {items.length} / {group.menuCount}
                  </span>
                </div>
                <div className="feature-card-grid">
                  {items.map((item) => (
                    <FeatureCard
                      key={item.id}
                      item={item}
                      index={FEATURES.items.indexOf(item) + 1}
                      locale={locale}
                      copy={copy}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <p className="features-source">{copy.features.sourceNote}</p>
    </div>
  );
}
