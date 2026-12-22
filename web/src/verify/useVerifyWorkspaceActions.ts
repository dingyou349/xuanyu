import { useRef, useState } from "react";
import { copyToClipboard } from "../platform/tauriBridge";
import {
  DEFAULT_CLAIM_TITLE,
  draftFromQuote,
  withExcludedMany,
  type VerifyClaimSpec,
} from "./claimDraft";
import { claimFileError } from "./verifyClaimFile";
import {
  importCertificateForEntry,
  importClaimOrBundleFile,
  loadSampleUploadFile,
} from "./verifyFileActions";
import type { VerifyCaseRecord } from "./verifyKernel";
import { requestOpenDianjiAt } from "./verifyNav";
import { buildExampleClaim } from "./verifyPresets";
import { runClaimInApp, type RunnerProgress } from "./verifyRunner";
import {
  VerifyStorageError,
  createClaimEntry,
  deleteClaimEntry,
  duplicateClaim,
  lockClaim,
  permanentlyDeleteTrashedClaim,
  recordClaimRun,
  restoreTrashedClaim,
  reviseLockedClaim,
  type VerifyClaimEntry,
  type VerifyClaimVersion,
} from "./verifyStore";
import type { VerifyMobilePane, VerifyStatusMsg } from "./useVerifyWorkspace";

export interface UseVerifyWorkspaceActionsArgs {
  selected: VerifyClaimEntry | null;
  activeClaim: VerifyClaimSpec | null;
  dirty: boolean;
  refreshClaims: (selectNextId?: string) => void;
  saveClaimChange: (change: () => void) => void;
  handleEditClaim: (nextClaim: VerifyClaimSpec, fieldKey?: string) => void;
  setMobilePane: (pane: VerifyMobilePane) => void;
  setClearToken: React.Dispatch<React.SetStateAction<number>>;
  setStatusMsg: (msg: VerifyStatusMsg | null) => void;
  onOpenDianjiPage?: () => void;
}

