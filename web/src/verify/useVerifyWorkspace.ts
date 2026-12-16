import { useEffect, useMemo, useRef, useState } from "react";
import {
  DEFAULT_CLAIM_TITLE,
  claimStatements,
  listVerifyTechniqueOptions,
  type VerifyClaimSpec,
} from "./claimDraft";
import { autoClaimTitle, claimPhrases } from "./claimText";
import { emptyUndo, redoTake, undoPush, undoTake, type VerifyUndoStack } from "./draftHistory";
import { withRateCond } from "./VerifyResults";
import { fingerprint } from "./verifyKernel";
import {
  NAV_OPEN_VERIFY_EVENT,
  consumePendingVerifyClaim,
  type VerifyClaimBridgePayload,
} from "./verifyNav";
import { VERIFY_PRESETS, buildClaimDraftFromDianji } from "./verifyPresets";
import {
  VerifyStorageError,
  computeLibraryStats,
  createClaimEntry,
  dropDraft,
  getDraft,
  listClaims,
  listDrafts,
  listTrashedClaims,
  matchClaimFromSource,
  pruneDrafts,
  putDraft,
  updateClaimEntry,
  type VerifyClaimEntry,
} from "./verifyStore";
import { useVerifyWorkspaceActions } from "./useVerifyWorkspaceActions";

export type VerifyMainTab = "claims" | "outcomes";
export type VerifyMobilePane = "list" | "editor" | "evidence";
export interface VerifyStatusMsg {
  tone: "info" | "error" | "ok";
  text: string;
}

const IS_MAC_OS =
  typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
const VERIFY_UNDO_KEY = IS_MAC_OS ? "⌘Z" : "Ctrl+Z";

const isTextInputEl = (el: EventTarget | null): boolean => {
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  return el.tagName === "INPUT" && /^(text|search|number|email|url|tel|password)$/i.test((el as HTMLInputElement).type || "text");
};

