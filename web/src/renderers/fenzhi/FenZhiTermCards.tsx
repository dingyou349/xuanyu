import { ArrowUpRight, Compass, Globe, Orbit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { SolarTermIcon } from "@/components/shared/EasternSymbolIcon";
import { cn } from "@/design/cn";
import type { SolarTermItem } from "./fenZhiEngine";
import { FENZHI_CARDINAL_META, getSolarTermRichMeta, type FenzhiSeasonFilter } from "./fenzhiPlainCopy";

export const EQUINOX_SOLSTICE_TERMS = ["春分", "夏至", "秋分", "冬至"];

export interface FenZhiCardinalHeroProps {
  rows: SolarTermItem[];
  selectedTerm: string;
  onSelectTerm: (term: string) => void;
  onOpenView: (term: string, view: "星盘" | "宿盘" | "3D盘") => void;
}

export function FenZhiCardinalHero({
  rows,
  selectedTerm,
  onSelectTerm,
  onOpenView,
}: FenZhiCardinalHeroProps) {
  const rowByName = new Map(rows.map((item) => [item.jieqi, item]));

  return (
    <section className="fenzhi-cardinal-strip" aria-label="岁时二分二至核心入宫">
      {EQUINOX_SOLSTICE_TERMS.map((termName) => {
        const row = rowByName.get(termName);
        const info = FENZHI_CARDINAL_META[termName];
        const rich = getSolarTermRichMeta(termName);
        const isSelected = selectedTerm === termName;

        return (
          <article
            key={termName}
            className={cn("fenzhi-cardinal-card", isSelected && "is-selected")}
            data-selected={isSelected ? "true" : undefined}
            onClick={() => onSelectTerm(termName)}
          >
            <div className="fenzhi-cardinal-top">
              <div className="fenzhi-cardinal-title-group">
                <strong className="fenzhi-cardinal-title inline-flex items-center gap-1.5">
                  <SolarTermIcon term={termName} size={19} tone="season" />
                  <span>{termName}</span>
                </strong>
                <span className="fenzhi-cardinal-role">{info.roleTitle}</span>
              </div>
              <span className="fenzhi-cardinal-lon xy-telemetry-num">{info.longitude}°</span>
            </div>

            <div className="fenzhi-cardinal-meta">
              <time className="fenzhi-cardinal-time xy-telemetry-num">
                {row ? row.time : "待实算交节时刻"}
              </time>
              {row ? (
                <div className="fenzhi-cardinal-pillars">
                  <span>{row.yearGanZhi}</span>
                  <span>{row.monthGanZhi}</span>
                  <span>{row.dayGanZhi}</span>
                  <span>{row.hourGanZhi}</span>
                </div>
              ) : (
                <div className="fenzhi-cardinal-pillars is-empty">
                  <span>{rich.def ? `${rich.def.month} · ${rich.def.hexagram}卦` : "等待年表"}</span>
                </div>
              )}
            </div>

            <div
              className="fenzhi-cardinal-actions"
              onClick={(event) => event.stopPropagation()}
            >
              <Button
                type="button"
                size="xs"
                variant={isSelected ? "default" : "outline"}
                aria-label={`查看${termName}交节星盘`}
                onClick={() => onOpenView(termName, "星盘")}
              >
                <Compass size={12} aria-hidden="true" />
                <span>星盘</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                aria-label={`查看${termName}交节宿盘`}
                onClick={() => onOpenView(termName, "宿盘")}
              >
                <Orbit size={12} aria-hidden="true" />
                <span>宿盘</span>
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                aria-label={`查看${termName}三维天球`}
                onClick={() => onOpenView(termName, "3D盘")}
              >
                <Globe size={12} aria-hidden="true" />
                <span>3D</span>
              </Button>
            </div>
          </article>
        );
      })}
    </section>
  );
}

export interface FenZhiTermCardsProps {
  rows: SolarTermItem[];
  onOpen: (term: string) => void;
  selectedTerm?: string;
  currentRealTerm?: string | null;
  seasonFilter?: FenzhiSeasonFilter;
  onSelectTerm?: (term: string) => void;
}

export function FenZhiTermCards({
  rows,
  onOpen,
  selectedTerm,
  currentRealTerm,
  seasonFilter = "all",
  onSelectTerm,
}: FenZhiTermCardsProps) {
  const filteredRows = rows.filter((term) => {
    if (seasonFilter === "all") return true;
    if (seasonFilter === "cardinal") return EQUINOX_SOLSTICE_TERMS.includes(term.jieqi);
    const rich = getSolarTermRichMeta(term.jieqi);
    return rich.def?.season === seasonFilter;
  });

  return (
    <div
      className="fenzhi-overview-grid"
      role="region"
      aria-label="二十四节气交节时刻与四柱纳音"
    >
      {filteredRows.map((term) => {
        const isCardinal = EQUINOX_SOLSTICE_TERMS.includes(term.jieqi);
        const isSelected = selectedTerm === term.jieqi;
        const isCurrent = currentRealTerm === term.jieqi;
        const rich = getSolarTermRichMeta(term.jieqi);
        const pillars = [
          ["年", term.yearGanZhi, term.yearNaYin],
          ["月", term.monthGanZhi, term.monthNaYin],
          ["日", term.dayGanZhi, term.dayNaYin],
          ["时", term.hourGanZhi, term.hourNaYin],
        ];

        return (
          <Card
            key={term.jieqi}
            as="article"
            size="sm"
            variant="default"
            data-selected={isSelected ? "true" : undefined}
            data-term={term.jieqi}
            className={cn(
              "fenzhi-term-card relative min-w-0 gap-2 py-2.5",
              isCardinal && "fenzhi-season-card",
              isSelected && "is-selected",
              isCurrent && "is-current",
            )}
            onClick={() => onSelectTerm?.(term.jieqi)}
          >
            <CardHeader className="flex items-center justify-between gap-1 px-2.5 sm:px-3">
              <div className="fenzhi-term-head-left">
                <SolarTermIcon term={term.jieqi} size={16} tone="season" />
                <h4
                  className={cn(
                    "m-0 font-display text-base font-semibold leading-tight",
                    (isCardinal || isSelected) && "text-xy-accent",
                  )}
                >
                  {term.jieqi}
                </h4>
                {isCardinal && <span className="fenzhi-term-cardinal-tag">分至</span>}
                {isCurrent && <span className="fenzhi-term-current-tag">当令</span>}
              </div>
              <div
                className="flex shrink-0 items-center gap-1"
                onClick={(event) => event.stopPropagation()}
              >
                <span
                  className="text-xs tabular-nums text-xy-text-secondary xy-telemetry-num"
                  aria-label={`太阳黄经 ${term.solarLongitude} 度`}
                >
                  {term.solarLongitude}°
                </span>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  aria-label={`打开${term.jieqi}星盘`}
                  title={`排${term.jieqi}交节星盘`}
                  className="fenzhi-season-link text-xy-accent"
                  onClick={() => onOpen(term.jieqi)}
                >
                  <ArrowUpRight aria-hidden="true" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="grid gap-2 px-2.5 sm:px-3">
              <div className="fenzhi-term-time-row">
                <time className="term-card-time font-mono text-[length:var(--xy-text-xs)] leading-snug tabular-nums text-xy-text-secondary">
                  {term.time}
                </time>
                {rich.def && (
                  <span className="fenzhi-term-hexagram-tag">{rich.def.hexagram}卦</span>
                )}
              </div>
              <dl className="m-0 grid grid-cols-4 gap-0.5 border-t border-xy-border pt-2 text-center">
                {pillars.map(([label, ganzi, naying]) => (
                  <div key={label} className="pillar-col grid min-w-0 gap-0.5">
                    <dt className="text-[length:var(--xy-text-xs)] text-xy-text-secondary">
                      {label}
                    </dt>
                    <dd className="m-0 grid gap-0.5">
                      <span className="pillar-gz font-semibold">{ganzi}</span>
                      <span className="pillar-ny text-[0.6875rem] leading-tight text-xy-text-secondary">
                        {naying}
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
