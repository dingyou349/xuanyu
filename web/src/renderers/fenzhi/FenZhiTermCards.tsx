import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/design/cn";
import type { SolarTermItem } from "../fenZhiEngine";

export const EQUINOX_SOLSTICE_TERMS = ["春分", "夏至", "秋分", "冬至"];

export function FenZhiTermCards({ rows, onOpen }: { rows: SolarTermItem[]; onOpen: (term: string) => void }) {
  return <div className="fenzhi-overview-grid" role="region" aria-label="二十四节气交节时刻与四柱纳音">
    {rows.map(term => {
      const openable = EQUINOX_SOLSTICE_TERMS.includes(term.jieqi);
      const pillars = [
        ["年", term.yearGanZhi, term.yearNaYin], ["月", term.monthGanZhi, term.monthNaYin],
        ["日", term.dayGanZhi, term.dayNaYin], ["时", term.hourGanZhi, term.hourNaYin],
      ];
      return <Card key={term.jieqi} as="article" size="sm" variant="default"
        className={cn("relative min-w-0 gap-2 py-2.5", openable && "fenzhi-season-card border-xy-accent/40")}>
        <CardHeader className="flex items-center justify-between gap-1 px-2.5 sm:px-3">
          <h4 className={cn("m-0 font-display text-base font-semibold leading-tight", openable && "text-xy-accent")}>{term.jieqi}</h4>
          <div className="flex shrink-0 items-center gap-1">
            <span className="text-xs tabular-nums text-xy-text-secondary" aria-label={`太阳黄经 ${term.solarLongitude} 度`}>{term.solarLongitude}°</span>
            {openable && <Button type="button" size="icon-xs" variant="ghost" aria-label={`打开${term.jieqi}星盘`}
              className="fenzhi-season-link text-xy-accent after:absolute after:inset-0" onClick={() => onOpen(term.jieqi)}><ArrowUpRight aria-hidden="true" /></Button>}
          </div>
        </CardHeader>
        <CardContent className="grid gap-2 px-2.5 sm:px-3">
          <time className="term-card-time font-mono text-[length:var(--xy-text-caption)] leading-snug tabular-nums text-xy-text-secondary">{term.time}</time>
          <dl className="m-0 grid grid-cols-4 gap-0.5 border-t border-xy-border pt-2 text-center">
            {pillars.map(([label, ganzi, naying]) => <div key={label} className="pillar-col grid min-w-0 gap-0.5">
              <dt className="text-[length:var(--xy-text-caption)] text-xy-text-secondary">{label}</dt>
              <dd className="m-0 grid gap-0.5">
                <span className="pillar-gz font-semibold">{ganzi}</span>
                <span className="pillar-ny text-[0.6875rem] leading-tight text-xy-text-secondary">{naying}</span>
              </dd>
            </div>)}
          </dl>
        </CardContent>
      </Card>;
    })}
  </div>;
}
