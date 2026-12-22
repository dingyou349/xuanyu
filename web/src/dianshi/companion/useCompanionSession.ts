import { useCallback, useEffect, useRef, useState } from "react";
import {
  AiPreDispatchError,
  resolveCustomApiSelection,
  streamChatCompletion,
  type AiMode,
} from "../../aiModelService";
import { saveDianjiNote } from "../../dianji/dianjiNotesStore";
import { getActiveProfile } from "../../profile/profileManager";
import type { Session } from "../../types";
import {
  buildCompanionHandoffPrompt,
  buildCompanionMessages,
  buildPerspectiveSwitchPrompt,
  clearCachedCompanionTopic,
  companionTopicKey,
  formatCompanionError,
  loadCachedCompanionTopic,
  makeCompanionTurnId,
  PERSPECTIVE_SWITCH_LABELS,
  saveCachedCompanionTopic,
  trimBaseTurnsForRetry,
  waitAbortable,
  type CompanionErrorState,
  type CompanionPerspectiveId,
  type CompanionTurn,
  type DianShiAiCompanionRequest,
} from "./companionTypes";
import { useCompanionModelState } from "./useCompanionModelState";

export interface CompanionRetryOverrides {
  overrideMode?: AiMode;
  overrideServerModel?: string;
  overrideCustomConfig?: ReturnType<typeof resolveCustomApiSelection>;
}

export interface UseCompanionSessionArgs {
  request: DianShiAiCompanionRequest | null;
  session?: Session | null;
  onNotice?: (msg: string) => void;
}

const PERSPECTIVE_NOTE_TAG: Record<CompanionPerspectiveId, string> = {
  plain: "精讲",
  literal: "直译",
  history: "考据",
  natal: "命盘对照",
};

/**
 * 灵枢伴读多轮会话运行时：
 * 管理多轮续聊、4 视角切换、思考过程流式接收、断点保留、同主题缓存恢复与存入案头笔记。
 */