export function useVerifyWorkspaceActions({
  selected,
  activeClaim,
  dirty,
  refreshClaims,
  saveClaimChange,
  handleEditClaim,
  setMobilePane,
  setClearToken,
  setStatusMsg,
  onOpenDianjiPage,
}: UseVerifyWorkspaceActionsArgs) {
  const [reviseReason, setReviseReason] = useState("");
  const [reviseDialogOpen, setReviseDialogOpen] = useState(false);
  const [pendingRunAfterSave, setPendingRunAfterSave] = useState<boolean | null>(null);
  const [excludeDlg, setExcludeDlg] = useState<{ keys: string[]; names: Record<string, string> } | null>(null);
  const [excludeReason, setExcludeReason] = useState("");
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [uploadedCases, setUploadedCases] = useState<VerifyCaseRecord[] | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [progress, setProgress] = useState<RunnerProgress | null>(null);
  const [runningId, setRunningId] = useState("");
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashError, setTrashError] = useState("");
  const [trashDeleteId, setTrashDeleteId] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const executeRun = async (entry: VerifyClaimEntry, trial: boolean) => {
    if (runningId) return;
    const err = claimFileError(entry.claim, { app: true });
    if (err) { setStatusMsg({ tone: "error", text: `命题校验未通过：${err}` }); return; }
    let activeEntry = entry;
    if (!trial && !entry.locked) {
      const locked = lockClaim(entry.id);
      if (locked) activeEntry = locked;
    }
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setRunningId(activeEntry.id);
    setStatusMsg(null);
    try {
      const run = await runClaimInApp(activeEntry.claim, {
        trial,
        uploadedCases: activeEntry.claim?.cases?.file ? (uploadedCases ?? undefined) : undefined,
        signal: ctrl.signal,
        onProgress: setProgress,
      });
      if (!recordClaimRun(activeEntry.id, run)) throw new VerifyStorageError("命题已不在断语库中，无法保存运行结果。");
      refreshClaims(activeEntry.id);
      setMobilePane("evidence");
      setStatusMsg({
        tone: "ok",
        text: trial
          ? `试跑 60 人完成（共 ${run.cases} 人），请先核对判据命中，再点击「运行」出正式裁决。`
          : `全量精确检验完成（共 ${run.cases} 人）。`,
      });
    } catch (e) {
      setStatusMsg({ tone: "error", text: e instanceof Error ? e.message : String(e) });
    } finally {
      setRunningId("");
      setProgress(null);
      abortRef.current = null;
    }
  };

  const handleRunRequest = (trial: boolean) => {
    if (!selected || runningId) return;
    if (dirty && !trial) { setPendingRunAfterSave(false); setReviseDialogOpen(true); return; }
    if (dirty && trial && activeClaim) { void executeRun({ ...selected, claim: activeClaim as VerifyClaimEntry["claim"] }, true); return; }
    void executeRun(selected, trial);
  };

  const handleConfirmRevision = () => {
    if (!selected || !activeClaim) return;
    const err = claimFileError(activeClaim, { app: true });
    if (err) { setStatusMsg({ tone: "error", text: `命题校验未通过：${err}` }); return; }
    saveClaimChange(() => {
      const revised = reviseLockedClaim(selected.id, activeClaim, reviseReason, selected.title);
      if (!revised) throw new VerifyStorageError("命题已不在断语库中，无法保存修订。");
      refreshClaims(revised.id);
      setReviseReason("");
      setReviseDialogOpen(false);
      const runAfter = pendingRunAfterSave;
      setPendingRunAfterSave(null);
      setStatusMsg({ tone: "info", text: "旧锁定版本已归档至留档记录，新版已保存。" });
      if (runAfter !== null) void executeRun(revised, runAfter);
    });
  };

  const handleConfirmExclude = () => {
    if (!selected || !activeClaim || !excludeDlg || excludeReason.trim().length < 2) return;
    const nextClaim = withExcludedMany(activeClaim, excludeDlg.keys, excludeReason.trim());
    setExcludeDlg(null);
    setExcludeReason("");
    handleEditClaim(nextClaim, "exclude");
    setStatusMsg({ tone: "ok", text: "已将所选样本写入排除列表，重新运行后生效。" });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const res = await importClaimOrBundleFile(file);
    if (res.selectId) refreshClaims(res.selectId);
    setStatusMsg({ tone: res.tone, text: res.text });
  };

  const handleVerifyCertificate = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !selected) return;
    const res = await importCertificateForEntry(file, selected);
    if (res.selectId) refreshClaims(res.selectId);
    setStatusMsg({ tone: res.tone, text: res.text });
  };

  const handleSampleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const res = await loadSampleUploadFile(file);
    if (res.uploadedCases) setUploadedCases(res.uploadedCases);
    if (res.uploadedFileName) setUploadedFileName(res.uploadedFileName);
    setStatusMsg({ tone: res.tone, text: res.text });
  };

  const handleOpenCase = (_key: string, label: string) => {
    void copyToClipboard(label);
    setStatusMsg({ tone: "info", text: `已复制「${label}」，你可以在名人数据库或命盘列表搜索查看该命例。` });
  };

  const handleCreateFromVersion = (version: VerifyClaimVersion, index: number) => {
    if (!selected) return;
    saveClaimChange(() => {
      const created = createClaimEntry({
        title: `${selected.title}（第 ${selected.versions.length - index} 版另建）`.slice(0, 120),
        claim: structuredClone(version.claim),
      });
      setVersionsOpen(false);
      refreshClaims(created.id);
      setStatusMsg({ tone: "ok", text: `已按历史版本另建断语「${created.title}」。` });
    });
  };

  const handleOpenSource = () => {
    if (!selected?.source) return;
    requestOpenDianjiAt({
      bookId: selected.source.sourceBookId,
      chapter: selected.source.sourceChapter,
      paragraph: selected.source.anchor?.para ?? selected.source.sourceParagraph,
      highlight: (selected.source.anchor?.exact || selected.source.sourceQuote).slice(0, 16),
      mine: selected.source.mine,
    });
    onOpenDianjiPage?.();
  };

  const handleCreateBlank = () =>
    saveClaimChange(() => {
      const created = createClaimEntry({ title: DEFAULT_CLAIM_TITLE, claim: draftFromQuote({}) });
      refreshClaims(created.id);
      setMobilePane("editor");
      setClearToken((x) => x + 1);
    });

  const handleCreateExample = () =>
    saveClaimChange(() => {
      const ex = buildExampleClaim();
      const created = createClaimEntry({ title: ex.title, claim: ex.claim });
      refreshClaims(created.id);
      setClearToken((x) => x + 1);
    });

  const handleCreatePreset = (name: string, claim: VerifyClaimSpec) =>
    saveClaimChange(() => {
      const created = createClaimEntry({ title: name, claim });
      refreshClaims(created.id);
      setClearToken((x) => x + 1);
    });

  const handleQuickTryPreset = (name: string, claim: VerifyClaimSpec) => {
    if (runningId) return;
    let target: VerifyClaimEntry | null = null;
    saveClaimChange(() => {
      const created = createClaimEntry({ title: name, claim: structuredClone(claim) });
      refreshClaims(created.id);
      setClearToken((x) => x + 1);
      target = created;
    });
    if (target) {
      void executeRun(target, true);
    }
  };

  const handleLockNow = () => {
    if (!selected) return;
    saveClaimChange(() => {
      if (!lockClaim(selected.id)) throw new VerifyStorageError("命题已不在断语库中。");
      refreshClaims(selected.id);
      setStatusMsg({ tone: "ok", text: "命题已预注册锁定并生成 SHA-256 防篡改指纹。" });
    });
  };

  const handleDuplicate = () => {
    if (!selected) return;
    saveClaimChange(() => {
      const dup = duplicateClaim(selected.id);
      if (!dup) throw new VerifyStorageError("命题已不在断语库中。");
      refreshClaims(dup.id);
      setClearToken((x) => x + 1);
      setStatusMsg({ tone: "ok", text: `已复制一份「${dup.title}」。` });
    });
  };

  const handleDelete = () => {
    if (!selected) return;
    saveClaimChange(() => {
      if (!deleteClaimEntry(selected.id)) throw new VerifyStorageError("命题已不在断语库中。");
      refreshClaims();
      setStatusMsg({ tone: "info", text: "已移入回收站，可随时在回收站放回。" });
    });
  };

  const handleRestoreTrash = (id: string) => {
    try {
      if (!restoreTrashedClaim(id)) throw new VerifyStorageError("命题已不在回收站中。");
      refreshClaims(id);
      setStatusMsg({ tone: "ok", text: "命题已放回断语库。" });
      setTrashOpen(false);
    } catch (error) {
      refreshClaims();
      setTrashError(error instanceof VerifyStorageError ? error.message : "命题恢复失败。");
    }
  };

  const handleConfirmPermanentDelete = (id: string) => {
    try {
      if (!permanentlyDeleteTrashedClaim(id)) throw new VerifyStorageError("命题已不在回收站中。");
      setTrashDeleteId(null);
      setTrashError("");
      setStatusMsg({ tone: "ok", text: "已从回收站永久删除该命题。" });
    } catch (error) {
      setTrashError(error instanceof VerifyStorageError ? error.message : "无法永久删除该命题。");
    }
  };

  return {
    reviseReason, setReviseReason,
    reviseDialogOpen, setReviseDialogOpen, setPendingRunAfterSave,
    excludeDlg, setExcludeDlg, excludeReason, setExcludeReason,
    versionsOpen, setVersionsOpen,
    uploadedFileName, progress, runningId,
    trashOpen, setTrashOpen, trashError, setTrashError, trashDeleteId, setTrashDeleteId,
    abortRef,
    handleRunRequest, handleConfirmRevision, handleConfirmExclude,
    handleImportFile, handleVerifyCertificate, handleSampleFile,
    handleOpenCase, handleCreateFromVersion, handleOpenSource,
    handleCreateBlank, handleCreateExample, handleCreatePreset, handleQuickTryPreset,
    handleLockNow, handleDuplicate, handleDelete,
    handleRestoreTrash, handleConfirmPermanentDelete,
  };
}
