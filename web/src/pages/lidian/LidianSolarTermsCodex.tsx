import { useMemo, useRef, useState } from "react";
import { Calendar, Clock, Pin, RotateCcw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SegmentedControl, type SegmentedOption } from "@/components/ui/segmented-control";
import { SolarTermIcon, WuXingIcon } from "@/components/shared/EasternSymbolIcon";
import { HexagramIcon } from "@/components/shared/HexagramIcon";
import { LidianSectionHead } from "./LidianSectionHead";
import {
  SEASONS,
  readSolarTermPref,
  saveSolarTermPref,
  type SeasonId,
  type SolarTermPreference,
} from "../../design/solarTerms";
import { useSolarTerm } from "../../design/useSolarTerm";
import { getYearSolarTermSchedule } from "./lidianData";
import { getUpcomingCountdowns } from "./lidianPersonalDay";
import { getSolarTermLore } from "./lidianSolarTermLore";
import { getPentadGloss } from "./pentadGlosses";
import seasonPlateStyles from "./lidian-season-plate.module.css";

export interface LidianSolarTermsCodexProps {
  onOpenAlmanacDate?: (date: string, hour?: number, view?: "huangli" | "tongshu" | "nongli" | "rizi") => void;
  onInspectTermDate?: (ymd: string) => void;
}

type SeasonFilter = SeasonId | "all";

export const LIDIAN_SEASON_PLATES: Record<SeasonId, { src: string; alt: string }> = {
  spring: { src: "/assets/editorial/season-spring.webp", alt: "春季物候静物 · 湿砚青竹" },
  summer: { src: "/assets/editorial/season-summer.webp", alt: "夏季物候静物 · 墨荷冷露" },
  autumn: { src: "/assets/editorial/season-autumn.webp", alt: "秋季物候静物 · 银杏霜石" },
  winter: { src: "/assets/editorial/season-winter.webp", alt: "冬季物候静物 · 寒松微雪" },
};

const SEASON_FILTERS: Array<{ id: SeasonFilter; label: string }> = [
  { id: "spring", label: "春 · 木" },
  { id: "summer", label: "夏 · 火" },
  { id: "autumn", label: "秋 · 金" },
  { id: "winter", label: "冬 · 水" },
  { id: "all", label: "全年 24 节气" },
];

