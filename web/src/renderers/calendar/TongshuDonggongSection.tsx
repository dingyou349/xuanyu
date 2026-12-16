import { Button as ShadcnButton } from "@/components/ui/button";
import { civilJdnOfYmd } from "../../platform/calendar/civilCalendar.js";
import type { DonggongDayResult, DonggongMonthRow, DonggongVerdict } from "./calendarTypes";

const NO_DATA = "暂无数据";
const WEEKDAY_HEADERS = ["日", "一", "二", "三", "四", "五", "六"] as const;

function civilWeekdayIndex(y: number, m: number, d: number): number {
  const jdn = civilJdnOfYmd(y, m, d);
  return ((jdn + 1) % 7 + 7) % 7;
}

export function TongshuDonggongSection({
  y,
  m,
  ymd,
  eventName,
  donggongValue,
  donggongVerdict,
  donggongMonth,
  onSelectDay,
}: {
  y: number;
  m: number;
  ymd: string;
  eventName: string;
  donggongValue?: DonggongDayResult;
  donggongVerdict: DonggongVerdict | null;
  donggongMonth: DonggongMonthRow[] | null;
  onSelectDay: (dayOfMonth: number) => void;
}) {
  const leadingSpacers = donggongMonth?.length ? civilWeekdayIndex(y, m, donggongMonth[0].d) : 0;
  const totalCells = leadingSpacers + (donggongMonth?.length ?? 0);
  const trailingSpacers = totalCells % 7 === 0 ? 0 : 7 - (totalCells % 7);

  return (
    <>
      <section aria-label="董公用事宜忌" className="calendar-p4-day calendar-tongshu-reading">
        <h5>当日宜忌</h5>
        <div
          className="calendar-tongshu-verdict-banner"
          data-tone={
            donggongVerdict?.level === "yi"
              ? "good"
              : !donggongVerdict || donggongVerdict.level === "neutral"
                ? "neutral"
                : "bad"
          }
        >
          {!donggongVerdict ? "用事宜忌暂无数据" : donggongVerdict.level === "yi"
            ? `本日通书宜「${eventName}」（宜 ${(donggongVerdict.hits || []).join("、")}）`
            : donggongVerdict.level === "ji"
              ? `本日通书忌「${eventName}」（忌 ${(donggongVerdict.hits || []).join("、")}）`
              : donggongVerdict.level === "conflict"
                ? `本日通书对「${eventName}」宜忌相冲（命中 ${(donggongVerdict.hits || []).join("、")}）——按凶优先，慎用`
                : `本日通书于「${eventName}」无明确宜忌，参酌董公断语与建除`}
        </div>
        <div className="calendar-tongshu-verdict-callouts">
          <div className={`calendar-tongshu-callout ${donggongValue?.verdict?.level === "good" ? "is-good" : "is-bad"}`}>
            {donggongValue?.verdict?.text || NO_DATA}
          </div>
          {donggongValue?.jinshen?.hit ? (
            <div className="calendar-tongshu-callout is-bad">金神七煞：{donggongValue.jinshen.full} 值日，诸事忌之。</div>
          ) : null}
          {donggongValue?.sanxing ? (
            <div className="calendar-tongshu-callout is-good">三吉星：{donggongValue.sanxing} 值日，最吉。</div>
          ) : null}
          <div className="calendar-tongshu-callout is-neutral">
            三煞方：{donggongValue?.sansha?.dir || "—"}（{(donggongValue?.sansha?.zhi || []).join("")}）忌修造动土
          </div>
        </div>
        <details className="calendar-tongshu-verdict" aria-label="董公断语">
          <summary>董公断语</summary>
          <p>{donggongValue?.text || "暂无数据"}</p>
        </details>
        {(donggongValue?.notes || []).length > 0 && (
          <div className="calendar-tongshu-notes">
            {(donggongValue?.notes || []).map((n, i) => (
              <p key={i} className="calendar-p4-note">{n}</p>
            ))}
          </div>
        )}
      </section>

      {donggongMonth ? (
        <section className="calendar-p4-board calendar-tongshu-stage" aria-label="董公本月逐日">
          <div className="calendar-p4-board-head">
            <h5>本月逐日 · {y} 年 {m} 月</h5>
            <span className="calendar-p4-context">点选任意日期切换右侧断语</span>
          </div>
          <div className="calendar-p4-tongshu-month">
            {WEEKDAY_HEADERS.map((weekday, idx) => (
              <div
                key={weekday}
                aria-hidden="true"
                className={`calendar-p4-week calendar-p4-tongshu-week${idx === 0 || idx === 6 ? " is-weekend" : ""}`}
              >
                {weekday}
              </div>
            ))}
            {Array.from({ length: leadingSpacers }, (_, idx) => (
              <div key={`lead-${idx}`} aria-hidden="true" className="calendar-p4-trow-empty" />
            ))}
            {donggongMonth.map((row) => (
              <ShadcnButton
                variant="ghost"
                size="field"
                motionPreset="none"
                key={row.ymd}
                type="button"
                aria-label={`董公 ${row.ymd}`}
                aria-pressed={row.ymd === ymd}
                className={`calendar-p4-trow h-auto min-h-[72px] w-full flex-col items-start justify-start gap-1 rounded-none border-0 px-2 py-2 text-left text-xs font-normal whitespace-normal ${
                  row.ymd === ymd
                    ? "is-active"
                    : "bg-xy-surface-raised text-xy-text-secondary hover:bg-xy-surface"
                }`}
                onClick={() => onSelectDay(row.d)}
              >
                <span className="calendar-p4-trow-head">
                  <span className="calendar-p4-trow-d">{row.d}</span>
                  <span className="calendar-p4-trow-gz">{row.r.dayGZ}</span>
                </span>
                <span className="calendar-p4-trow-sub">{row.r.jianchu}{row.r.zhi}日</span>
                <span className="calendar-p4-trow-badges">
                  {row.yv?.level === "yi" ? <span className="is-good">宜{eventName}</span> : null}
                  {row.yv?.level === "ji" ? <span className="is-bad">忌{eventName}</span> : null}
                  {row.yv?.level === "conflict" ? <span className="is-bad">{eventName}·相冲</span> : null}
                  {row.r.jinshen?.hit ? <span className="is-bad">金神七煞</span> : null}
                  {row.r.sanxing ? <span className="is-good">{row.r.sanxing}</span> : null}
                </span>
              </ShadcnButton>
            ))}
            {Array.from({ length: trailingSpacers }, (_, idx) => (
              <div key={`trail-${idx}`} aria-hidden="true" className="calendar-p4-trow-empty" />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}
