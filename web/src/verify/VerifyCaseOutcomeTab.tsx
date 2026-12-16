import React, { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ClipboardCheck, ShieldAlert } from "lucide-react";
import { CaseVerdictModal } from "../archive/CaseVerdictModal";
import { ARCHIVE_CHANGED_EVENT } from "../archive/archiveRevision";
import { OUTCOME_LABEL, OUTCOME_STATUS, type OutcomeStatus } from "../archive/caseOutcome";
import { archiveRepository } from "../archive/repository";
import type { ArchiveSummary } from "../archive/types";
import { Badge } from "../components/ui/badge";
import { Button } from "../components/ui/button";
import { SegmentedControl } from "../components/ui/segmented-control";
import { Table } from "../components/ui/table";
import { computeCaseOutcomeDashboard, type HitRateBucket } from "./caseOutcomeStats";

function fmtRate(rate: number | null, ci: { lo: number; hi: number } | null): string {
  if (rate === null) return "—";
  const pct = `${(rate * 100).toFixed(1)}%`;
  if (!ci) return pct;
  return `${pct} (${(ci.lo * 100).toFixed(1)}–${(ci.hi * 100).toFixed(1)}%)`;
}

function BreakdownTable({ title, buckets }: { title: string; buckets: readonly HitRateBucket[] }) {
  if (buckets.length === 0) return null;
  return (
    <div className="xy-verify-card">
      <h3 className="mb-2.5 mt-0 font-serif text-sm font-semibold text-xy-text">{title}</h3>
      <Table density="compact" containerProps={{ className: "xy-verify-table-wrap" }} className="xy-verify-table">
          <thead>
            <tr>
              <th>分组</th>
              <th>总数</th>
              <th>计入统计</th>
              <th>应验 / 部分 / 不应验</th>
              <th>严格应验率（95% 精确 CI）</th>
              <th>含部分应验（95% 精确 CI）</th>
              <th>待回访 / 排除</th>
            </tr>
          </thead>
          <tbody className="xy-telemetry-num">
            {buckets.map((b) => (
              <tr key={b.key}>
                <td className="font-sans font-semibold text-xy-text">{b.label}</td>
                <td>{b.totalCases}</td>
                <td><strong>{b.counted}</strong></td>
                <td>{b.hit} / {b.partial} / {b.miss}</td>
                <td>{fmtRate(b.strictRate, b.strictCi95)}</td>
                <td>{fmtRate(b.inclusiveRate, b.inclusiveCi95)}</td>
                <td className="text-xy-text-muted">{b.pending} / {b.excluded}</td>
              </tr>
            ))}
          </tbody>
      </Table>
    </div>
  );
}

