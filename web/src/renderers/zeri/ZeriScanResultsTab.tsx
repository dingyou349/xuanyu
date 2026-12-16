import type { ReactNode } from "react";
import { buildZeriRowExplainLines } from "../../platform/zeri/zeriExplainText.js";
import type { ZeriConditionRegistry, ZeriUiLeaf, ZeriUiNode } from "./zeriRegistries";
import { formatScanDuration, pickStart, type ZeriScanFrozen, type ZeriScanRow } from "./zeriScanHelpers";
import type { ZeriExplainEntry } from "./zeriTypes";
import { ZeriButton } from "./zeriUi";

export interface ZeriScanResultsTabProps {
  compact: boolean;
  step: "hourly" | "daily";
  scanning: boolean;
  progress: { done: number; total: number; hits: number } | null;
  results: ZeriScanRow[] | null;
  truncated: boolean;
  scanErr: string;
  adoptMsg: { ok: boolean; text: string } | null;
  resultsStale: boolean;
  scanEpoch: number;
  expandKey: string;
  explainMap: Record<string, ZeriExplainEntry>;
  frozen: ZeriScanFrozen | null;
  uiTree: ZeriUiNode;
  registry: ZeriConditionRegistry;
  badgeColumns?: Array<{ label: string; pick: (row: ZeriScanRow) => string }>;
  durationOf?: (row: ZeriScanRow) => string;
  rowPreview?: { label: string; render: (row: ZeriScanRow) => ReactNode };
  canAdopt: boolean;
  onCancelScan: () => void;
  onPreviewAt: (moment: string) => void;
  onOpenExplain: (index: number, row: ZeriScanRow) => void;
  onAdoptRow: (row: ZeriScanRow) => void;
}

