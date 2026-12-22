import "@/styles/modules/ai/ai-styles";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button as ShadcnButton } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Icon } from "../design/icons";
import {
  getChatSessions,
  getStoredAiMode,
  resolveDefaultAiMode,
  loadCustomApiProfiles,
  resolveCustomApiSelection,
  streamChatCompletion,
  type ChatMessage,
} from "../aiModelService";
import { applicationApiBase } from "../api";
import type { Chart, Session } from "../types";
import { AiPromptComposer } from "./AiPromptComposer";
import { createAiWorkspaceId } from "./aiWorkspaceStore";
import {
  contextPrefix,
  quickChipsForKind,
  resolveQuickAskTechniques,
  type QuickAskContextKind,
} from "./quickAskHelpers";
export type { QuickAskContextKind };
import { buildChartPremiseSnapshot } from "./oracle/aiPanelHelpers";
import { dispatchOracleAsk } from "./oracleBridge";
import { patchUnifiedAiState, readUnifiedAiState } from "./unifiedSessionStore";
import { anchorFromTechniqueRoute, resolveTechniqueRoute, type ChartAnchorRef } from "./provenanceContracts";
import { scheduledOwner } from "./scheduledTaskRuntime";
import { collectAiSnapshots } from "./snapshotRegistry";
import { useAiPiTurn } from "./useAiPiTurn";
import { consumePendingQuickAskDraft, requestOpenAiCustomConfig } from "./quickAskBridge";
import { readServerCatalogSnapshot } from "./serverCatalogCache";
import { useViewportScrimLock } from "../hooks/useBodyScrollLock";
import {
  findBoundQuickAskSession,
  persistQuickAskTurn,
  prepareQuickAskTurn,
} from "./quickAskTurnRunner";
import { QuickAskBody } from "./QuickAskBody";

export interface QuickAskExpandPayload {
  chatId: string | null;
  draft: string;
  sourceSignature?: string;
}

export interface QuickAskSheetProps {
  open: boolean;
  onClose: () => void;
  onExpandFullScreen: (payload: QuickAskExpandPayload) => void;
  contextKind: QuickAskContextKind;
  contextLabel: string;
  sourceSignature?: string;
  currentChart?: Chart | null;
  partnerChart?: Chart | null;
  technique?: string;
  anchor?: ChartAnchorRef;
  session?: Session | null;
  onLogin?: () => void;
  onOpenCustomConfig?: () => void;
}

const QUICK_ASK_SNAP_POINTS: number[] = [0.52, 0.9];

/**
 * 灵枢问策半屏浮层：作为底栏长按与工作台快捷提问的轻量入口，保持 AIPanel 惰性分包独立。
 */
