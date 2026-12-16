import { useDeferredValue, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger } from "@/components/ui/select";
import { FEATURES } from "../content/data";
import type { FeatureStatus, Locale, SiteCopy } from "../content/types";
import { FeatureCard } from "../components/FeatureCard";
import { CloseIcon, SearchIcon } from "../components/Icons";
import { PageHero } from "../components/PageHero";
import { SiteGroupGlyph } from "../components/SiteGlyph";
import { StatusBadge } from "../components/StatusBadge";
import "./Features.css";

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
  const totalMenus = Math.max(1, FEATURES.counts.menus);

  const reset = () => {
    setQuery("");
    setGroupFilter("all");
    setStatusFilter("all");
  };

  return (
    <div className="page page--features">
      <PageHero
        eyebrow={copy.features.eyebrow}
        title={copy.features.title}
        lead={copy.features.lead}
        index={`${FEATURES.counts.menus} / ${FEATURES.counts.subtabs}`}
      >
        <p className="page-hero__counts">
          {copy.features.countTemplate
            .replace("{menus}", String(FEATURES.counts.menus))
            .replace("{subtabs}", String(FEATURES.counts.subtabs))}
        </p>
      </PageHero>

      <section className="features-telemetry" aria-labelledby="status-legend-title">
        <div className="features-telemetry__panel">
          <div className="features-telemetry__top">
            <div className="features-telemetry__intro">
              <h2 id="status-legend-title">{copy.features.statusLegendTitle}</h2>
              <p className="features-telemetry__note">{copy.features.noteText}</p>
            </div>
            <div className="features-note__meta">
              <span className="features-note__reviewed">
                {copy.features.reviewedLabel}: <time dateTime={FEATURES.reviewedOn}>{FEATURES.reviewedOn}</time>
              </span>
              <span>{copy.features.sourceNote}</span>
            </div>
          </div>

          <div className="features-gauge-bar" aria-hidden="true">
            {STATUS_ORDER.map((status) => {
              const count = FEATURES.counts.byStatus[status];
              if (!count) return null;
              return (
                <span
                  key={status}
                  className={`features-gauge-bar__seg features-gauge-bar__seg--${status}`}
                  style={{ flexGrow: count }}
                />
              );
            })}
          </div>

          <div className="status-legend">
            {STATUS_ORDER.map((status) => {
              const count = FEATURES.counts.byStatus[status];
              const pct = Math.round((count / totalMenus) * 100);
              const isSelected = statusFilter === status;
              return (
                <button
                  key={status}
                  type="button"
                  className={`status-legend__item status-legend__item--${status}${isSelected ? " is-selected" : ""}`}
                  aria-pressed={isSelected}
                  onClick={() => setStatusFilter(isSelected ? "all" : status)}
                >
                  <div className="status-legend__head-row">
                    <StatusBadge status={status} copy={copy} />
                    <span className="status-legend__pct">{pct}%</span>
                  </div>
                  <p>{copy.statusDescription[status]}</p>
                  <span className="status-legend__count">{String(count).padStart(2, "0")}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      <section className="feature-toolbar" aria-label={copy.features.filterLabel}>
        <div className="feature-toolbar__deck">
          <div className="feature-toolbar__top">
            <div className="feature-search">
              <label className="sr-only" htmlFor="feature-search-input">
                {copy.features.searchLabel}
              </label>
              <SearchIcon width={17} height={17} />
              <Input
                unstyled
                id="feature-search-input"
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={copy.features.searchPlaceholder}
                autoComplete="off"
              />
              {query ? (
                <Button
                  unstyled
                  type="button"
                  className="feature-search__clear"
                  onClick={() => setQuery("")}
                  aria-label={copy.features.clearSearch}
                >
                  <CloseIcon width={15} height={15} />
                </Button>
              ) : null}
            </div>

            <div className="feature-toolbar__result" aria-live="polite">
              <span className="feature-toolbar__count">{String(resultCount).padStart(2, "0")}</span>
              <span>{locale === "zh" ? "门技法" : "disciplines"}</span>
              {hasFilters ? (
                <Button unstyled type="button" className="text-button" onClick={reset}>
                  {copy.features.clearSearch}
                </Button>
              ) : null}
            </div>
          </div>

          <div className="feature-filters">
            <RadioGroup
              liquidTabs
              className="filter-pills"
              aria-label={copy.features.filterLabel}
              value={groupFilter}
              onValueChange={(value) => {
                if (value) setGroupFilter(value);
              }}
            >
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
                  <SiteGroupGlyph group={group.id} size={13} />
                  {copy.groups[group.id]?.name || group.id}
                  <span>{group.menuCount}</span>
                </RadioGroupItem>
              ))}
            </RadioGroup>

            <div className="status-select">
              <span id="feature-status-label">{copy.features.filterStatusLabel}</span>
              <Select
                value={statusFilter}
                onValueChange={(value) => {
                  if (value) setStatusFilter(value as StatusFilter);
                }}
              >
                <SelectTrigger className="site-select-trigger" aria-labelledby="feature-status-label">
                  {statusFilter === "all" ? copy.common.all : copy.status[statusFilter]}
                </SelectTrigger>
                <SelectContent className="site-select-content">
                  <SelectGroup>
                    <SelectItem className="site-select-item" value="all">
                      {copy.common.all}
                    </SelectItem>
                    {STATUS_ORDER.map((status) => (
                      <SelectItem className="site-select-item" key={status} value={status}>
                        {copy.status[status]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      </section>

      {resultCount === 0 ? (
        <section className="empty-state">
          <p className="empty-state__count">00 / {FEATURES.counts.menus}</p>
          <h2>{copy.features.noResultsTitle}</h2>
          <p className="empty-state__desc">{copy.features.noResultsText}</p>
          <Button unstyled type="button" className="button button--quiet" onClick={reset}>
            {copy.features.clearSearch}
          </Button>
        </section>
      ) : (
        <div className="feature-groups">
          {groupsShown.map((group) => {
            const items = filtered.filter((item) => item.group === group.id);
            return (
              <section
                className="feature-group"
                key={group.id}
                id={`group-${group.id}`}
                aria-labelledby={`group-title-${group.id}`}
              >
                <div className="feature-group__head">
                  <div className="feature-group__title-block">
                    <div className="feature-group__title-row">
                      <span className="feature-group__glyph" aria-hidden="true">
                        <SiteGroupGlyph group={group.id} size={18} />
                      </span>
                      <h2 id={`group-title-${group.id}`}>
                        {copy.groups[group.id]?.name || group.id}
                      </h2>
                    </div>
                    <p>{copy.groups[group.id]?.tagline}</p>
                  </div>
                  <span className="feature-group__count">
                    {String(items.length).padStart(2, "0")} / {String(group.menuCount).padStart(2, "0")}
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