export function LidianSolarTermsCodex({
  onOpenAlmanacDate,
  onInspectTermDate,
}: LidianSolarTermsCodexProps = {}) {
  const solarTerm = useSolarTerm();
  const now = useMemo(() => new Date(), []);
  const currentYear = now.getFullYear();
  const schedule = useMemo(() => getYearSolarTermSchedule(currentYear), [currentYear]);
  const countdowns = useMemo(() => getUpcomingCountdowns(now), [now]);

  const [seasonFilter, setSeasonFilter] = useState<SeasonFilter>(() => solarTerm.current.season);
  const [selectedName, setSelectedName] = useState<string>(() => solarTerm.current.name);
  const [pref, setPref] = useState<SolarTermPreference>(readSolarTermPref);
  const [failedSeasons, setFailedSeasons] = useState<Partial<Record<SeasonId, boolean>>>({});
  const folioRef = useRef<HTMLElement | null>(null);

  const handleSelectTerm = (name: string) => {
    setSelectedName(name);
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    if (!window.matchMedia("(max-width: 767px)").matches) return;
    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    folioRef.current?.scrollIntoView?.({ behavior, block: "nearest" });
  };

  const seasonOptions = useMemo<readonly SegmentedOption<SeasonFilter>[]>(
    () =>
      SEASON_FILTERS.map((item) => ({
        value: item.id,
        label: (
          <span className="inline-flex items-center gap-1.5">
            {item.id !== "all" ? <WuXingIcon wuxing={item.id} size={13} tone="wuxing" /> : null}
            <span>{item.label}</span>
          </span>
        ),
      })),
    [],
  );

  const visibleItems = useMemo(
    () => (seasonFilter === "all" ? schedule : schedule.filter((item) => item.term.season === seasonFilter)),
    [schedule, seasonFilter],
  );

  const selectedEntry = useMemo(
    () => schedule.find((item) => item.term.name === selectedName) ?? schedule[0],
    [schedule, selectedName],
  );

  const isSelectedCurrent = selectedEntry.term.name === solarTerm.current.name;
  const isSelectedPinned = pref.mode === "pinned" && pref.pinnedTermName === selectedEntry.term.name;

  const handleFilterChange = (next: SeasonFilter) => {
    setSeasonFilter(next);
    if (next !== "all" && selectedEntry.term.season !== next) {
      const firstInSeason = schedule.find((item) => item.term.season === next);
      if (firstInSeason) setSelectedName(firstInSeason.term.name);
    }
  };

  const togglePinTerm = () => {
    const nextPref: SolarTermPreference = isSelectedPinned
      ? { mode: "auto", pinnedTermName: null }
      : { mode: "pinned", pinnedTermName: selectedEntry.term.name };
    setPref(nextPref);
    saveSolarTermPref(nextPref);
  };

  const seasonMeta = SEASONS[selectedEntry.term.season];
  const seasonPlate = LIDIAN_SEASON_PLATES[selectedEntry.term.season];
  const showSeasonPlate = Boolean(seasonPlate) && !failedSeasons[selectedEntry.term.season];
  const termLore = getSolarTermLore(selectedEntry.term.name);
  const termProgressPct = Math.min(100, Math.max(6, Math.round((solarTerm.dayInto / Math.max(1, solarTerm.spanDays)) * 100)));

  return (
    <section className="xy-lidian-terms-section" aria-labelledby="xy-lidian-terms-heading">
      <LidianSectionHead
        id="xy-lidian-terms-heading"
        title="二十四节气 · 七十二候典录"
        lead="依真太阳黄经实算全年交节，观四季物候、传统习俗与时令食养"
        summary={`${currentYear} 年实算交节时刻`}
      />

      {/* 节气进度与下一节气 / 传统节日倒计时横带 */}
      <div className="xy-lidian-countdown-strip" aria-label="节气进度与节日倒计时">
        <div className="xy-lidian-countdown-card is-current">
          <div className="xy-lidian-countdown-top">
            <span className="xy-lidian-countdown-k">
              <Sparkles size={12} aria-hidden="true" />
              <span>当下节气 · {solarTerm.current.name}</span>
            </span>
            <strong className="xy-telemetry-num">
              第 {solarTerm.dayInto} / {solarTerm.spanDays} 日 · {solarTerm.pentad.label}
            </strong>
          </div>
          <div className="xy-lidian-progress-track" aria-hidden="true">
            <div className="xy-lidian-progress-fill" style={{ width: `${termProgressPct}%` }} />
          </div>
        </div>

        {countdowns.nextTerm && (
          <div className="xy-lidian-countdown-card">
            <span className="xy-lidian-countdown-k">
              <Clock size={12} aria-hidden="true" />
              <span>下一节气 · {countdowns.nextTerm.name}</span>
            </span>
            <strong className="xy-telemetry-num">
              {countdowns.nextTerm.daysLeft === 0 ? "今日交节" : `还有 ${countdowns.nextTerm.daysLeft} 天`}
              <span className="xy-lidian-countdown-sub">
                {countdowns.nextTerm.monthDay}{countdowns.nextTerm.detail ? ` ${countdowns.nextTerm.detail}` : ""}
              </span>
            </strong>
          </div>
        )}

        {countdowns.nextFestival && (
          <div className="xy-lidian-countdown-card">
            <span className="xy-lidian-countdown-k">
              <Calendar size={12} aria-hidden="true" />
              <span>近期传统节 · {countdowns.nextFestival.name}</span>
            </span>
            <strong className="xy-telemetry-num">
              {countdowns.nextFestival.daysLeft === 0 ? "就是今日" : `还有 ${countdowns.nextFestival.daysLeft} 天`}
              <span className="xy-lidian-countdown-sub">{countdowns.nextFestival.monthDay}</span>
            </strong>
          </div>
        )}
      </div>

      {/* 四季切换条 */}
      <SegmentedControl<SeasonFilter>
        value={seasonFilter}
        options={seasonOptions}
        onValueChange={handleFilterChange}
        ariaLabel="按四季筛选节气"
        size="sm"
        className="xy-lidian-season-bar"
        buttonClassName="xy-lidian-seg-btn max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
      />

      {/* 主体两栏：左节气阵列，右当选节气详签 */}
      <div className="xy-lidian-terms-grid">
        <div
          className={`xy-lidian-terms-matrix${seasonFilter === "all" ? " is-all" : ""}`}
          role="group"
          aria-label="节气列表"
        >
          {visibleItems.map((entry) => {
            const isSelected = entry.term.name === selectedEntry.term.name;
            const isCurrent = entry.term.name === solarTerm.current.name;
            return (
              <button
                key={entry.term.name}
                type="button"
                aria-pressed={isSelected}
                className={`xy-lidian-term-card${isSelected ? " is-selected" : ""}${isCurrent ? " is-current" : ""}`}
                onClick={() => handleSelectTerm(entry.term.name)}
              >
                <span className="xy-lidian-term-card-top">
                  <span className="xy-telemetry-num text-[11.5px] text-xy-text-muted">
                    {String(entry.term.index + 1).padStart(2, "0")}
                  </span>
                  <SolarTermIcon term={entry.term.name} size={16} tone="season" />
                </span>
                <strong className="xy-lidian-term-name">{entry.term.name}</strong>
                <span className="xy-lidian-term-date xy-telemetry-num">{entry.monthDay}</span>
                <span className="xy-lidian-term-color">
                  {isCurrent ? "当令" : entry.term.traditionalColor}
                </span>
              </button>
            );
          })}
        </div>

        <article ref={folioRef} className="xy-lidian-term-folio" aria-label={`${selectedEntry.term.name}节气详签`}>
          {showSeasonPlate && (
            <figure
              className={`xy-lidian-season-plate ${seasonPlateStyles.seasonPlate}`}
              data-season={selectedEntry.term.season}
            >
              <img
                src={seasonPlate.src}
                alt={seasonPlate.alt}
                width={960}
                height={320}
                loading="lazy"
                decoding="async"
                draggable={false}
                className={seasonPlateStyles.seasonPlateImg}
                onError={() =>
                  setFailedSeasons((prev) => ({
                    ...prev,
                    [selectedEntry.term.season]: true,
                  }))
                }
              />
            </figure>
          )}

          <div className="xy-lidian-term-folio-head">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="xy-seal-badge xy-seal-badge--pill">
                  {seasonMeta.name}
                </span>
                <span className="xy-telemetry-num text-[11px] text-xy-text-muted">
                  {selectedEntry.term.month} · {seasonMeta.direction}方 · {seasonMeta.tone}
                </span>
              </div>
              <h3 className="xy-lidian-term-folio-title inline-flex items-center gap-2">
                <SolarTermIcon term={selectedEntry.term.name} variant="medallion" size={28} tone="season" />
                <span>{selectedEntry.term.name}</span>
                <span className="xy-lidian-term-folio-color">
                  <i style={{ backgroundColor: selectedEntry.term.accent }} aria-hidden="true" />
                  {selectedEntry.term.traditionalColor}
                </span>
              </h3>
              <p className="xy-telemetry-num m-0 text-[12px] text-xy-text-secondary">
                {currentYear} 交节时刻：{selectedEntry.fullText || selectedEntry.monthDay}
                {isSelectedCurrent && !solarTerm.isPinned
                  ? ` · 当令第 ${solarTerm.dayInto}/${solarTerm.spanDays} 日`
                  : ""}
              </p>
            </div>

            <div className="xy-lidian-term-hexagram" aria-label={`十二消息卦 ${selectedEntry.term.hexagram}卦`}>
              <HexagramIcon
                bits={selectedEntry.term.lines.map((line) => (line ? 1 : 0))}
                size={24}
              />
              <span className="font-display text-[11.5px] font-medium text-xy-text">
                {selectedEntry.term.hexagram}卦
              </span>
            </div>
          </div>

          <p className="xy-lidian-term-motto">
            「{selectedEntry.term.motto}」
          </p>

          {/* 七十二候三候卡（古语候名 + 白话物候释义） */}
          <div className="xy-lidian-pentads-grid" aria-label="七十二候三候物候">
            {(["初候", "二候", "三候"] as const).map((label, idx) => {
              const isCurrentPentad = isSelectedCurrent && solarTerm.pentad.order === idx + 1;
              const pentadName = selectedEntry.term.pentads[idx];
              const pentadGloss = getPentadGloss(pentadName);
              return (
                <div
                  key={label}
                  className={`xy-lidian-pentad-item${isCurrentPentad ? " is-active" : ""}`}
                >
                  <span className="xy-lidian-pentad-k">
                    {label}
                    {isCurrentPentad ? " · 当候" : ""}
                  </span>
                  <strong className="xy-lidian-pentad-v">{pentadName}</strong>
                  {pentadGloss && (
                    <span className="xy-lidian-pentad-gloss">{pentadGloss}</span>
                  )}
                </div>
              );
            })}
          </div>

          {/* 传统习俗 · 时令食养 · 起居调护 · 节气诗词 */}
          {termLore && (
            <div className="xy-lidian-term-lore" aria-label={`${selectedEntry.term.name}习俗与养生指南`}>
              <div className="xy-lidian-lore-grid">
                <div className="xy-lidian-lore-item">
                  <span>传统习俗</span>
                  <p>{termLore.customs}</p>
                </div>
                <div className="xy-lidian-lore-item">
                  <span>时令食养</span>
                  <p>{termLore.diet}</p>
                </div>
                <div className="xy-lidian-lore-item">
                  <span>起居调护</span>
                  <p>{termLore.living}</p>
                </div>
              </div>
              <p className="xy-lidian-lore-poem">
                「{termLore.poem}」<span>—— {termLore.poemSource}</span>
              </p>
            </div>
          )}

          <div className="xy-lidian-term-folio-foot">
            <span className="text-[11.5px] text-xy-text-muted">
              {isSelectedPinned
                ? `已锁定「${selectedEntry.term.name}」节气主题色`
                : "可锁定此节气主题色，或查看交节日通书"}
            </span>
            <div className="xy-lidian-term-folio-actions">
              {(onInspectTermDate || onOpenAlmanacDate) && selectedEntry.ymd && (
                <Button
                  variant="outline"
                  size="compact"
                  type="button"
                  className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
                  onClick={() => {
                    if (onInspectTermDate) {
                      onInspectTermDate(selectedEntry.ymd);
                      return;
                    }
                    const parsedHour = Number.parseInt(selectedEntry.timeText.slice(0, 2), 10);
                    const hour = Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : 12;
                    onOpenAlmanacDate?.(selectedEntry.ymd, hour, "huangli");
                  }}
                >
                  <Calendar size={12} aria-hidden="true" />
                  <span>查看交节日通书</span>
                </Button>
              )}
              <Button
                variant={isSelectedPinned ? "outline" : "secondary"}
                size="compact"
                type="button"
                className="max-md:h-(--xy-touch) max-md:min-h-(--xy-touch)"
                onClick={togglePinTerm}
              >
                {isSelectedPinned ? (
                  <>
                    <RotateCcw size={12} aria-hidden="true" />
                    <span>恢复随节气流转</span>
                  </>
                ) : (
                  <>
                    <Pin size={12} aria-hidden="true" />
                    <span>驻留品鉴此节气</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