export function useCompanionSession({ request, session, onNotice }: UseCompanionSessionArgs) {
  const modelState = useCompanionModelState(Boolean(request), session);
  const {
    aiMode,
    catalog,
    activeCustomConfig,
    thinkingLevel,
  } = modelState;

  const [perspective, setPerspective] = useState<CompanionPerspectiveId>("plain");
  const [turns, setTurns] = useState<CompanionTurn[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [streamingReasoning, setStreamingReasoning] = useState("");
  const [streamingStartedAt, setStreamingStartedAt] = useState<number | undefined>(undefined);
  const [errorState, setErrorState] = useState<CompanionErrorState | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const turnsRef = useRef<CompanionTurn[]>([]);
  const lastDispatchedKeyRef = useRef<string>("");
  const lastPromptRef = useRef<{ prompt: string; perspective: CompanionPerspectiveId; isInitial: boolean } | null>(null);

  useEffect(() => {
    turnsRef.current = turns;
  }, [turns]);

  const stopStream = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
  }, []);

  const commitTurns = useCallback(
    (req: DianShiAiCompanionRequest | null, nextTurns: CompanionTurn[], nextPerspective: CompanionPerspectiveId) => {
      setTurns(nextTurns);
      turnsRef.current = nextTurns;
      if (req) saveCachedCompanionTopic(companionTopicKey(req), nextTurns, nextPerspective);
    },
    [],
  );

  const sendTurn = useCallback(
    async (
      promptText: string,
      opts: CompanionRetryOverrides & {
        perspective?: CompanionPerspectiveId;
        baseTurns?: CompanionTurn[];
        displayUserText?: string;
        isInitial?: boolean;
      } = {},
    ) => {
      if (!request) return;
      const cleanPrompt = promptText.trim();
      if (!cleanPrompt) return;

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;

      const nextPersp = opts.perspective ?? perspective;
      const usedMode = opts.overrideMode ?? aiMode;
      const usedServerModel =
        opts.overrideServerModel ??
        (usedMode === "server" ? catalog.activeServerModel || catalog.serverModels[0] || undefined : undefined);
      const usedCustom = opts.overrideCustomConfig ?? (usedMode === "custom" ? activeCustomConfig : undefined);
      const usedModelLabel =
        usedMode === "server"
          ? (usedServerModel && catalog.serverModelMeta[usedServerModel]?.displayName) || usedServerModel || "云端模型"
          : usedCustom?.model || "本地伴读";

      const prevTurns = opts.baseTurns ?? turnsRef.current;
      const withUser = opts.isInitial
        ? prevTurns
        : [
            ...prevTurns,
            {
              id: makeCompanionTurnId("u"),
              role: "user" as const,
              content: opts.displayUserText || cleanPrompt,
              perspective: nextPersp,
              createdAt: Date.now(),
            },
          ];
      setTurns(withUser);
      turnsRef.current = withUser;
      setStreaming(true);
      setStreamingText("");
      setStreamingReasoning("");
      setStreamingStartedAt(Date.now());
      setErrorState(null);
      lastPromptRef.current = { prompt: cleanPrompt, perspective: nextPersp, isInitial: Boolean(opts.isInitial) };

      const messages = buildCompanionMessages(
        request,
        nextPersp,
        prevTurns,
        cleanPrompt,
        Boolean(opts.isInitial),
        getActiveProfile(),
      );

      let accText = "";
      let accReason = "";
      const appendTurn = (partial?: boolean) => {
        if (!accText.trim() && partial) return;
        const assistantTurn: CompanionTurn = {
          id: makeCompanionTurnId("a"),
          role: "assistant",
          content: accText.trim(),
          reasoning: accReason.trim() || undefined,
          perspective: nextPersp,
          modelLabel: usedModelLabel,
          createdAt: Date.now(),
          partial,
        };
        commitTurns(request, [...withUser, assistantTurn], nextPersp);
      };

      const preDispatchRetryDelayMs = 450;
      try {
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            await streamChatCompletion({
              mode: usedMode,
              serverModel: usedMode === "server" ? usedServerModel : undefined,
              customConfig: usedMode === "custom" ? usedCustom : undefined,
              accessToken: session?.accessToken,
              sampling:
                thinkingLevel !== "default"
                  ? { temperature: null, topP: null, thinkingLevel }
                  : undefined,
              messages,
              signal: ctrl.signal,
              localHelp:
                "当前处于离线模式，暂未连接模型。你可以点击上方切换到云端或自定义模型，即可体验实时伴读讲解。",
              onChunk: (delta, reasoningDelta) => {
                if (ctrl.signal.aborted) return;
                if (reasoningDelta) {
                  accReason += reasoningDelta;
                  setStreamingReasoning(accReason);
                }
                if (delta) {
                  accText += delta;
                  setStreamingText(accText);
                }
              },
            });
            if (!ctrl.signal.aborted) appendTurn(false);
            break;
          } catch (err: unknown) {
            const canSilentRetry =
              attempt === 0 &&
              !ctrl.signal.aborted &&
              !accText.trim() &&
              !accReason.trim() &&
              err instanceof AiPreDispatchError &&
              err.retryable;
            if (canSilentRetry) {
              const shouldContinue = await waitAbortable(preDispatchRetryDelayMs, ctrl.signal);
              if (shouldContinue) continue;
              return;
            }
            throw err;
          }
        }
      } catch (err: unknown) {
        appendTurn(true);
        if (!ctrl.signal.aborted) {
          setErrorState(formatCompanionError(err, Boolean(accText.trim())));
        }
      } finally {
        if (abortRef.current === ctrl) {
          abortRef.current = null;
          setStreaming(false);
          setStreamingText("");
          setStreamingReasoning("");
          setStreamingStartedAt(undefined);
        }
      }
    },
    [
      request,
      perspective,
      aiMode,
      catalog.activeServerModel,
      catalog.serverModels,
      catalog.serverModelMeta,
      activeCustomConfig,
      session?.accessToken,
      thinkingLevel,
      commitTurns,
    ],
  );

  // 打开新主题时：缓存命中则秒恢复，否则等云端目录就绪后立即发首轮伴读
  useEffect(() => {
    if (!request) {
      abortRef.current?.abort();
      abortRef.current = null;
      lastDispatchedKeyRef.current = "";
      return;
    }
    const key = companionTopicKey(request);
    if (lastDispatchedKeyRef.current === key) return;

    const cached = loadCachedCompanionTopic(key);
    if (cached && cached.turns.length > 0) {
      lastDispatchedKeyRef.current = key;
      setPerspective(cached.perspective);
      setTurns(cached.turns);
      turnsRef.current = cached.turns;
      setErrorState(null);
      return;
    }

    if (aiMode === "server" && catalog.isSyncingServerCatalog && !catalog.activeServerModel && catalog.serverModels.length === 0) {
      return;
    }

    lastDispatchedKeyRef.current = key;
    const initPersp = request.initialPerspective ?? "plain";
    setPerspective(initPersp);
    setTurns([]);
    turnsRef.current = [];
    void sendTurn(request.prompt, { perspective: initPersp, baseTurns: [], isInitial: true });
  }, [request, aiMode, catalog.isSyncingServerCatalog, catalog.activeServerModel, catalog.serverModels.length, sendTurn]);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  const switchPerspective = useCallback(
    (next: CompanionPerspectiveId) => {
      if (!request || next === perspective || streaming) return;
      setPerspective(next);
      void sendTurn(buildPerspectiveSwitchPrompt(next, request), {
        perspective: next,
        displayUserText: PERSPECTIVE_SWITCH_LABELS[next],
      });
    },
    [request, perspective, streaming, sendTurn],
  );

  const retryLast = useCallback(
    (overrides?: CompanionRetryOverrides) => {
      if (!request || streaming) return;
      const last = lastPromptRef.current;
      if (last) {
        void sendTurn(last.prompt, {
          ...overrides,
          perspective: last.perspective,
          baseTurns: trimBaseTurnsForRetry(turnsRef.current, last.isInitial),
          isInitial: last.isInitial,
        });
        return;
      }
      void sendTurn(request.prompt, { ...overrides, perspective, baseTurns: [], isInitial: true });
    },
    [request, streaming, perspective, sendTurn],
  );

  const clearConversation = useCallback(() => {
    if (!request) return;
    stopStream();
    clearCachedCompanionTopic(companionTopicKey(request));
    setTurns([]);
    turnsRef.current = [];
    setErrorState(null);
    void sendTurn(request.prompt, { perspective, baseTurns: [], isInitial: true });
  }, [request, stopStream, perspective, sendTurn]);

  const saveTurnToNotes = useCallback(
    (turn: CompanionTurn) => {
      if (!request || !turn.content.trim()) return false;
      const result = saveDianjiNote({
        book: request.bookId || `companion:${request.label.slice(0, 60)}`,
        chapter: request.chapter ?? 0,
        title: request.bookTitle || request.label,
        chapterTitle: request.chapterTitle || "灵枢伴读摘记",
        paraNo: request.paraNo ?? 0,
        color: "blue",
        tags: ["灵枢伴读", PERSPECTIVE_NOTE_TAG[perspective]],
        note: `${request.quote ? `【原文】${request.quote.slice(0, 180)}\n\n` : ""}${turn.content.trim().slice(0, 1750)}`,
      });
      if (result.ok) {
        commitTurns(
          request,
          turnsRef.current.map((t) => (t.id === turn.id ? { ...t, savedNote: true } : t)),
          perspective,
        );
        onNotice?.("已存入「案头 · 我的案头」笔记");
        return true;
      }
      onNotice?.(result.full ? "案头笔记数量已达上限，请先清理部分旧笔记" : "保存笔记失败，请稍后重试");
      return false;
    },
    [request, perspective, commitTurns, onNotice],
  );

  const buildHandoffPrompt = useCallback(
    () => (request ? buildCompanionHandoffPrompt(request, turnsRef.current) : ""),
    [request],
  );

  return {
    ...modelState,
    perspective,
    turns,
    streaming,
    streamingText,
    streamingReasoning,
    streamingStartedAt,
    errorState,
    sendFollowup: (text: string) => void sendTurn(text),
    switchPerspective,
    retryLast,
    stopStream,
    clearConversation,
    saveTurnToNotes,
    buildHandoffPrompt,
  };
}