export function ZeriScanResultsTab({
  compact,
  step,
  scanning,
  progress,
  results,
  truncated,
  scanErr,
  adoptMsg,
  resultsStale,
  scanEpoch,
  expandKey,
  explainMap,
  frozen,
  uiTree,
  registry,
  badgeColumns,
  durationOf,
  rowPreview,
  canAdopt,
  onCancelScan,
  onPreviewAt,
  onOpenExplain,
  onAdoptRow,
}: ZeriScanResultsTabProps) {
  const progressPct = progress && progress.total > 0
    ? Math.max(0, Math.min(100, Math.round((progress.done / progress.total) * 100)))
    : null;

  return (
    <div>
      <div className="zeri-scan-actions">
        {scanning ? <ZeriButton text="取消扫描" danger onClick={onCancelScan} /> : null}
        {!scanning && results ? (
          <span className="zeri-inline-label">
            共 {results.length} 个{step === "daily" ? "日段" : "时段"}
            {truncated ? "（结果已达上限，请缩小搜索范围）" : ""}。
            {compact ? (step === "daily" ? "点击日期查看当日日课" : "点击时刻起盘") : "点击结果可预览"}
          </span>
        ) : null}
      </div>
      {scanning ? (
        <div className="zeri-scan-progress" data-testid="zeri-scan-progress">
          <div className="zeri-scan-progress-meta">
            <span>{progress ? `扫描中 ${progress.done}/${progress.total} 样 · 已命中 ${progress.hits}` : "正在扫描候选时段…"}</span>
            {progressPct !== null ? <span>{progressPct}%</span> : null}
          </div>
          <div
            className="zeri-scan-progress-track"
            role="progressbar"
            aria-label="择日扫描进度"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={progressPct ?? undefined}
          >
            <div
              className={`zeri-scan-progress-fill${progressPct === null ? " is-indeterminate" : ""}`}
              style={progressPct !== null ? { width: `${progressPct}%` } : undefined}
            />
          </div>
        </div>
      ) : null}
      {scanErr ? <div role="alert" className="zeri-alert-text">{scanErr}</div> : null}
      {adoptMsg ? <div role="status" className={`zeri-status-banner ${adoptMsg.ok ? "is-ok" : "is-error"}`}>{adoptMsg.text}</div> : null}
      {resultsStale ? (
        <div className="zeri-status-banner is-stale">
          条件/参数/时间范围已被修改：下方结果对应「上一次找局」——请重新点「找局」。
        </div>
      ) : null}
      {(!results || !results.length) && !scanning ? (
        <div className="zeri-empty-note">
          {step === "daily"
            ? (results ? "时间范围内无满足条件的日子。" : "尚未择吉。")
            : (results ? "时间范围内无满足条件的时辰。" : "尚未找局。")}
        </div>
      ) : null}

      {results && results.length ? (
        <div className="zeri-results-box">
          <div className="zeri-results-head">
            <span className="zeri-col-idx">#</span>
            <span className="zeri-col-time">{step === "daily" ? "起日" : "开始"}</span>
            <span className="zeri-col-time">{step === "daily" ? "止日" : "结束"}</span>
            <span className="zeri-col-duration">{step === "daily" ? "天数" : "时长"}</span>
            {(badgeColumns || []).map((c) => <span key={c.label} className="zeri-col-badge">{c.label}</span>)}
            <span className="zeri-col-explain">详情</span>
            <span className="zeri-col-preview">{rowPreview?.label ?? (step === "daily" ? "日课" : "盘")}</span>
            {canAdopt ? <span className="zeri-col-adopt">采用</span> : null}
          </div>
          {results.map((row, i) => {
            const ck = `${scanEpoch}:${i}`;
            const ex = explainMap[ck] || {};
            return (
              <div key={`${ck}:${row.start}`} className="zeri-result-item">
                <div className="zeri-result-row">
                  <span className="zeri-col-idx">{i + 1}</span>
                  <div className="zeri-col-time">
                    <span className="zeri-col-mobile-label">{step === "daily" ? "起日" : "开始"}</span>
                    <button
                      type="button"
                      title={step === "daily" ? "查看起日日课" : "以时段起始时刻起盘预览"}
                      onClick={() => onPreviewAt(pickStart(row))}
                      className="zeri-cell-btn"
                    >
                      {row.start}
                    </button>
                  </div>
                  <div className="zeri-col-time">
                    <span className="zeri-col-mobile-label">{step === "daily" ? "止日" : "结束"}</span>
                    <button
                      type="button"
                      title={step === "daily" ? "查看止日日课" : "以时段结束时刻起盘预览"}
                      onClick={() => onPreviewAt(String(row.pickEnd || row.end))}
                      className="zeri-cell-btn"
                    >
                      {row.end}
                    </button>
                  </div>
                  <span className="zeri-col-duration">
                    <span className="zeri-col-mobile-label">{step === "daily" ? "天数：" : "时长："}</span>
                    {formatScanDuration(row, durationOf)}
                  </span>
                  {(badgeColumns || []).map((c) => (
                    <span key={c.label} className="zeri-col-badge">
                      <span className="zeri-col-mobile-label">{c.label}：</span>
                      {c.pick(row)}
                    </span>
                  ))}
                  <span className="zeri-col-explain">
                    <ZeriButton text={expandKey === ck ? "收起 ▲" : "详情 ▼"} onClick={() => onOpenExplain(i, row)} />
                  </span>
                  <span className="zeri-col-preview">
                    {rowPreview ? rowPreview.render(row) : (
                      <ZeriButton text={step === "daily" ? "日课" : "盘"} onClick={() => onPreviewAt(pickStart(row))} />
                    )}
                  </span>
                  {canAdopt ? (
                    <span className="zeri-col-adopt">
                      <ZeriButton text="采用" primary onClick={() => onAdoptRow(row)} />
                    </span>
                  ) : null}
                </div>
                {expandKey === ck ? (
                  <div className="zeri-result-explain">
                    <div className="zeri-explain-heading">
                      {step === "daily" ? "按起日判读" : "按区间内的命中时刻判读"}
                    </div>
                    {ex.loading ? <div className="zeri-inline-label">判读中…</div> : null}
                    {ex.err ? <div className="zeri-alert-text">{ex.err}</div> : null}
                    {ex.tree ? (
                      <div>
                        {(buildZeriRowExplainLines(
                          { tree: ex.tree },
                          frozen?.uiTree || uiTree,
                          (leaf: ZeriUiLeaf) => {
                            try { return registry.summary(leaf) || leaf?.type || ""; }
                            catch { return leaf?.type || ""; }
                          },
                          "",
                        ) as string[]).map((line, li) => (
                          <div
                            key={li}
                            className={`zeri-explain-line${line.includes("✓") ? " is-ok" : line.includes("✗") ? " is-fail" : ""}`}
                          >
                            {line}
                          </div>
                        ))}
                      </div>
                    ) : null}
                    {ex.tree === null && !ex.loading && !ex.err ? (
                      <div className="zeri-inline-label">该时刻暂无判读结果</div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
