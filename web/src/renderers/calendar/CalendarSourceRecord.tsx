import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import type { Chart } from "../../types";
import { literal, object, type RecordData } from "../../utils/resultValue";
import { LazyData } from "../../components/result/DataView";

const array = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);

/**
 * 历表原始记录抽屉（默认折叠）：收纳儒略日、年纳音、起运岁与原始月历明细，
 * 避免在每个黄历视图下方直接铺出原始数据表。
 */
export function CalendarSourceRecord({ chart, result }: { chart: Chart; result: RecordData }) {
  const prev = array(result.prevDays);
  const days = array(result.days);
  const first = object(days[0]);
  const backendFacts: Array<[string, string]> = [];
  const pushFact = (label: string, value: unknown) => {
    const text = literal(value);
    if (text && text !== "未提供") backendFacts.push([label, text]);
  };
  pushFact("年纳音", result.yearNaying ?? first.yearNaying);
  pushFact("儒略日", first.jdn ?? result.jdn);
  pushFact("起运岁", object(result.direct).directAge);
  if (!days.length && !backendFacts.length) return null;

  const sourceDate = String(chart.params?.date || "未提供");
  const params = object(chart.params);
  const era = Number(params.ad ?? object(params.options).ad);
  const dateLabel = era < 0 && !sourceDate.startsWith("-") ? `公元前 ${sourceDate}` : sourceDate;
  const firstWeekDays = Number.isInteger(first.dayOfWeek) && Number(first.dayOfWeek) >= 0 && Number(first.dayOfWeek) <= 6
    ? prev.slice(0, Number(first.dayOfWeek)).reverse()
    : [];

  return (
    <section className="calendar-source-record mt-3" aria-label="历表原始记录">
      <Collapsible defaultOpen={false}>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="group min-h-11 sm:min-h-9 gap-2 text-xs font-medium text-xy-text-secondary"
            />
          }
        >
          <span>查看历表原始记录</span>
          <span className="text-xy-text-muted tabular-nums">（{dateLabel}）</span>
          <ChevronDown
            className="size-3.5 shrink-0 transition-transform duration-200 group-aria-expanded:rotate-180 motion-reduce:transition-none"
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsibleContent
          keepMounted
          className="mt-2 rounded-lg border border-xy-hairline bg-xy-surface p-3"
        >
          {backendFacts.length > 0 && (
            <p className="meta" role="note" data-testid="calendar-backend-facts">
              {backendFacts.map(([label, value]) => <span key={label}>{label}：{value}　</span>)}
            </p>
          )}
          {days.length > 0 && (
            <div className="table-scroll">
              <div role="grid" aria-label="原始月历" className="calendar-grid">
                {["日", "一", "二", "三", "四", "五", "六"].map((day) => <div role="columnheader" key={day}>{day}</div>)}
                {firstWeekDays.map((value, index) => {
                  const day = object(value);
                  return <div role="gridcell" className="calendar-muted" key={`prev-${index}`}>{literal(day.date).slice(-2)}</div>;
                })}
                {days.map((value, index) => {
                  const day = object(value);
                  return (
                    <article key={index} role="gridcell" aria-label={literal(day.date)}>
                      <strong>{literal(day.date).slice(-2)}</strong>
                      <span>{literal(day.day)}</span>
                      <small>{literal(day.dayGanZi)}</small>
                      {day.jieqi ? <small>{literal(day.jieqi)}</small> : null}
                    </article>
                  );
                })}
              </div>
            </div>
          )}
          <LazyData title="月历明细" value={{ prevDays: prev, days }} />
        </CollapsibleContent>
      </Collapsible>
    </section>
  );
}