export function VerifyCaseOutcomeTab() {
  const [records, setRecords] = useState<ArchiveSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<"all" | OutcomeStatus>("all");
  const [activeRecord, setActiveRecord] = useState<ArchiveSummary | null>(null);
  const [saving, setSaving] = useState(false);

  const loadCases = async () => {
    setLoading(true);
    try {
      const list = await archiveRepository.listLocal({ recordType: "case" });
      setRecords(list);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCases();
    const handler = () => { void loadCases(); };
    window.addEventListener(ARCHIVE_CHANGED_EVENT, handler);
    return () => window.removeEventListener(ARCHIVE_CHANGED_EVENT, handler);
  }, []);

  const dashboard = useMemo(() => computeCaseOutcomeDashboard(records), [records]);

  const visibleRows = useMemo(() => {
    if (statusFilter === "all") return dashboard.rows;
    return dashboard.rows.filter((r) => r.status === statusFilter);
  }, [dashboard.rows, statusFilter]);

  const handleSaveVerdict = async (recordId: string, nextMemos: Record<string, string>) => {
    setSaving(true);
    try {
      await archiveRepository.updateLocal(recordId, { memos: nextMemos });
      await loadCases();
      setActiveRecord(null);
    } finally {
      setSaving(false);
    }
  };

  const { overall } = dashboard;

  return (
    <div data-testid="verify-case-outcome-tab" className="flex flex-col gap-4">
      <div className="xy-verify-banner">
        <div className="flex items-start gap-2">
          <ClipboardCheck className="mt-0.5 size-4 shrink-0 text-xy-accent" />
          <span>
            <strong>先断后验统计口径：</strong>仅将「先写断语 → 后回填结果、未事后改断语/起课、非副本」的事盘计入应验率，区间采用精确 Clopper–Pearson 95% 置信区间。
          </span>
        </div>
        <Button size="xs" variant="outline" onClick={() => void loadCases()}>刷新事盘统计</Button>
      </div>

      {/* KPI Summary Cards */}
      <div className="xy-verify-kpi-grid">
        <div className="xy-verify-kpi">
          <div className="xy-verify-kpi-label">全部事盘</div>
          <div className="xy-verify-kpi-val">{overall.totalCases}</div>
          <div className="xy-verify-kpi-sub">待回访 {overall.pending} · 无法判定 {overall.undecidable}</div>
        </div>
        <div className="xy-verify-kpi">
          <div className="xy-verify-kpi-label">有效计入（先断后验）</div>
          <div className="xy-verify-kpi-val">{overall.counted}</div>
          <div className="xy-verify-kpi-sub">应验 {overall.hit} · 部分 {overall.partial} · 不应验 {overall.miss}</div>
        </div>
        <div className="xy-verify-kpi">
          <div className="xy-verify-kpi-label">严格应验率（仅应验）</div>
          <div className="xy-verify-kpi-val">
            {overall.strictRate !== null ? `${(overall.strictRate * 100).toFixed(1)}%` : "—"}
          </div>
          <div className="xy-verify-kpi-sub">
            {overall.strictCi95
              ? `95% CI ${(overall.strictCi95.lo * 100).toFixed(1)}%–${(overall.strictCi95.hi * 100).toFixed(1)}%`
              : "尚无有效回访样本"}
          </div>
        </div>
        <div className="xy-verify-kpi">
          <div className="xy-verify-kpi-label">含部分应验率</div>
          <div className="xy-verify-kpi-val">
            {overall.inclusiveRate !== null ? `${(overall.inclusiveRate * 100).toFixed(1)}%` : "—"}
          </div>
          <div className="xy-verify-kpi-sub">
            {overall.inclusiveCi95
              ? `95% CI ${(overall.inclusiveCi95.lo * 100).toFixed(1)}%–${(overall.inclusiveCi95.hi * 100).toFixed(1)}%`
              : "尚无有效回访样本"}
          </div>
        </div>
        <div className="xy-verify-kpi">
          <div className="xy-verify-kpi-label">未计入（事后补录/改动）</div>
          <div className="xy-verify-kpi-val">{overall.excluded}</div>
          <div className="xy-verify-kpi-sub">独立列明原因，防止后见偏倚</div>
        </div>
      </div>

      {dashboard.exclusionReasons.length > 0 && (
        <div className="xy-verify-card flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 font-semibold text-xy-warning">
            <ShieldAlert className="size-3.5" /> 未计入统计原因明细：
          </span>
          {dashboard.exclusionReasons.map((r) => (
            <Badge key={r.reason} variant="warning" className="text-[11px]">
              {r.reason} × {r.count}
            </Badge>
          ))}
        </div>
      )}

      <BreakdownTable title="按术数技法统计" buckets={dashboard.byTechnique} />
      <BreakdownTable title="按问事分类统计（10 类）" buckets={dashboard.byCategory} />

      {/* Case Ledger with Direct CaseVerdictModal Drill-Down */}
      <div className="xy-verify-card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 font-serif text-sm font-semibold text-xy-text">事盘回访台账（{visibleRows.length} 条）</h3>
          <SegmentedControl<"all" | OutcomeStatus>
            ariaLabel="按回访状态筛选事盘"
            value={statusFilter}
            onValueChange={setStatusFilter}
            options={[
              { value: "all", label: "全部" },
              ...OUTCOME_STATUS.map((s) => ({ value: s.value, label: s.label })),
            ]}
          />
        </div>

        {loading ? (
          <div className="py-8 text-center text-xs text-xy-text-muted">正在读取本地事盘档案…</div>
        ) : visibleRows.length === 0 ? (
          <div className="py-8 text-center text-xs text-xy-text-muted">
            暂无符合条件的事盘记录。保存奇门、六壬、六爻、梅花等问事盘后，点击「断语与结果」登记先断，即可在此自动统计应验率。
          </div>
        ) : (
          <Table density="compact" containerProps={{ className: "xy-verify-table-wrap" }} className="xy-verify-table">
              <thead>
                <tr>
                  <th>事盘名称</th>
                  <th>技法 · 分类</th>
                  <th>断语摘要</th>
                  <th>回访状态</th>
                  <th>统计口径</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.record.id}>
                    <td className="font-semibold text-xy-text">{row.record.name}</td>
                    <td className="text-xy-text-secondary">
                      {row.kindLabel} · {row.askCategory}
                    </td>
                    <td className="max-w-xs truncate text-xy-text-secondary">
                      {row.verdict.judgment?.text || <span className="text-xy-text-muted">（未登记断语）</span>}
                    </td>
                    <td>
                      <Badge
                        variant={
                          row.status === "hit" || row.status === "partial"
                            ? "success"
                            : row.status === "miss"
                              ? "danger"
                              : row.status === "pending"
                                ? "warning"
                                : "secondary"
                        }
                        className="text-[11px]"
                      >
                        {OUTCOME_LABEL[row.status]}
                      </Badge>
                    </td>
                    <td className="text-xs">
                      {row.countsInHitRate ? (
                        <span className="inline-flex items-center gap-1 text-xy-success">
                          <CheckCircle2 className="size-3" /> 计入
                        </span>
                      ) : row.excludedBecause ? (
                        <span className="text-xy-warning">{row.excludedBecause}</span>
                      ) : (
                        <span className="text-xy-text-muted">—</span>
                      )}
                    </td>
                    <td>
                      <Button size="xs" variant="outline" onClick={() => setActiveRecord(row.record)}>
                        断语与回访
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
          </Table>
        )}
      </div>

      <CaseVerdictModal
        record={activeRecord}
        open={Boolean(activeRecord)}
        busy={saving}
        onClose={() => setActiveRecord(null)}
        onSave={handleSaveVerdict}
      />
    </div>
  );
}
