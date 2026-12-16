import type { RefObject } from "react";
import { Table as SharedTable } from "@/components/ui/table";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import { TongshuDonggongSection } from "./TongshuDonggongSection";
import type { TongshuSettings } from "../../platform/calendar/tongshuSettings";
import type {
  DonggongDayResult,
  DonggongMonthRow,
  DonggongVerdict,
  LiexiuContext,
  LiexiuDayResult,
  QimenDayResult,
  QimenHourRow,
  TongshuComputed,
  WutuValue,
  XuanKongValue,
} from "./calendarTypes";

const NO_DATA = "暂无数据";

export interface TongshuSchoolPanelsProps {
  y: number;
  m: number;
  ymd: string;
  settings: TongshuSettings;
  tongshu: TongshuComputed;
  donggongVerdict: DonggongVerdict | null;
  donggongMonth: DonggongMonthRow[] | null;
  qimenRows: QimenHourRow[];
  qimenActive: QimenHourRow | null;
  liexiuContext: LiexiuContext | null;
  tongshuDetailsRef: RefObject<HTMLElement | null>;
  onSelectDay: (dayOfMonth: number) => void;
  onSelectDate: (ymd: string) => void;
  onSelectQimenHour: (hourZhi: string) => void;
}

export function TongshuSchoolPanels({
  y,
  m,
  ymd,
  settings,
  tongshu,
  donggongVerdict,
  donggongMonth,
  qimenRows,
  qimenActive,
  liexiuContext,
  tongshuDetailsRef,
  onSelectDay,
  onSelectDate,
  onSelectQimenHour,
}: TongshuSchoolPanelsProps) {
  const donggongValue = settings.school === "donggong" ? (tongshu.value as DonggongDayResult | undefined) : undefined;
  const qimenValue = settings.school === "qimen" ? (tongshu.value as QimenDayResult | undefined) : undefined;
  const liexiuValue = settings.school === "sanyuanliexiu" ? (tongshu.value as LiexiuDayResult | undefined) : undefined;
  const wutuValue = settings.school === "wutu" ? (tongshu.value as WutuValue | undefined) : undefined;
  const xuankongValue = settings.school === "sanyuan" ? (tongshu.value as XuanKongValue | undefined) : undefined;

  return (
    <div className="calendar-tongshu">
      <header className="calendar-tongshu-heading">
        <h4>
          {tongshu.kind} · {ymd}
        </h4>
        {tongshu.school?.note && <p className="calendar-p4-context">{tongshu.school.note}</p>}
      </header>
      {tongshu.error ? (
        <p role="alert" className="calendar-p4-alert">{tongshu.error}</p>
      ) : (
        <>
          {settings.school === "donggong" ? (
            <TongshuDonggongSection
              y={y}
              m={m}
              ymd={ymd}
              eventName={settings.event}
              donggongValue={donggongValue}
              donggongVerdict={donggongVerdict}
              donggongMonth={donggongMonth}
              onSelectDay={onSelectDay}
            />
          ) : null}

          {settings.school === "qimen" ? (
            <>
              <section aria-label="奇门叠数十二时辰" className="calendar-p4-board calendar-tongshu-stage">
                <div className="calendar-p4-board-head">
                  <h5>十二时辰</h5>
                  {qimenActive && <AlmanacDetailButton target={tongshuDetailsRef}>查看时辰详解</AlmanacDetailButton>}
                </div>
                <p className="calendar-tongshu-summary">
                  {qimenValue?.dayGZ}日 · 吉时：{
                    Array.isArray(qimenValue?.bestHours) && qimenValue.bestHours.length
                      ? qimenValue.bestHours.join("、")
                      : "本日无吉时，宜静守"
                  }
                </p>
                <SharedTable density="compact" wrap aria-label="奇门叠数时辰表" className="calendar-qimen-table calendar-clean-table">
                  <thead>
                    <tr>
                      <th className="calendar-col-nowrap">时辰</th>
                      <th className="calendar-col-nowrap">时间</th>
                      <th className="calendar-col-nowrap">叠数</th>
                      <th className="calendar-col-nowrap">吉凶</th>
                      <th>诗曰</th>
                    </tr>
                  </thead>
                  <tbody>
                    {qimenRows.map((row) => (
                      <tr
                        key={row.hourZhi}
                        className={`calendar-clickable-row${row.hourZhi === qimenActive?.hourZhi ? " is-selected-hour" : ""}`}
                        onClick={() => onSelectQimenHour(row.hourZhi)}
                      >
                        <td className="calendar-col-nowrap">
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="calendar-p4-table-select"
                            aria-label={`选择${row.hourZhi}时`}
                            aria-pressed={row.hourZhi === qimenActive?.hourZhi}
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectQimenHour(row.hourZhi);
                            }}
                          >
                            {row.hourZhi}
                          </ShadcnButton>
                        </td>
                        <td className="calendar-col-nowrap xy-telemetry-num">{row.range}</td>
                        <td className="calendar-col-nowrap xy-telemetry-num">{row.sum}</td>
                        <td className={`calendar-col-nowrap font-semibold ${row.jx === "吉" ? "is-good" : "is-bad"}`}>{row.jx}</td>
                        <td>{row.shi || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              </section>
              {qimenActive ? (
                <section className="calendar-p4-day calendar-tongshu-reading" aria-label="奇门叠数时辰详解" ref={tongshuDetailsRef} tabIndex={-1}>
                  <h5>{qimenActive.hourZhi}时 · {qimenActive.range}</h5>
                  <p className="calendar-tongshu-summary">叠数 {qimenActive.sum} · {qimenActive.jx}</p>
                  <dl className="calendar-p4-nongli-facts">
                    <div><dt>诗曰</dt><dd>{qimenActive.shi || "（原书此数无诗）"}</dd></div>
                    <div><dt>释解</dt><dd>{qimenActive.jie || "（原书此数缺解）"}</dd></div>
                    {qimenActive.note ? <div><dt>注记</dt><dd>{qimenActive.note}</dd></div> : null}
                  </dl>
                </section>
              ) : null}
            </>
          ) : null}

          {settings.school === "sanyuanliexiu" ? (
            <>
              <section aria-label="三垣列宿" className="calendar-p4-day calendar-tongshu-reading">
                <h5>天帝加临</h5>
                {(liexiuValue?.hitStars || []).length ? (
                  (liexiuValue?.hitStars || []).map((s) => (
                    <div key={s.name} className="calendar-tongshu-callout is-good">{s.name}值日（{s.hitInfo}）· 制煞解厄百事吉</div>
                  ))
                ) : (
                  <div className="calendar-tongshu-callout is-neutral">
                    本日非天帝加临。
                    {liexiuContext?.nearest ? (
                      <>
                        最近加临：<strong className="xy-telemetry-num">{liexiuContext.nearest.ymd}</strong>（{liexiuContext.nearest.info}，{liexiuContext.nearest.diff === 0 ? "即今日" : liexiuContext.nearest.diff > 0 ? `${liexiuContext.nearest.diff}天后` : `${-liexiuContext.nearest.diff}天前`}）。
                      </>
                    ) : null}
                  </div>
                )}
                <div className="text-xs text-xy-text-secondary">
                  用事类「{settings.liexiuUse}」· 吉曜断语（{(liexiuValue?.stars || []).filter((s) => s[settings.liexiuUse]).length} 曜）
                </div>
                <div className="calendar-tongshu-summary">{y} 年天帝加临日</div>
                {liexiuContext?.points?.length ? (
                  <div className="calendar-p4-points">
                    {liexiuContext.points.map((p) => (
                      <ShadcnButton key={p.ymd} type="button" size="sm" variant="outline" onClick={() => onSelectDate(p.ymd)}>
                        {p.ymd} {p.name}
                      </ShadcnButton>
                    ))}
                  </div>
                ) : NO_DATA}
              </section>
              <section className="calendar-p4-board calendar-tongshu-stage">
                <div className="calendar-p4-board-head"><h5>十六吉曜</h5></div>
                <SharedTable density="compact" wrap aria-label="三垣列宿十六吉曜" className="calendar-clean-table">
                  <thead>
                    <tr>
                      <th className="calendar-col-nowrap">吉曜</th>
                      <th>说明</th>
                      <th>{settings.liexiuUse} 断语</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(liexiuValue?.stars || []).map((s) => (
                      <tr key={s.name}>
                        <td className="calendar-col-nowrap font-medium">{s.name}</td>
                        <td>{s.desc || "—"}</td>
                        <td className={s[settings.liexiuUse] ? "text-xy-gold font-medium" : "text-xy-text-muted"}>
                          {s[settings.liexiuUse] || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              </section>
            </>
          ) : null}

          {settings.school === "wutu" ? (
            <>
              <section aria-label="天元乌兔" className="calendar-p4-day calendar-tongshu-reading">
                <h5>本日值星</h5>
                <p className="calendar-tongshu-summary">
                  {wutuValue?.day?.star || NO_DATA}（{wutuValue?.day?.jx === "good" ? "吉" : wutuValue?.day?.jx === "bad" ? "凶" : "—"}）
                </p>
                <dl className="calendar-p4-nongli-facts">
                  <div><dt>月朔</dt><dd>{wutuValue?.month?.shuoGZ || "—"}日</dd></div>
                  <div><dt>太阳日</dt><dd>{(wutuValue?.month?.sunDays || []).map((x) => x.dayGZ).join("、") || "—"}</dd></div>
                  <div><dt>太阴日</dt><dd>{(wutuValue?.month?.moonDays || []).map((x) => x.dayGZ).join("、") || "—"}</dd></div>
                </dl>
              </section>
              <section className="calendar-p4-board calendar-tongshu-stage">
                <div className="calendar-p4-board-head"><h5>逐日值星</h5></div>
                <SharedTable density="compact" wrap aria-label="乌兔逐日值星" className="calendar-clean-table">
                  <thead>
                    <tr>
                      <th className="calendar-col-nowrap">日</th>
                      <th className="calendar-col-nowrap">干支</th>
                      <th>值星</th>
                      <th className="calendar-col-nowrap">吉凶</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(wutuValue?.month?.rows || []).map((row) => (
                      <tr
                        key={row.ymd}
                        className={`calendar-clickable-row${row.ymd === ymd ? " is-selected-hour" : ""}`}
                        onClick={() => onSelectDate(row.ymd)}
                      >
                        <td className="calendar-col-nowrap">
                          <ShadcnButton
                            type="button"
                            variant="ghost"
                            size="xs"
                            className="calendar-p4-table-select"
                            aria-label={`选择日期 ${row.ymd}`}
                            aria-pressed={row.ymd === ymd}
                            onClick={(event) => {
                              event.stopPropagation();
                              onSelectDate(row.ymd);
                            }}
                          >
                            {row.dayInMonth}
                          </ShadcnButton>
                        </td>
                        <td className="calendar-col-nowrap">{row.dayGZ}</td>
                        <td>{row.star}{row.isSun ? "（太阳·上吉）" : row.isMoon ? "（太阴·次吉）" : ""}</td>
                        <td className={`calendar-col-nowrap font-semibold ${row.jx === "good" ? "is-good" : "is-bad"}`}>
                          {row.jx === "good" ? "吉" : "凶"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              </section>
            </>
          ) : null}

          {settings.school === "sanyuan" ? (
            <>
              <section aria-label="三元玄空日课" className="calendar-p4-day calendar-tongshu-reading">
                <h5>当日日课</h5>
                <dl className="calendar-p4-nongli-facts">
                  <div><dt>主事仙命年：</dt><dd>{settings.mingYear}（六十甲子）</dd></div>
                  <div>
                    <dt>本日四柱</dt>
                    <dd>
                      {xuankongValue?.day?.year?.gz || "—"}年 {xuankongValue?.day?.month?.gz || "—"}月 {xuankongValue?.day?.day?.gz || "—"}日
                      {" "}· 仙命 {xuankongValue?.day?.ming?.gz || "暂无数据"}
                    </dd>
                  </div>
                </dl>
                <p className="calendar-tongshu-summary">
                  上吉时辰：{Array.isArray(xuankongValue?.day?.bestHours) && xuankongValue.day.bestHours.length
                    ? xuankongValue.day.bestHours.join("、")
                    : "本日无上吉时辰"}
                </p>
              </section>
              <section className="calendar-p4-board calendar-tongshu-stage">
                <div className="calendar-p4-board-head"><h5>十二时辰</h5></div>
                <SharedTable density="compact" wrap aria-label="三元玄空十二时辰" className="calendar-clean-table">
                  <thead>
                    <tr>
                      <th className="calendar-col-nowrap">时辰</th>
                      <th className="calendar-col-nowrap">时柱</th>
                      <th className="calendar-col-nowrap">卦运</th>
                      <th className="calendar-col-nowrap">日课吉凶</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(xuankongValue?.day?.rows || []).map((row) => (
                      <tr key={row.hourZhi}>
                        <td className="calendar-col-nowrap">{row.hourZhi}</td>
                        <td className="calendar-col-nowrap">{row.timeGZ || "—"}</td>
                        <td className="calendar-col-nowrap xy-telemetry-num">{row.timeGua ?? "—"}</td>
                        <td className={`calendar-col-nowrap font-semibold ${row.level?.jx === "good" ? "is-good" : row.level?.jx === "bad" ? "is-bad" : ""}`}>
                          {row.level?.name || NO_DATA}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
                <h5 className="mt-2">时辰详断</h5>
                <SharedTable density="compact" wrap aria-label="三元玄空时辰详断" className="calendar-clean-table">
                  <thead>
                    <tr>
                      <th className="calendar-col-nowrap">时辰</th>
                      <th className="calendar-col-nowrap">时柱</th>
                      <th>格局</th>
                      <th className="calendar-col-nowrap">等级</th>
                      <th>日对仙命</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(xuankongValue?.hours || []).map((h) => (
                      <tr key={h.hourZhi}>
                        <td className="calendar-col-nowrap">{h.hourZhi}</td>
                        <td className="calendar-col-nowrap">{h.result?.pillars?.time?.gz || "—"}</td>
                        <td>{h.result?.geju?.name || "—"}</td>
                        <td className={`calendar-col-nowrap font-semibold ${h.result?.level?.jx === "good" ? "is-good" : h.result?.level?.jx === "bad" ? "is-bad" : ""}`}>
                          {h.result?.level?.name || NO_DATA}
                        </td>
                        <td>{h.result?.dayVsMingRel || "暂无数据"}</td>
                      </tr>
                    ))}
                  </tbody>
                </SharedTable>
              </section>
            </>
          ) : null}
        </>
      )}
    </div>
  );
}