export function useVerifyWorkspace(onOpenDianjiPage?: () => void) {
  const [mainTab, setMainTab] = useState<VerifyMainTab>("claims");
  const [mobilePane, setMobilePane] = useState<VerifyMobilePane>("editor");
  const [initial] = useState<{ claims: VerifyClaimEntry[]; error?: string }>(() => {
    try {
      const existing = listClaims(true);
      if (existing.length > 0) return { claims: existing };
      const first = createClaimEntry({ title: VERIFY_PRESETS[0].name, claim: VERIFY_PRESETS[0].claim });
      return { claims: [first] };
    } catch (error) {
      return { claims: [], error: error instanceof VerifyStorageError ? error.message : "无法载入断语库。" };
    }
  });

  const [claims, setClaims] = useState<VerifyClaimEntry[]>(initial.claims);
  const [selectedId, setSelectedId] = useState<string>(() => initial.claims[0]?.id || "");
  const [listCollapsed, setListCollapsed] = useState(false);
  const [clearToken, setClearToken] = useState(0);
  const [draftVersion, setDraftVersion] = useState(0);
  const [anonymizeExport, setAnonymizeExport] = useState(true);
  const [statusMsg, setStatusMsg] = useState<VerifyStatusMsg | null>(
    initial.error ? { tone: "error", text: initial.error } : null,
  );
  const [undoStack, setUndoStack] = useState<VerifyUndoStack>(() => emptyUndo());

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const certInputRef = useRef<HTMLInputElement | null>(null);
  const sampleInputRef = useRef<HTMLInputElement | null>(null);
  const archiveRef = useRef<HTMLHeadingElement | null>(null);
  const techOptions = useMemo(() => listVerifyTechniqueOptions(), []);

  const refreshClaims = (selectNextId?: string) => {
    const next = listClaims();
    setClaims(next);
    setDraftVersion((v) => v + 1);
    if (selectNextId !== undefined) setSelectedId(selectNextId);
    else if (!next.some((c) => c.id === selectedId)) setSelectedId(next[0]?.id || "");
  };

  useEffect(() => {
    pruneDrafts(
      new Set(claims.filter((c) => c.locked).map((c) => c.id)),
      new Set(listTrashedClaims().map((t) => t.id)),
    );
  }, []);

  const saveClaimChange = (change: () => void) => {
    try {
      setStatusMsg(null);
      change();
    } catch (error) {
      setStatusMsg({ tone: "error", text: error instanceof VerifyStorageError ? error.message : "断语保存失败。" });
    }
  };

  // Receive bridged quotes/notes from 「典籍」 with W3C anchor deduplication.
  useEffect(() => {
    const handleBridge = (payload: VerifyClaimBridgePayload | null) => {
      if (!payload) return;
      setMainTab("claims");
      if (payload.openClaimId) {
        const current = listClaims();
        if (current.some((c) => c.id === payload.openClaimId)) {
          setClaims(current);
          setSelectedId(payload.openClaimId);
          setClearToken((x) => x + 1);
        }
        return;
      }
      if (!payload.sourceQuote) return;
      const existingList = listClaims();
      const matched = matchClaimFromSource(existingList, payload, payload.sourceQuote, payload.chapterTexts);
      if (matched) {
        setClaims(existingList);
        setSelectedId(matched.id);
        setClearToken((x) => x + 1);
        setStatusMsg({ tone: "info", text: `《${payload.sourceBookTitle}》这一句已有对应断语，已为你打开。` });
        return;
      }
      const draft = buildClaimDraftFromDianji(payload);
      saveClaimChange(() => {
        const created = createClaimEntry({ title: draft.title, claim: draft.claim, source: draft.source, quote: draft.quote });
        refreshClaims(created.id);
        setClearToken((x) => x + 1);
        setStatusMsg({ tone: "info", text: `已从《${payload.sourceBookTitle}》载入断语草稿，请在前提 P2/P3 中补全判据后运行。` });
      });
    };
    handleBridge(consumePendingVerifyClaim());
    const onEv = (ev: Event) => handleBridge((ev as CustomEvent<VerifyClaimBridgePayload>).detail || consumePendingVerifyClaim());
    window.addEventListener(NAV_OPEN_VERIFY_EVENT, onEv);
    return () => window.removeEventListener(NAV_OPEN_VERIFY_EVENT, onEv);
  }, []);

  const selected = useMemo(() => claims.find((c) => c.id === selectedId) ?? claims[0] ?? null, [claims, selectedId]);
  const draftIds = useMemo(() => new Set(listDrafts().map((d) => d.id)), [draftVersion, claims]);
  const activeDraft = useMemo(() => (selected?.locked ? getDraft(selected.id) : null), [selected?.id, selected?.locked, draftVersion]);
  const activeClaim = activeDraft?.claim ?? selected?.claim ?? null;
  const dirty = Boolean(selected?.locked && activeDraft && fingerprint(activeDraft.claim) !== fingerprint(selected.claim));
  const draftConflict = Boolean(dirty && activeDraft?.baseFp && selected?.locked && activeDraft.baseFp !== selected.locked.fp);
  const libStats = useMemo(() => computeLibraryStats(claims), [claims]);

  const applyClaimEdit = (id: string, nextClaim: VerifyClaimSpec, explicitTitle?: string): boolean => {
    const current = listClaims().find((x) => x.id === id);
    if (!current) return false;
    if (current.locked) {
      if (fingerprint(nextClaim) === current.locked.fp) dropDraft(id);
      else putDraft(id, nextClaim, current.locked.fp);
      setDraftVersion((v) => v + 1);
      return true;
    }
    const auto = current.title === DEFAULT_CLAIM_TITLE && !current.quote ? autoClaimTitle(nextClaim, techOptions) : "";
    updateClaimEntry(id, { title: explicitTitle ?? (auto || current.title), claim: nextClaim });
    refreshClaims(id);
    return true;
  };

  const handleEditClaim = (nextClaim: VerifyClaimSpec, fieldKey?: string) => {
    if (!selected || !activeClaim) return;
    const id = selected.id;
    const prevClaim = structuredClone(activeClaim);
    const prevTitle = selected.title;
    const nextCopy = structuredClone(nextClaim);
    if (!applyClaimEdit(id, nextCopy)) return;
    setUndoStack((prev) =>
      undoPush(prev, {
        id,
        label: "修改命题",
        key: fieldKey ? `${id}:${fieldKey}` : undefined,
        undo: () => applyClaimEdit(id, prevClaim, prevTitle),
        redo: () => applyClaimEdit(id, nextCopy),
      }),
    );
  };

  const handleRename = (nextTitle: string) => {
    if (!selected) return;
    const id = selected.id;
    const prevTitle = selected.title;
    saveClaimChange(() => {
      updateClaimEntry(id, { title: nextTitle });
      refreshClaims(id);
      setUndoStack((prev) =>
        undoPush(prev, {
          id,
          label: "修改断语名称",
          undo: () => { updateClaimEntry(id, { title: prevTitle }); refreshClaims(id); },
          redo: () => { updateClaimEntry(id, { title: nextTitle }); refreshClaims(id); },
        }),
      );
    });
  };

  const handleUndo = () => {
    const taken = undoTake(undoStack);
    if (!taken) return;
    setUndoStack(taken.stack);
    taken.entry.undo();
    setStatusMsg({ tone: "info", text: `已撤销：${taken.entry.label}` });
  };

  const handleRedo = () => {
    const taken = redoTake(undoStack);
    if (!taken) return;
    setUndoStack(taken.stack);
    taken.entry.redo();
    setStatusMsg({ tone: "info", text: `已重做：${taken.entry.label}` });
  };

  const handleDiscardDraft = () => {
    if (!selected || !activeDraft) return;
    const id = selected.id;
    const snapshot = structuredClone(activeDraft.claim);
    const baseFp = activeDraft.baseFp;
    dropDraft(id);
    setDraftVersion((v) => v + 1);
    setUndoStack((prev) =>
      undoPush(prev, {
        id,
        label: "放弃待定新版",
        undo: () => { putDraft(id, snapshot, baseFp); setDraftVersion((v) => v + 1); },
        redo: () => { dropDraft(id); setDraftVersion((v) => v + 1); },
      }),
    );
    setStatusMsg({ tone: "info", text: `已放弃待定新版改动（可按 ${VERIFY_UNDO_KEY} 撤销）。` });
  };

  const actions = useVerifyWorkspaceActions({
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
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (mainTab !== "claims" || (!(e.metaKey || e.ctrlKey) || e.altKey)) return;
      const key = e.key.toLowerCase();
      if (key === "s" && !e.shiftKey) { e.preventDefault(); if (dirty) actions.setReviseDialogOpen(true); return; }
      if (isTextInputEl(e.target)) return;
      if (key === "z" && !e.shiftKey && undoStack.past.length) { e.preventDefault(); handleUndo(); }
      else if (((key === "z" && e.shiftKey) || key === "y") && undoStack.future.length) { e.preventDefault(); handleRedo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mainTab, dirty, undoStack]);

  const trash = actions.trashOpen ? listTrashedClaims() : [];
  const shownRun = selected?.lastRun ?? selected?.versions[0]?.lastRun ?? null;
  const shownClaim = selected?.lastRun ? selected.claim : selected?.versions[0]?.claim ?? null;
  const enrichedRun = useMemo(() => withRateCond(shownRun, shownClaim), [shownRun, shownClaim]);
  const phrases = useMemo(() => claimPhrases(shownClaim, techOptions), [shownClaim, techOptions]);
  const resultsStale = Boolean(
    shownRun && activeClaim && (!selected?.lastRun || (shownRun.claimFp && shownRun.claimFp !== fingerprint(activeClaim))),
  );
  const firstStId = activeClaim ? claimStatements(activeClaim)[0]?.id || "s1" : "";

  return {
    ...actions,
    mainTab, setMainTab,
    mobilePane, setMobilePane,
    claims, selected, setSelectedId,
    listCollapsed, setListCollapsed,
    clearToken, draftIds, activeClaim, dirty, draftConflict, libStats, techOptions,
    anonymizeExport, setAnonymizeExport,
    statusMsg, setStatusMsg,
    trash, undoStack,
    importInputRef, certInputRef, sampleInputRef, archiveRef,
    enrichedRun, phrases, resultsStale, firstStId,
    handleEditClaim, handleRename, handleUndo, handleRedo, handleDiscardDraft,
  };
}
