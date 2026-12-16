import React, { useMemo, useState } from "react";
import {
  BookOpen,
  Code2,
  Copy,
  Download,
  FileCheck2,
  FlaskConical,
  History,
  Lock,
  MoreHorizontal,
  Play,
  Redo2,
  Square,
  Trash2,
  Undo2,
  Upload,
} from "lucide-react";
import { Button } from "../components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "../components/ui/dropdown-menu";
import {
  RESULT_NAME,
  claimShapeError,
  claimStatements,
  emptyPredicates,
  misfitPredicates,
  referencedPredicates,
  sentenceNames,
  statementForKind,
  whereWith,
  type VerifyCasesSpec,
  type VerifyClaimSpec,
  type VerifyPredicateSpec,
  type VerifyStatementSpec,
  type VerifyTechniqueOption,
} from "./claimDraft";
import { formatShortTime } from "./claimText";
import { compileClaim } from "./verifyKernel";
import type { RunnerProgress } from "./verifyRunner";
import type { VerifyClaimEntry } from "./verifyStore";
import { VerifyJsonDrawer } from "./VerifyJsonDrawer";
import { VerifyPremiseRows } from "./VerifyPremiseRows";
import { TitleEdit } from "./VerifyTokenControls";
import styles from "./verify-proof-desk.module.css";

export interface VerifyPremiseEditorProps {
  entry: VerifyClaimEntry;
  claim: VerifyClaimSpec;
  dirty: boolean;
  draftConflict?: boolean;
  techOptions: readonly VerifyTechniqueOption[];
  running: boolean;
  runningHere: boolean;
  progress: RunnerProgress | null;
  canUndo: boolean;
  canRedo: boolean;
  uploadedFileName: string;
  onEdit: (nextClaim: VerifyClaimSpec, fieldKey?: string) => void;
  onRename: (nextTitle: string) => void;
  onSaveDraft: () => void;
  onDiscardDraft: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRun: (trial: boolean) => void;
  onStop: () => void;
  onLockNow: () => void;
  onFocusArchive: () => void;
  onOpenSource?: () => void;
  onDuplicate: () => void;
  onExportClaim: () => void;
  onExportBundle: () => void;
  onImportTrigger: () => void;
  onOpenVersions: () => void;
  onDelete: () => void;
  onPickSampleFile: () => void;
}