function QuickAskSheet({
  open,
  onClose,
  onExpandFullScreen,
  contextKind,
  contextLabel,
  sourceSignature,
  currentChart = null,
  partnerChart = null,
  technique,
  anchor,
  session = null,
  onLogin,
  onOpenCustomConfig,
}: QuickAskSheetProps) {
  const piTurn = useAiPiTurn();
  const abortRef = useRef<AbortController | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const isMountedRef = useRef(true);
  const lastOpenContextRef = useRef<string | null>(null);

  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState("");
  const [expandNotice, setExpandNotice] = useState("");

  useViewportScrimLock(open);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    setError("");
    setExpandNotice("");
    const nextContextKey = `${contextKind}:${sourceSignature ?? ""}`;
    const queuedDraft = consumePendingQuickAskDraft();
    if (queuedDraft) {
      setDraft(queuedDraft);
      patchUnifiedAiState({ draft: queuedDraft });
    } else {
      const shared = readUnifiedAiState();
      if (shared.draft) setDraft(shared.draft);
      else if (lastOpenContextRef.current !== null && lastOpenContextRef.current !== nextContextKey) setDraft("");
    }
    lastOpenContextRef.current = nextContextKey;
    if (sourceSignature) {
      const bound = findBoundQuickAskSession(sourceSignature);
      setActiveChatId(bound?.id ?? null);
      setMessages(Array.isArray(bound?.messages) ? bound.messages : []);
    } else {
      const sharedId = readUnifiedAiState().activeChatId;
      const resumed =
        (sharedId ? getChatSessions().find((item) => !item.archived && item.id === sharedId) : null) ??
        getChatSessions().find((item) => !item.archived && !item.sourceSignature) ??
        null;
      setActiveChatId(resumed?.id ?? null);
      setMessages(Array.isArray(resumed?.messages) ? resumed.messages : []);
    }
  }, [open, contextKind, sourceSignature]);

  const isStreaming = piTurn.status === "submitted" || piTurn.status === "streaming";
  const badgeText = `${contextPrefix(contextKind)} · ${contextLabel}`;
  const chips = useMemo(() => quickChipsForKind(contextKind, currentChart), [contextKind, currentChart]);
  const evidenceOwner = `${applicationApiBase}|${scheduledOwner(session)}`;
  const effectivePartnerChart =
    partnerChart ?? ((currentChart as { partnerChart?: Chart | null } | null)?.partnerChart ?? null);

  const activeCloudModel = useMemo(() => {
    const userId = session?.user?.id ?? null;
    const prefKey = `xuanyu.ai.server-model.v1:${applicationApiBase}:${userId || "guest"}`;
    let savedPref = "";
    try {
      savedPref = localStorage.getItem(prefKey) || "";
    } catch {
      savedPref = "";
    }
    const snap = readServerCatalogSnapshot(userId) ?? readServerCatalogSnapshot(null);
    const items = snap?.commercePage?.items ?? [];
    const pubModels = snap?.admission?.publicModels ?? [];
    const availableIds = items.length
      ? items.filter((i) => i.available !== false && i.supportsChat !== false).map((i) => i.id)
      : pubModels.filter((m) => m.available !== false && m.supportsChat !== false).map((m) => m.id);
    const id =
      (savedPref && (!availableIds.length || availableIds.includes(savedPref)) ? savedPref : "") ||
      items.find((i) => i.isDefault)?.id ||
      snap?.admission?.defaultModel ||
      pubModels.find((m) => m.isDefault)?.id ||
      availableIds[0] ||
      "";
    const displayName =
      items.find((i) => i.id === id)?.displayName ||
      pubModels.find((m) => m.id === id)?.displayName ||
      id;
    return { id, displayName: displayName || "云端默认模型" };
  }, [open, session?.user?.id]);

  function handleStopStream() {
    abortRef.current?.abort();
    abortRef.current = null;
    setExpandNotice("");
  }

  function handleRequestClose() {
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    setExpandNotice("");
    onClose();
  }

  function handleExpandClick() {
    if (isStreaming) {
      setExpandNotice("回复仍在生成中，请先点击停止或等待完成后再展开全屏。");
      return;
    }
    setExpandNotice("");
    const snapshots = currentChart ? collectAiSnapshots(currentChart) : [];
    const resolvedTechniques = resolveQuickAskTechniques(currentChart, effectivePartnerChart, technique, snapshots);
    const primaryTechnique = resolvedTechniques[0] || technique;
    const route = resolveTechniqueRoute(primaryTechnique || currentChart?.kind);
    const resolvedAnchor = anchor ?? (route ? anchorFromTechniqueRoute(route, { label: badgeText }) : undefined);
    const subjectSnapshot = buildChartPremiseSnapshot(currentChart, effectivePartnerChart);
    dispatchOracleAsk({
      label: badgeText,
      prompt: draft.trim(),
      technique: primaryTechnique,
      anchor: resolvedAnchor,
      anchorRef: resolvedAnchor,
      chart: currentChart ?? undefined,
      partnerChart: effectivePartnerChart ?? undefined,
      subjectSnapshot,
    });
    onExpandFullScreen({
      chatId: activeChatId,
      draft: draft.trim(),
      sourceSignature,
    });
  }

  function handleOpenCustomConfigClick() {
    if (onOpenCustomConfig) {
      onOpenCustomConfig();
      return;
    }
    requestOpenAiCustomConfig();
    handleExpandClick();
  }

  async function handleSendPrompt(customPrompt?: string) {
    if (isStreaming) return;
    const text = (typeof customPrompt === "string" ? customPrompt : draft).trim();
    if (!text) return;

    const aiMode = getStoredAiMode(resolveDefaultAiMode(Boolean(session?.accessToken)));
    const customRead = aiMode === "custom" ? loadCustomApiProfiles() : null;
    const customConfig = customRead ? resolveCustomApiSelection(customRead.state) : undefined;
    if (aiMode === "custom" && (!customConfig?.endpoint?.trim() || !customConfig?.model?.trim())) {
      setError("尚未配置自定义模型服务，请先完成配置。");
      return;
    }

    setError("");
    setExpandNotice("");
    if (typeof customPrompt !== "string") setDraft("");

    const now = Date.now();
    const userMsg: ChatMessage = {
      id: createAiWorkspaceId("msg"),
      role: "user",
      content: text,
      createdAt: now,
    };
    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);

    const prepared = prepareQuickAskTurn({
      text,
      activeChatId,
      currentChart,
      effectivePartnerChart,
      technique,
      contextLabel,
      badgeText,
      messages,
      aiMode,
      activeModelName: aiMode === "custom" ? customConfig?.model : activeCloudModel.id || undefined,
    });

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const result = await piTurn.send(userMsg, controller.signal, (signal, onChunk) =>
        streamChatCompletion({
          mode: aiMode,
          serverModel: aiMode === "server" ? activeCloudModel.id || undefined : undefined,
          customConfig: aiMode === "custom" ? customConfig : undefined,
          accessToken: session?.accessToken,
          messages: prepared.messagesPayload as Parameters<typeof streamChatCompletion>[0]["messages"],
          signal,
          onChunk,
        }),
      );

      if (!isMountedRef.current) return;
      if (abortRef.current === controller) abortRef.current = null;

      const saveTurn = (rawContent: string, partial: boolean) => {
        const savedMessages = persistQuickAskTurn({
          prepared,
          rawContent,
          reasoning: result.reasoning,
          partial,
          text,
          now,
          nextMessages,
          currentChart,
          effectivePartnerChart,
          sourceSignature,
          evidenceOwner,
        });
        setMessages(savedMessages);
        setActiveChatId(prepared.resolvedSessionId);
      };

      if (result.status === "aborted" || controller.signal.aborted) {
        const partialText = (result.text || "").trim();
        if (partialText) saveTurn(partialText, true);
        return;
      }

      if (result.status === "failed") {
        throw result.error instanceof Error ? result.error : new Error("灵枢问策请求失败");
      }

      const finalText = result.text.trim();
      if (!finalText) {
        throw new Error("模型未返回内容，请检查设置后重试");
      }

      saveTurn(finalText, false);
    } catch (err) {
      if (!isMountedRef.current) return;
      if (abortRef.current === controller) abortRef.current = null;
      setError(err instanceof Error ? err.message : "灵枢问策请求失败，请稍后再试。");
    }
  }

  return (
    <Drawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) handleRequestClose();
      }}
      snapPoints={QUICK_ASK_SNAP_POINTS}
      showSwipeHandle
    >
      <DrawerContent
        aria-label="灵枢问策"
        className="xy-quick-ask-drawer bg-xy-surface-raised [&_[data-slot=drawer-swipe-handle]]:h-7 [&_[data-slot=drawer-swipe-handle]]:w-full [&_[data-slot=drawer-swipe-handle]]:touch-none [&_[data-slot=drawer-swipe-handle]]:items-center [&_[data-slot=drawer-swipe-handle]]:justify-center [&_[data-slot=drawer-swipe-handle]]:after:h-1 [&_[data-slot=drawer-swipe-handle]]:after:w-10 [&_[data-slot=drawer-swipe-handle]]:after:bg-xy-text-secondary/55 [&_[data-slot=drawer-swipe-handle]]:after:transition-[width,background-color] [&_[data-slot=drawer-swipe-handle]]:after:duration-(--xy-fast) [&_[data-slot=drawer-swipe-handle]]:active:after:w-13 [&_[data-slot=drawer-swipe-handle]]:active:after:bg-xy-accent [&[data-swiping]_[data-slot=drawer-swipe-handle]]:after:w-13 [&[data-swiping]_[data-slot=drawer-swipe-handle]]:after:bg-xy-accent motion-reduce:[&_[data-slot=drawer-swipe-handle]]:after:transition-none"
        style={{ backdropFilter: "none", WebkitBackdropFilter: "none" }}
      >
        <DrawerHeader className="xy-quick-ask-header">
          <div className="xy-quick-ask-header-main">
            <div className="xy-quick-ask-title-block">
              <span className="xy-quick-ask-context-badge">{badgeText}</span>
              <div className="flex items-center gap-2">
                <DrawerTitle className="xy-quick-ask-title">灵枢问策</DrawerTitle>
                <span className="rounded-full border border-xy-hairline bg-xy-surface-sunken px-2 py-0.5 text-[11px] font-medium text-xy-text-secondary">
                  {activeCloudModel.displayName}
                </span>
              </div>
            </div>
            <div className="xy-quick-ask-header-actions">
              <ShadcnButton
                variant="outline"
                size="sm"
                type="button"
                className="min-h-(--xy-touch) rounded-full px-3.5"
                onClick={handleExpandClick}
              >
                展开全屏
              </ShadcnButton>
              <ShadcnButton
                variant="ghost"
                size="icon-sm"
                type="button"
                className="min-h-(--xy-touch) min-w-(--xy-touch) rounded-full"
                aria-label="关闭灵枢问策"
                onClick={handleRequestClose}
              >
                <Icon name="close" size={16} />
              </ShadcnButton>
            </div>
          </div>
          {expandNotice && (
            <p className="xy-quick-ask-notice" role="status">
              {expandNotice}
            </p>
          )}
        </DrawerHeader>

        <QuickAskBody
          messages={messages}
          isStreaming={isStreaming}
          liveText={piTurn.live?.text}
          chips={chips}
          evidenceOwner={evidenceOwner}
          chartKind={currentChart?.kind}
          error={error}
          onSendPrompt={(chip) => void handleSendPrompt(chip)}
          onLogin={onLogin}
          onOpenCustomConfig={handleOpenCustomConfigClick}
        />

        <div className="xy-quick-ask-composer" data-base-ui-swipe-ignore="">
          <AiPromptComposer
            mode="floating-dock"
            inputRef={composerInputRef}
            sources={[]}
            ids={[]}
            onToggleSource={() => {}}
            busy={false}
            isJobActive={false}
            parent={null}
            onPreparePreview={() => {}}
            preview={null}
            consent={false}
            onSetConsent={() => {}}
            question={draft}
            onSetQuestion={setDraft}
            isStreaming={isStreaming}
            onSendStreamChat={(prompt) => void handleSendPrompt(prompt)}
            onStopStream={handleStopStream}
            canSubmit={false}
            onSubmit={() => {}}
            session={session}
            enterSends={true}
            sendDisabled={false}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export default QuickAskSheet;
