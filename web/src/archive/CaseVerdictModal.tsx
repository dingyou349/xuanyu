import { useEffect, useMemo, useState } from "react";
import { Lock, ShieldAlert, Unlock } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input as ShadcnInput } from "@/components/ui/input";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { FieldSelect, RadioSegmentedControl } from "../components/shared";
import { archiveKindLabel } from "./archiveWorkspacePrefs";
import {
  applyCaseVerdict,
  ASK_CATEGORIES,
  caseVerdictOf,
  castDateOfRecord,
  JUDGMENT_MAX,
  judgmentLocked,
  OUTCOME_NOTE_MAX,
  OUTCOME_STATUS,
  outcomeDateBeforeCast,
  statsExclusionReason,
  validOutcomeDate,
  type OutcomeStatus,
} from "./caseOutcome";
import type { ArchiveSummary } from "./types";

interface CaseVerdictModalProps {
  record: ArchiveSummary | null;
  open: boolean;
  busy?: boolean;
  onClose: () => void;
  onSave: (recordId: string, nextMemos: Record<string, string>) => Promise<void>;
}

type ConfirmMode = null | "first-outcome" | "revise-locked" | "discard-dirty";

export function CaseVerdictModal({ record, open, busy = false, onClose, onSave }: CaseVerdictModalProps) {
  const verdict0 = useMemo(() => caseVerdictOf(record), [record]);
  const [askCategory, setAskCategory] = useState(verdict0.askCategory);
  const [judgmentText, setJudgmentText] = useState(verdict0.judgment?.text ?? "");
  const [status, setStatus] = useState<OutcomeStatus>(verdict0.outcome.status);
  const [outcomeDate, setOutcomeDate] = useState(verdict0.outcome.date);
  const [outcomeNote, setOutcomeNote] = useState(verdict0.outcome.note);
  const [revising, setRevising] = useState(false);
  const [confirmMode, setConfirmMode] = useState<ConfirmMode>(null);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState("");

  useEffect(() => {
    setAskCategory(verdict0.askCategory);
    setJudgmentText(verdict0.judgment?.text ?? "");
    setStatus(verdict0.outcome.status);
    setOutcomeDate(verdict0.outcome.date);
    setOutcomeNote(verdict0.outcome.note);
    setRevising(false);
    setConfirmMode(null);
    setLocalError("");
  }, [verdict0, record?.id, open]);

  if (!record) return null;

  const locked = judgmentLocked(verdict0);
  const editable = !locked || revising;
  const dateValid = validOutcomeDate(outcomeDate);
  const dateBefore = dateValid && outcomeDateBeforeCast(record, outcomeDate);
  const exclusion = statsExclusionReason(verdict0);
  const castDate = castDateOfRecord(record);
  const castParams = record.chart?.params as Record<string, unknown> | undefined;
  const castTimeText = [castDate, typeof castParams?.time === "string" ? castParams.time : ""].filter(Boolean).join(" ");
  const castPlace = String(castParams?.cityName || castParams?.place || "");

  const dirty =
    askCategory !== verdict0.askCategory ||
    judgmentText !== (verdict0.judgment?.text ?? "") ||
    status !== verdict0.outcome.status ||
    outcomeDate !== verdict0.outcome.date ||
    outcomeNote !== verdict0.outcome.note;

  const commitSave = async () => {
    const applied = applyCaseVerdict(record, {
      askCategory,
      judgmentText,
      status,
      date: outcomeDate,
      note: outcomeNote,
      reviseJudgment: revising,
    });
    if (!applied.ok) {
      setLocalError(applied.reason === "before" ? "应期早于起课那天，请核对" : "应期请写成 年-月-日，例如 2026-10-28");
      setConfirmMode(null);
      return;
    }
    setSaving(true);
    setLocalError("");
    try {
      await onSave(record.id, applied.nextMemos);
      setConfirmMode(null);
      onClose();
    } catch (failure) {
      setLocalError(failure instanceof Error ? failure.message : "保存断语与结果失败，请重试");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveClick = () => {
    setLocalError("");
    if (!dateValid) {
      setLocalError("应期请写成 年-月-日，例如 2026-10-28");
      return;
    }
    if (dateBefore) {
      setLocalError("应期早于起课那天，请核对");
      return;
    }
    if (!locked && status !== "pending") {
      setConfirmMode("first-outcome");
      return;
    }
    if (revising && judgmentText.trim() && judgmentText.trim() !== (verdict0.judgment?.text ?? "")) {
      setConfirmMode("revise-locked");
      return;
    }
    void commitSave();
  };

  const handleRequestClose = () => {
    if (saving || busy) return;
    if (dirty && confirmMode !== "discard-dirty") {
      setConfirmMode("discard-dirty");
      return;
    }
    setConfirmMode(null);
    onClose();
  };

  const categoryOptions = [
    { value: "", label: "未分类" },
    ...ASK_CATEGORIES.map((item) => ({ value: item, label: item })),
  ];

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleRequestClose();
      }}
    >
      <DialogContent className="sm:max-w-[600px] max-h-[88dvh] overflow-y-auto" showCloseButton>
        <DialogHeader>
          <DialogTitle>断语与结果：{record.name || "未命名"}</DialogTitle>
          <DialogDescription>
            {archiveKindLabel(record.kind)}
            {castTimeText ? ` · 起课 ${castTimeText}` : ""}
            {castPlace ? ` · ${castPlace}` : ""}
          </DialogDescription>
        </DialogHeader>

        {exclusion && (
          <div
            role="note"
            className="flex items-start gap-2 rounded-(--xy-radius-sm) border border-xy-border bg-xy-surface-sunken px-3 py-2 text-xs text-xy-text-secondary"
          >
            <ShieldAlert size={14} className="mt-0.5 shrink-0 text-xy-warning" aria-hidden="true" />
            <span>这一条不计入应验率：{exclusion}</span>
          </div>
        )}

        {localError && (
          <p role="alert" className="m-0 rounded-(--xy-radius-sm) border border-xy-danger/35 bg-xy-danger/10 px-3 py-2 text-xs text-xy-danger">
            {localError}
          </p>
        )}

        <div className="grid gap-3.5">
          <div className="grid gap-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-center">
            <span className="text-xs font-medium text-xy-text-secondary">问事类别</span>
            <div className="max-w-[200px]">
              <FieldSelect
                ariaLabel="问事类别"
                value={askCategory}
                onChange={setAskCategory}
                options={categoryOptions}
                density="compact"
                disabled={saving || busy}
              />
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-start">
            <label htmlFor="xy-case-verdict-judgment" className="pt-1.5 text-xs font-medium text-xy-text-secondary">
              当时的断语
            </label>
            <div className="grid gap-1.5">
              {editable ? (
                <>
                  <ShadcnTextarea
                    id="xy-case-verdict-judgment"
                    value={judgmentText}
                    onChange={(e) => setJudgmentText(e.target.value)}
                    maxLength={JUDGMENT_MAX}
                    rows={3}
                    disabled={saving || busy}
                    placeholder="起课时怎么断的（成不成、应在何时、何方…）"
                    aria-describedby="xy-case-verdict-judgment-help"
                  />
                  <small id="xy-case-verdict-judgment-help" className="text-xs text-xy-text-muted">
                    {revising
                      ? "改锁住的断语：旧断语将留档，记录上永久注明「回填结果后改过」"
                      : `${verdict0.judgment?.at ? `记于 ${verdict0.judgment.at}（本机时间）；` : ""}回填结果之后将锁住`}
                  </small>
                </>
              ) : (
                <div className="grid gap-1.5 rounded-(--xy-radius-sm) border border-xy-border bg-xy-surface-sunken p-2.5">
                  <p className="m-0 whitespace-pre-wrap text-sm text-xy-text">
                    {verdict0.judgment ? (
                      verdict0.judgment.text
                    ) : (
                      <span className="text-xy-text-muted">当时没写断语</span>
                    )}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-xy-text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Lock size={12} aria-hidden="true" />
                      <span>
                        {verdict0.judgment?.at ? `记于 ${verdict0.judgment.at} · ` : ""}
                        结果已回填，断语锁住
                        {verdict0.judgment?.revisedAfterOutcome ? " · 回填后改过" : ""}
                      </span>
                    </span>
                    {verdict0.judgment && (
                      <ShadcnButton
                        type="button"
                        variant="ghost"
                        size="xs"
                        disabled={saving || busy}
                        onClick={() => setRevising(true)}
                      >
                        <Unlock size={12} aria-hidden="true" />
                        <span>撤销锁定并改断语…</span>
                      </ShadcnButton>
                    )}
                  </div>
                  {verdict0.judgment && verdict0.judgment.history.length > 0 && (
                    <details className="text-xs text-xy-text-muted">
                      <summary className="cursor-pointer">查看原断语留档（{verdict0.judgment.history.length} 条）</summary>
                      <ul className="mt-1 space-y-1 pl-4">
                        {verdict0.judgment.history.map((item, index) => (
                          <li key={`${item.at}-${index}`}>
                            <span className="xy-telemetry-num">{item.at || "未记时刻"}</span>：{item.text}
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-center">
            <span id="xy-case-verdict-status-label" className="text-xs font-medium text-xy-text-secondary">
              结果
            </span>
            <RadioSegmentedControl
              ariaLabel="事盘验证结果"
              size="sm"
              value={status}
              onChange={(next) => setStatus(next as OutcomeStatus)}
              options={OUTCOME_STATUS.map((item) => ({ value: item.value, label: item.label }))}
            />
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-start">
            <label htmlFor="xy-case-verdict-date" className="pt-1.5 text-xs font-medium text-xy-text-secondary">
              应期
            </label>
            <div className="grid gap-1">
              <ShadcnInput
                id="xy-case-verdict-date"
                value={outcomeDate}
                onChange={(e) => setOutcomeDate(e.target.value)}
                placeholder="如 2026-10-28"
                disabled={saving || busy}
                aria-invalid={!dateValid || dateBefore}
                aria-describedby="xy-case-verdict-date-help"
                className="max-w-[200px]"
              />
              <small
                id="xy-case-verdict-date-help"
                role={!dateValid || dateBefore ? "alert" : undefined}
                className={`text-xs ${!dateValid || dateBefore ? "text-xy-danger" : "text-xy-text-muted"}`}
              >
                {!dateValid
                  ? "请写成 年-月-日，例如 2026-10-28"
                  : dateBefore
                    ? "应期早于起课那天，请核对"
                    : "实际发生的日子；没发生或说不准可留空"}
              </small>
            </div>
          </div>

          <div className="grid gap-1.5 sm:grid-cols-[96px_minmax(0,1fr)] sm:items-start">
            <label htmlFor="xy-case-verdict-note" className="pt-1.5 text-xs font-medium text-xy-text-secondary">
              结果说明
            </label>
            <ShadcnTextarea
              id="xy-case-verdict-note"
              value={outcomeNote}
              onChange={(e) => setOutcomeNote(e.target.value)}
              maxLength={OUTCOME_NOTE_MAX}
              rows={2}
              disabled={saving || busy}
              placeholder="后来怎样（一两句）"
            />
          </div>
        </div>

        {confirmMode && (
          <div
            role="alertdialog"
            aria-label="确认断语与结果操作"
            className="grid gap-2 rounded-(--xy-radius-sm) border border-xy-border-strong bg-xy-surface-sunken p-3 text-xs"
          >
            {confirmMode === "first-outcome" && (
              <>
                <strong className="text-xy-text">回填结果后，断语就锁住了</strong>
                <p className="m-0 text-xy-text-secondary">
                  {judgmentText.trim()
                    ? "之后再改断语须走「撤销锁定并改断语」，记录上会永久注明。确定现在回填吗？"
                    : "这一课还没写断语：回填后不能再补写为先断记录（补录不计入应验率）。确定现在回填吗？"}
                </p>
                <div className="flex justify-end gap-2">
                  <ShadcnButton type="button" variant="ghost" size="xs" onClick={() => setConfirmMode(null)}>
                    再想想
                  </ShadcnButton>
                  <ShadcnButton type="button" variant="default" size="xs" disabled={saving} onClick={() => void commitSave()}>
                    确认回填结果
                  </ShadcnButton>
                </div>
              </>
            )}
            {confirmMode === "revise-locked" && (
              <>
                <strong className="text-xy-text">确认修改已锁住的断语？</strong>
                <p className="m-0 text-xy-text-secondary">
                  旧断语会留档，记录上永久注明「回填结果后改过断语」，这一条不再计入应验率。确定吗？
                </p>
                <div className="flex justify-end gap-2">
                  <ShadcnButton type="button" variant="ghost" size="xs" onClick={() => setConfirmMode(null)}>
                    取消
                  </ShadcnButton>
                  <ShadcnButton type="button" variant="destructive" size="xs" disabled={saving} onClick={() => void commitSave()}>
                    确定修改
                  </ShadcnButton>
                </div>
              </>
            )}
            {confirmMode === "discard-dirty" && (
              <>
                <strong className="text-xy-text">断语与结果有未保存的改动</strong>
                <p className="m-0 text-xy-text-secondary">要先保存再关闭，还是放弃本次编辑？</p>
                <div className="flex justify-end gap-2">
                  <ShadcnButton type="button" variant="ghost" size="xs" onClick={() => { setConfirmMode(null); onClose(); }}>
                    不保存
                  </ShadcnButton>
                  <ShadcnButton type="button" variant="outline" size="xs" onClick={() => setConfirmMode(null)}>
                    继续写
                  </ShadcnButton>
                  <ShadcnButton type="button" variant="default" size="xs" disabled={saving} onClick={handleSaveClick}>
                    保存
                  </ShadcnButton>
                </div>
              </>
            )}
          </div>
        )}

        <DialogFooter>
          <ShadcnButton type="button" variant="outline" size="sm" disabled={saving} onClick={handleRequestClose}>
            取消
          </ShadcnButton>
          <ShadcnButton type="button" variant="default" size="sm" disabled={saving || busy} onClick={handleSaveClick}>
            {saving ? "保存中…" : "保存"}
          </ShadcnButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