export function VerifyPremiseEditor({
  entry,
  claim,
  dirty,
  draftConflict = false,
  techOptions,
  running,
  runningHere,
  progress,
  canUndo,
  canRedo,
  uploadedFileName,
  onEdit,
  onRename,
  onSaveDraft,
  onDiscardDraft,
  onUndo,
  onRedo,
  onRun,
  onStop,
  onLockNow,
  onFocusArchive,
  onOpenSource,
  onDuplicate,
  onExportClaim,
  onExportBundle,
  onImportTrigger,
  onOpenVersions,
  onDelete,
  onPickSampleFile,
}: VerifyPremiseEditorProps) {
  const [jsonOpen, setJsonOpen] = useState(false);

  const st0 = claimStatements(claim)[0] || null;
  const defs: Record<string, VerifyPredicateSpec> = claim.define || {};
  const sample: VerifyCasesSpec = claim.cases || {};

  const blanks = useMemo(() => emptyPredicates(claim), [claim]);
  const misfits = useMemo(() => misfitPredicates(claim), [claim]);
  const compileErr = useMemo(() => {
    const se = claimShapeError(claim);
    if (se) return se;
    try {
      compileClaim(claim);
      return "";
    } catch (e) {
      return e instanceof Error ? e.message : `${e}`;
    }
  }, [claim]);

  const setDef = (name: string, spec: VerifyPredicateSpec) => {
    onEdit({ ...claim, define: { ...defs, [name]: spec } }, `def:${name}`);
  };

  const setSt = (patch: Partial<VerifyStatementSpec>) => {
    if (!st0) return;
    onEdit(
      { ...claim, statements: [{ ...st0, ...patch }, ...claimStatements(claim).slice(1)] },
      `st:${Object.keys(patch).join(",")}`,
    );
  };

  const setKind = (kind: "association" | "implication" | "rate") => {
    if (!st0 || st0.kind === kind) return;
    const nextSt = statementForKind(st0, kind);
    if (!nextSt) return;
    const nextDefs: Record<string, VerifyPredicateSpec> = { ...defs };
    const nextClaim: VerifyClaimSpec = {
      ...claim,
      define: nextDefs,
      statements: [nextSt, ...claimStatements(claim).slice(1)],
    };
    const need = sentenceNames(nextSt);
    if (typeof need.cond === "string" && !nextDefs[need.cond]) {
      nextDefs[need.cond] = { technique: "bazi", contains: "" };
    }
    if (typeof need.result === "string" && !nextDefs[need.result]) {
      nextDefs[need.result] = { event: { type: "" } };
    }
    const used = referencedPredicates(nextClaim);
    for (const key of Object.keys(nextDefs)) {
      if (
        !used.has(key) &&
        emptyPredicates({ define: { [key]: nextDefs[key] }, statements: [{ feature: key }] }).length
      ) {
        delete nextDefs[key];
      }
    }
    onEdit(nextClaim, "kind");
  };

  const fixLegacyRate = () => {
    if (!st0 || st0.kind !== "rate") return;
    const cond = typeof st0.feature === "string" ? st0.feature : null;
    const res = cond === RESULT_NAME ? `${RESULT_NAME}2` : RESULT_NAME;
    onEdit({
      ...claim,
      define: { ...defs, [res]: defs[res] || { event: { type: "" } } },
      statements: [
        { ...st0, where: whereWith(cond, st0.where), feature: res, alternative: st0.alternative || "greater" },
        ...claimStatements(claim).slice(1),
      ],
    });
  };

  const lockChipText = entry.locked
    ? `第 ${entry.versions.length + 1} 版 · 已锁定 ${formatShortTime(entry.locked.at)}`
    : `${entry.versions.length ? `第 ${entry.versions.length + 1} 版 · ` : ""}草稿（完整运行前锁定）`;

  const runLabel = dirty ? "保存并运行" : entry.lastRun && !entry.lastRun.trial ? "重新运行" : "运行";
  const quoteText = entry.quote || entry.source?.sourceQuote || "";
  const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
  const undoHint = isMac ? "⌘Z" : "Ctrl+Z";
  const redoHint = isMac ? "⇧⌘Z" : "Ctrl+Shift+Z";
  const saveHint = isMac ? "⌘S" : "Ctrl+S";
  const progressPct = progress && progress.total > 0 ? Math.min(100, Math.round((progress.done / progress.total) * 100)) : 0;

  return (
    <section className={styles.columnCard} aria-label="命题与前提" data-testid="verify-premise-editor">
      <div className={styles.kickerRow}>
        <h2 className={styles.kicker}>命题与前提</h2>
        <button type="button" className={styles.lockChip} onClick={onFocusArchive}>
          <Lock className="size-3" />
          <span>{lockChipText}</span>
        </button>
        {!entry.locked && (
          <Button size="xs" variant="outline" onClick={onLockNow}>
            <Lock className="size-3" /> 预注册锁定
          </Button>
        )}
        <div className="ml-auto flex items-center gap-1">
          <Button size="xs" variant="ghost" disabled={!canUndo} onClick={onUndo} aria-label="撤销" title={`撤销（${undoHint}）`}>
            <Undo2 className="size-3.5" />
          </Button>
          <Button size="xs" variant="ghost" disabled={!canRedo} onClick={onRedo} aria-label="重做" title={`重做（${redoHint}）`}>
            <Redo2 className="size-3.5" />
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger
              render={<Button size="xs" variant="ghost" aria-label="更多操作" title="更多操作" />}
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setJsonOpen((v) => !v)}>
                <Code2 className="size-3.5" /> {jsonOpen ? "收起高级 JSON" : "展开高级 JSON"}
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onDuplicate}>
                <Copy className="size-3.5" /> 复制一份（做变体）
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onExportClaim}>
                <FileCheck2 className="size-3.5" /> 导出命题文件
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onExportBundle}>
                <Download className="size-3.5" /> 导出完整断语包
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onImportTrigger}>
                <Upload className="size-3.5" /> 导入命题 / 校验证明
              </DropdownMenuItem>
              {entry.versions.length > 0 && (
                <DropdownMenuItem onClick={onOpenVersions}>
                  <History className="size-3.5" /> 旧版留档（{entry.versions.length} 版）
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={onDelete} className="text-xy-danger">
                <Trash2 className="size-3.5" /> 移入回收站
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <TitleEdit key={entry.id} value={entry.title} onCommit={onRename} />

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-xs text-xy-text-muted">
        {entry.source?.sourceBookTitle ? (
          <button
            type="button"
            className="inline-flex items-center gap-1 border-0 bg-transparent p-0 text-xs text-xy-accent hover:underline"
            onClick={onOpenSource}
          >
            <BookOpen className="size-3.5" />
            <span>
              《{entry.source.sourceBookTitle}》{entry.source.sourceChapterTitle || ""} · 回到典籍原文 ↗
            </span>
          </button>
        ) : (
          <span>自建断语</span>
        )}
        {quoteText && !entry.title.includes(quoteText) && (
          <span className="font-serif text-xy-text-secondary">「{quoteText}」</span>
        )}
      </div>

      <VerifyPremiseRows
        claim={claim}
        st0={st0}
        misfits={misfits}
        techOptions={techOptions}
        onEditCases={(nextCases) => onEdit({ ...claim, cases: nextCases }, "cases")}
        onSetDef={setDef}
        onSetSt={setSt}
        onSetKind={setKind}
        onFixLegacyRate={fixLegacyRate}
        onOpenJson={() => setJsonOpen(true)}
      />

      {compileErr && !blanks.length && (
        <p role="alert" className="m-0 text-xs text-xy-danger">{compileErr}</p>
      )}

      {dirty && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-xs ${
            draftConflict
              ? "border-xy-danger bg-xy-surface-sunken text-xy-danger"
              : "border-xy-warning/50 bg-xy-surface-sunken text-xy-warning"
          }`}
        >
          <span>
            {draftConflict
              ? "待定新版基于的旧锁定版本已变化，保存将以当前编辑内容为准。"
              : `已锁定：改动暂存为待定新版（${saveHint} 保存 · ${undoHint} 撤销）`}
          </span>
          <div className="flex items-center gap-1.5">
            <Button size="xs" onClick={onSaveDraft}>保存新版</Button>
            <Button size="xs" variant="ghost" onClick={onDiscardDraft}>放弃</Button>
          </div>
        </div>
      )}

      {runningHere && progress ? (
        <div className="flex flex-col gap-2 rounded-md border border-xy-accent bg-xy-accent-soft p-3 text-xs" role="status" aria-live="polite">
          <div className="flex items-center justify-between gap-2 xy-telemetry-num">
            <span>{progress.detail || "正在逐人起盘判定…"}</span>
            <span>{progress.done} / {progress.total} ({progressPct}%)</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-xy-border">
            <div className="h-full bg-xy-accent transition-[width] duration-150" style={{ width: `${progressPct}%` }} />
          </div>
          <div className="flex justify-end">
            <Button size="xs" variant="destructive" onClick={onStop}>
              <Square className="size-3" /> 停止
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={running || (Boolean(compileErr) && !blanks.length)}
            onClick={() => onRun(true)}
          >
            <FlaskConical className="size-3.5" /> 先试 60 人
          </Button>
          <Button
            size="sm"
            disabled={running || (Boolean(compileErr) && !blanks.length)}
            onClick={() => onRun(false)}
          >
            <Play className="size-3.5" /> {runLabel}
          </Button>
          {sample.file && (
            <Button size="xs" variant="outline" onClick={onPickSampleFile}>
              <Upload className="size-3.5" /> {uploadedFileName ? `样本：${uploadedFileName}` : "选择样本文件"}
            </Button>
          )}
          <span className="text-[11px] text-xy-text-muted">
            先试 60 人只核对判据命中，不锁定、不下结论；完整运行前自动锁定。
          </span>
        </div>
      )}

      <VerifyJsonDrawer
        open={jsonOpen}
        onOpenChange={setJsonOpen}
        claim={claim}
        claimId={entry.id}
        onApply={(parsed) => onEdit(parsed, "json")}
      />
    </section>
  );
}
