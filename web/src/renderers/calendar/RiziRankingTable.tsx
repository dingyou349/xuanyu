import type { RefObject } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { Table as SharedTable } from "@/components/ui/table";
import { AlmanacDetailButton } from "./AlmanacDetailButton";
import type { RiziCandidateRow } from "./calendarTypes";

function rowKey(d: RiziCandidateRow): string {
  return d.ymd;
}

export function RiziRankingTable({
  year,
  resultLabel,
  list,
  selectedYmd,
  hasSelected,
  showAll,
  computing,
  error,
  detailPanelRef,
  onSelectYmd,
  onRetry,
}: {
  year: number;
  resultLabel?: string;
  list: RiziCandidateRow[];
  selectedYmd: string | null;
  hasSelected: boolean;
  showAll: boolean;
  computing: boolean;
  error: string;
  detailPanelRef: RefObject<HTMLElement | null>;
  onSelectYmd: (ymd: string) => void;
  onRetry: () => void;
}) {
  return (
    <section className="calendar-p4-board rizi-ranking" aria-label="吉日排行">
      <div className="calendar-p4-board-head">
        <div className="calendar-month-title">
          <h3>个性化吉日榜</h3>
          <p className="calendar-p4-context" aria-live="polite">
            {computing ? "全年扫描中…" : [`${year} 年`, resultLabel, `显示 ${list.length} 个候选日`].filter(Boolean).join(" · ")}
          </p>
        </div>
        {hasSelected && <AlmanacDetailButton target={detailPanelRef} desktop>查看吉日详情</AlmanacDetailButton>}
      </div>
      {error && (
        <p className="calendar-p4-alert" role="alert">
          {error}{" "}
          <ShadcnButton size="sm" variant="outline" type="button" onClick={onRetry}>
            重试
          </ShadcnButton>
        </p>
      )}
      <SharedTable
        density="compact"
        stickyHeader
        wrap
        containerProps={{ className: showAll ? "rizi-ranking-scroll rizi-ranking-full" : "rizi-ranking-scroll" }}
        className="xuanyu-pd-pixel-table rizi-ranking-table"
        data-testid="rizi-ranking"
        aria-label="个性化吉日榜"
      >
        <thead>
          <tr>
            <th scope="col" className="calendar-col-nowrap">名次</th>
            <th scope="col" className="calendar-col-nowrap">日期</th>
            <th className="calendar-col-nowrap">星期</th>
            <th className="calendar-col-nowrap">农历</th>
            <th className="calendar-col-nowrap">干支</th>
            <th className="calendar-col-nowrap">建除</th>
            <th className="calendar-col-nowrap">黄黑道</th>
            <th className="calendar-col-nowrap">通书分</th>
            <th scope="col" className="calendar-col-nowrap">综分</th>
          </tr>
        </thead>
        <tbody>
          {list.map((d, i) => (
            <tr
              key={rowKey(d)}
              data-testid={`rizi-row-${d.ymd}`}
              aria-selected={d.ymd === selectedYmd}
              className="rizi-ranking-row"
              onClick={() => onSelectYmd(d.ymd)}
            >
              <td className="calendar-col-nowrap">
                <span className={`rizi-rank-badge xy-telemetry-num${i < 3 ? " is-top" : ""}`}>{i + 1}</span>
              </td>
              <td className="rizi-ranking-date-cell">
                <ShadcnButton
                  size="sm"
                  variant="ghost"
                  motionPreset="none"
                  type="button"
                  className="rizi-ranking-date h-auto min-h-0 w-full flex-col items-start justify-start gap-0.5 px-0 py-0.5 text-left whitespace-normal md:whitespace-nowrap"
                  aria-label={`选择吉日 ${d.ymd}`}
                  aria-pressed={d.ymd === selectedYmd}
                  onClick={(event) => {
                    event.stopPropagation();
                    onSelectYmd(d.ymd);
                  }}
                >
                  {d.ymd}
                  <span className="calendar-ranking-mobile">星期{d.week} · {d.lunar} · {d.ganzhi}</span>
                  <span className="calendar-ranking-mobile">{d.jianchu} · {d.huangdao} · 通书 {d.tongshuScore} 分</span>
                </ShadcnButton>
              </td>
              <td className="calendar-col-nowrap">{d.week}</td>
              <td className="calendar-col-nowrap">{d.lunar}</td>
              <td className="calendar-col-nowrap">{d.ganzhi}</td>
              <td className="calendar-col-nowrap">{d.jianchu}</td>
              <td className="calendar-col-nowrap">{d.huangdao}</td>
              <td className="calendar-col-nowrap xy-telemetry-num">{d.tongshuScore}</td>
              <td className="calendar-col-nowrap">
                <span className={`calendar-score-pill xy-telemetry-num ${d.score >= 10 ? "is-good" : "is-neutral"}`}>
                  {d.score}分
                </span>
              </td>
            </tr>
          ))}
          {list.length === 0 && (
            <tr>
              <td colSpan={9} className="xuanyu-huangli-muted">
                {computing ? "全年扫描中…" : "该年份/事项没有可用的候选日"}
              </td>
            </tr>
          )}
        </tbody>
      </SharedTable>
    </section>
  );
}
