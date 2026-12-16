import type { RefObject } from "react";
import { AlmanacYiJiBlock } from "../../components/almanac";
import { RIZI_ROLE_LABEL, type AlmanacDay, type RiziCandidateRow } from "./calendarTypes";

export function RiziDetailCard({
  selected,
  day,
  detailRef,
}: {
  selected: RiziCandidateRow | null;
  day: Partial<AlmanacDay> | null;
  detailRef: RefObject<HTMLElement | null>;
}) {
  return (
    <section data-testid="rizi-detail" className="calendar-p4-day rizi-detail" aria-label="吉日详情" ref={detailRef} tabIndex={-1}>
      {!selected ? (
        <div className="xuanyu-huangli-muted">选择吉日查看理由与完整日课</div>
      ) : (
        <>
          <header className="rizi-detail-hero">
            <div className="calendar-month-title">
              <p className="calendar-p4-context xy-telemetry-num">{selected.ymd} · 星期{selected.week}</p>
              <h3>{selected.lunar} · {selected.ganzhi}日</h3>
            </div>
            <div className="rizi-score-strip xy-telemetry-num">
              <span className="rizi-score-chip is-total">综分 {selected.score}</span>
              <span className="rizi-score-chip">通书 {selected.tongshuScore}</span>
              <span className="rizi-score-chip">
                命主 {selected.score - selected.tongshuScore >= 0 ? `+${selected.score - selected.tongshuScore}` : selected.score - selected.tongshuScore}
              </span>
            </div>
          </header>
          <div className="rizi-detail-block">
            <div className="calendar-p4-section-title">通书评语</div>
            <div className="calendar-reason-pills">
              {(selected.tongshuReasons || []).map((r, i) => (
                <span key={i} className="rizi-reason" data-tone={r.t}>{r.text}</span>
              ))}
            </div>
          </div>
          {(selected.perPerson || []).map((pp, i) => (
            <div key={i} className="rizi-detail-block">
              <div className="rizi-person-score-head">
                <span className="calendar-p4-section-title m-0">
                  {RIZI_ROLE_LABEL[pp.role] || pp.role}{pp.name ? `（${pp.name}）` : ""} · 属{pp.shengxiao}
                </span>
                <span className="calendar-score-pill xy-telemetry-num is-neutral">得分 {pp.score}</span>
              </div>
              <div className="calendar-reason-pills">
                {(pp.reasons || []).length
                  ? (pp.reasons || []).map((r, j) => (
                      <span key={j} className="rizi-reason" data-tone={r.t}>{r.text}</span>
                    ))
                  : <span className="xuanyu-huangli-muted">本命平和 · 无冲无扶</span>}
              </div>
            </div>
          ))}
          {day && (
            <div className="rizi-detail-block">
              <div className="calendar-p4-section-title">完整老黄历日课</div>
              <p className="calendar-p4-context">
                建除 {day.jianchu?.name}（{day.jianchu?.jx === "good" ? "吉" : day.jianchu?.jx === "bad" ? "凶" : "平"}）· 黄黑道 {day.huanghei?.dao}·{day.huanghei?.shen} · 二十八宿 {day.xiu?.name}（{day.xiu?.luck}）· 冲{day.chong?.desc || "暂无数据"} 煞{day.chong?.sha || "暂无数据"}
              </p>
              <AlmanacYiJiBlock
                limit={8}
                rows={[
                  { kind: "good", badge: "宜", items: day.yi, emptyText: "无" },
                  { kind: "bad", badge: "忌", items: day.ji, emptyText: "无" },
                  { kind: "good", badge: "吉神", items: day.jishen, emptyText: "无" },
                  { kind: "bad", badge: "凶煞", items: day.xiongsha, emptyText: "无" },
                ]}
              />
            </div>
          )}
        </>
      )}
    </section>
  );
}
