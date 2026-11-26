import { Table } from "@/components/ui/table";
import type { ReactNode, Ref } from "react";
import type { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import "./calendar-p4.css";

type AlmanacDay = ReturnType<typeof buildHuangliDay>;
type AlmanacHour = {
  ganzhi: string;
  range: string;
  tianshen: string;
  luck: string;
  yi?: string[];
  ji?: string[];
  chong: string;
  sha: string;
};

function DayChips({ items, tone }: { items: string[] | undefined; tone: "good" | "bad" }) {
  if (!Array.isArray(items) || !items.length) return <span className="text-xy-text-muted">—</span>;
  return <span>{items.map(item => <span key={item} className="calendar-p4-day-chip" data-tone={tone}>{item}</span>)}</span>;
}

export function AlmanacDaySummary({ day, ref, children }: {
  day: AlmanacDay;
  ref?: Ref<HTMLElement>;
  children?: ReactNode;
}) {
  const { lunar } = day;
  return (
    <section className="calendar-p4-day" aria-label="当日日课" ref={ref} tabIndex={ref ? -1 : undefined}>
      <div className="calendar-p4-day-head">
        <strong>{day.solar.ymd} · 星期{day.solar.week}</strong>
        <span>{lunar.text}（{lunar.yearGZ}年 {lunar.monthGZ}月 {lunar.dayGZ}日 · 属{lunar.shengxiao}）</span>
        {lunar.jieqi ? <span className="is-jieqi">{lunar.jieqi} {lunar.jieqiTime}</span> : null}
        {day.solar.festivals?.length ? <span className="is-festival">{day.solar.festivals.join("、")}</span> : null}
      </div>
      <div className="calendar-p4-chips">
        <span>建除 <strong>{day.jianchu?.name}</strong>（{day.jianchu?.jx === "good" ? "吉" : "凶"}）</span>
        <span>{day.huanghei?.dao} · {day.huanghei?.shen}（{day.huanghei?.jx === "good" ? "吉" : "凶"}）</span>
        <span>星宿 {day.xiu?.name}宿（{day.xiu?.xiang} · {day.xiu?.luck}）</span>
        <span>六曜 {day.liuyao} · 月相 {day.yuexiang || "—"} · 九星 {day.nineStar?.name || "未取数"}</span>
        <span>冲{day.chong?.desc} 煞{day.chong?.sha}</span>
        {day.tianshen?.name ? <span>值神 {day.tianshen.name}（{day.tianshen.type}·{day.tianshen.luck}）</span> : null}
      </div>
      <section aria-label="宜忌" className="calendar-p4-section">
        <div className="calendar-p4-section-title">宜忌</div>
        <div className="calendar-yiji">
          <div><strong className="text-xy-success">宜</strong> <DayChips items={day.yi} tone="good" /></div>
          <div><strong className="text-xy-danger">忌</strong> <DayChips items={day.ji} tone="bad" /></div>
        </div>
      </section>
      <section aria-label="神煞方位" className="calendar-p4-section">
        <div className="calendar-p4-section-title">神煞方位</div>
        {day.pengzu && <div>彭祖百忌：{day.pengzu.gan}；{day.pengzu.zhi}</div>}
        <div>胎神：{day.tai || "—"}</div>
        <div>日禄：{day.lu || "—"} · 纳音：{day.nayin || "—"}</div>
        <div>喜神 {day.positions?.xi} · 福神 {day.positions?.fu} · 财神 {day.positions?.cai}</div>
        <div>阳贵 {day.positions?.yangGui} · 阴贵 {day.positions?.yinGui}</div>
        {day.hou ? <div>物候：{day.hou}</div> : null}
        {children}
      </section>
    </section>
  );
}

export function AlmanacDayGods({ day }: { day: AlmanacDay }) {
  return (
    <section aria-label="吉神凶煞" className="calendar-p4-section calendar-day-gods">
      <div className="calendar-p4-section-title">吉神凶煞</div>
      <div><strong className="text-xy-success">吉神</strong> <DayChips items={day.jishen} tone="good" /></div>
      <div><strong className="text-xy-danger">凶煞</strong> <DayChips items={day.xiongsha} tone="bad" /></div>
      {day.yearGods && <p className="calendar-p4-note">
        年神：太岁 {day.yearGods.yearGanZhi}（{day.yearGods.taisui?.dir}）· 岁破 {day.yearGods.suipo?.zhi}（{day.yearGods.suipo?.dir}）· 三煞 {day.yearGods.sansha?.ju || ""}
      </p>}
    </section>
  );
}

export function AlmanacDayHours({ day, ref, children }: {
  day: AlmanacDay;
  ref?: Ref<HTMLElement>;
  children?: ReactNode;
}) {
  return (
    <section className="calendar-p4-side" aria-label="时辰吉凶" ref={ref} tabIndex={ref ? -1 : undefined}>
      <h4 className="calendar-p4-section-title">时辰吉凶</h4>
      <Table density="compact" stickyHeader stickyFirstColumn wrap
        containerProps={{ className: "desktop-table-container calendar-p4-hours" }}
        className="horosa-pd-pixel-table" aria-label="时辰吉凶">
        <thead><tr><th>时辰</th><th>时间</th><th>天神</th><th>吉凶</th><th>宜</th><th>忌</th><th>冲煞</th></tr></thead>
        <tbody>{(day.times || []).map((time: AlmanacHour) => (
          <tr key={time.ganzhi}>
            <th>{time.ganzhi}</th>
            <td>{time.range}</td>
            <td>{time.tianshen}</td>
            <td className={time.luck === "吉" ? "text-xy-success" : "text-xy-danger"}>{time.luck}</td>
            <td>{(time.yi || []).join("、") || "—"}</td>
            <td>{(time.ji || []).join("、") || "—"}</td>
            <td>冲{time.chong} 煞{time.sha}</td>
          </tr>
        ))}</tbody>
      </Table>
      {children}
    </section>
  );
}
