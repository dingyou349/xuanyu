import { api, getSession, getSessionGeneration, isSessionCurrent } from "../../api";
import {
  getChatSessions,
  upsertChatSession,
  type ChatMessage,
  type ChatSession,
} from "../../aiModelService";
import type { AgentConversationTurn } from "../agent/types";
import type { AiConversationSync, ConversationTransport } from "../aiConversationSync";
import { createAiWorkspaceId } from "../aiWorkspaceStore";
import { PERSONAL_SESSION_LIMIT } from "../personalStyleLayers";
import { notifySessionsUpdated } from "../../mobile/mobileHomeBridge";

export function createSyncStorageAdapter() {
  return {
    getItem: (key: string) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    },
    setItem: (key: string, value: string) => {
      localStorage.setItem(key, value);
    },
    removeItem: (key: string) => {
      localStorage.removeItem(key);
    },
    keys: () => {
      try {
        return Object.keys(localStorage);
      } catch {
        return [];
      }
    },
  };
}

export function createConversationTransport(
  owner?: string,
  generation: number = getSessionGeneration(),
): ConversationTransport {
  const assertSessionBound = () => {
    if (!isSessionCurrent(generation)) {
      throw new Error("会话已变更，已中止旧账号对话同步");
    }
    const activeOwner = getSession()?.user?.id || "";
    if (!activeOwner || (owner && activeOwner !== owner)) {
      throw new Error("账号已切换，已阻止跨账号对话同步");
    }
  };
  return {
    list: async () => {
      assertSessionBound();
      return api<Array<{ revision: number; session: ChatSession }>>("/ai/conversations", "GET", undefined, true);
    },
    save: async (session, expectedRevision) => {
      assertSessionBound();
      return api<{ revision: number; session: ChatSession }>(
        `/ai/conversations/${encodeURIComponent(session.id)}`,
        "POST",
        { session, expectedRevision },
        true,
      );
    },
  };
}

export interface PersistTurnsMeta {
  subjectName?: string;
  partnerName?: string;
  modelInfo?: ChatMessage["modelInfo"];
  baseSessionId?: string | null;
  baseMessageIds?: string[];
}

export function persistTurnsToStorage(params: {
  turns: AgentConversationTurn[];
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  sync: AiConversationSync | null;
  meta?: string | PersistTurnsMeta;
}): ChatSession[] | null {
  const { turns, activeChatId, setActiveChatId, sync, meta } = params;
  const resolvedMeta: PersistTurnsMeta | undefined =
    typeof meta === "string" ? { subjectName: meta } : meta;
  const completed = turns.filter((t) => t.status === "done" || t.status === "partial");
  if (!completed.length) return null;

  const targetId = resolvedMeta?.baseSessionId ?? activeChatId ?? createAiWorkspaceId("conversation");
  if (!activeChatId) setActiveChatId(targetId);

  const mountedSources: ChatMessage["mountedSources"] | undefined = resolvedMeta?.subjectName
    ? {
        self: resolvedMeta.subjectName,
        ...(resolvedMeta.partnerName ? { partner: resolvedMeta.partnerName } : {}),
      }
    : undefined;

  const generatedMessages: ChatMessage[] = completed.flatMap<ChatMessage>((t) => [
    {
      id: `${t.id}-u`,
      role: "user",
      content: t.query,
      createdAt: t.createdAt,
      ...(mountedSources ? { mountedSources } : {}),
    },
    {
      id: `${t.id}-a`,
      role: "assistant",
      content: t.markdown,
      createdAt: t.createdAt,
      ...(t.status === "partial" ? { partial: true, interruption: { userId: `${t.id}-u`, state: "failed" as const } } : {}),
      ...(t.reasoning ? { reasoning: t.reasoning } : {}),
      ...(resolvedMeta?.modelInfo ? { modelInfo: resolvedMeta.modelInfo } : {}),
    },
  ]);

  const currentPool = sync ? sync.snapshot().sessions : getChatSessions();
  const previous = currentPool.find((item) => item.id === targetId);
  const baseSet = resolvedMeta?.baseMessageIds ? new Set(resolvedMeta.baseMessageIds) : null;
  const divergedExternally = Boolean(
    previous && baseSet && previous.messages.some((m) => !baseSet.has(m.id)),
  );
  const id = divergedExternally ? createAiWorkspaceId("conversation") : targetId;
  const effectivePrev = divergedExternally ? undefined : previous;
  const generatedIds = new Set(generatedMessages.map((m) => m.id));
  const preservedPrefix = (effectivePrev?.messages ?? []).filter((m) => !generatedIds.has(m.id));
  const messages = [...preservedPrefix, ...generatedMessages];

  const nextSession: ChatSession = {
    ...effectivePrev,
    id,
    title:
      effectivePrev?.title ||
      completed[0].query.slice(0, 40) ||
      `${resolvedMeta?.subjectName || "灵枢"}问策`,
    createdAt: effectivePrev?.createdAt ?? Date.now(),
    updatedAt: Date.now(),
    messages,
  };
  if (sync) {
    if (sync.save(nextSession)) {
      notifySessionsUpdated();
      void sync.synchronize();
    }
    return null;
  }
  if (upsertChatSession(nextSession)) {
    notifySessionsUpdated();
    return getChatSessions();
  }
  return null;
}

export function saveSessionPersonaToStorage(params: {
  personaText: string;
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  sync: AiConversationSync | null;
}): { ok: boolean; sessions?: ChatSession[]; warning?: string; error?: string } {
  const { personaText, activeChatId, setActiveChatId, sync } = params;
  const clean = personaText.trim().slice(0, PERSONAL_SESSION_LIMIT);
  const currentPool = sync ? sync.snapshot().sessions : getChatSessions();
  const target =
    (activeChatId ? currentPool.find((item) => item.id === activeChatId) : undefined) ??
    currentPool.find((item) => !item.archived);
  const id = target?.id ?? activeChatId ?? createAiWorkspaceId("conversation");
  if (!activeChatId) setActiveChatId(id);

  const nextSession: ChatSession = {
    ...(target ?? {
      id,
      title: "灵枢问策",
      createdAt: Date.now(),
      messages: [],
    }),
    updatedAt: Date.now(),
    ...(clean ? { persona: clean } : {}),
  };
  if (!clean) delete nextSession.persona;

  if (sync) {
    const ok = sync.save(nextSession);
    if (!ok) return { ok: false, error: "会话口径保存失败，请检查本机存储后重试。" };
    const snap = sync.snapshot();
    void sync.synchronize();
    if (snap.status === "storage-error") {
      return {
        ok: true,
        warning: "会话索引写入失败，但口径已留在恢复记录中，下次打开可自动恢复。",
      };
    }
    return { ok: true };
  }

  const ok = upsertChatSession(nextSession);
  if (!ok) return { ok: false, error: "会话口径保存失败，请检查本机存储后重试。" };
  return { ok: true, sessions: getChatSessions() };
}

export function updateSessionMetaInStorage(params: {
  patch: Partial<Pick<ChatSession, "mountReferenceIds" | "sessionSystemPrompt" | "compact">>;
  activeChatId: string | null;
  setActiveChatId: (id: string | null) => void;
  sync: AiConversationSync | null;
  baseUpdatedAt?: number;
}): ChatSession[] | null {
  const { patch, activeChatId, setActiveChatId, sync, baseUpdatedAt } = params;
  const currentPool = sync ? sync.snapshot().sessions : getChatSessions();
  const target = activeChatId ? currentPool.find((item) => item.id === activeChatId) : undefined;
  const externalDiverged = Boolean(
    target && baseUpdatedAt !== undefined && target.updatedAt !== baseUpdatedAt,
  );
  const id = externalDiverged
    ? createAiWorkspaceId("conversation")
    : (target?.id ?? activeChatId ?? createAiWorkspaceId("conversation"));
  const effectiveTarget = externalDiverged ? undefined : target;
  if (activeChatId !== id) setActiveChatId(id);

  const nextSession: ChatSession = {
    ...(effectiveTarget ?? {
      id,
      title: target?.title || "灵枢问策",
      createdAt: Date.now(),
      messages: target?.messages ?? [],
    }),
    updatedAt: Date.now(),
    ...patch,
  };
  if (patch.compact === undefined && "compact" in patch) {
    delete nextSession.compact;
  }

  if (sync) {
    if (sync.save(nextSession)) void sync.synchronize();
    return null;
  }
  if (upsertChatSession(nextSession)) {
    return getChatSessions();
  }
  return null;
}

export function forkSessionInStorage(params: {
  sourceSession: ChatSession;
  upToTurnId?: string;
  setActiveChatId: (id: string | null) => void;
  sync: AiConversationSync | null;
}): { ok: true; branch: ChatSession; sessions: ChatSession[] | null } | { ok: false; error: string } {
  const { sourceSession, upToTurnId, setActiveChatId, sync } = params;
  const sourceMessages = sourceSession.messages;
  let endIndex = sourceMessages.length;
  if (upToTurnId) {
    const cleanId = upToTurnId.replace(/-u$/, "");
    const foundIdx = sourceMessages.findIndex(
      (m) => m.id === upToTurnId || m.id === cleanId || m.id === `${cleanId}-u`,
    );
    if (foundIdx >= 0) {
      const exactUserMessage = sourceMessages[foundIdx].id === upToTurnId;
      endIndex =
        !exactUserMessage &&
        sourceMessages[foundIdx].role === "user" &&
        sourceMessages[foundIdx + 1]?.role === "assistant"
          ? foundIdx + 2
          : foundIdx + 1;
    }
  }
  const sliced = sourceMessages.slice(0, endIndex);
  const idMap = new Map<string, string>();
  const remapped = sliced.map((msg) => {
    const newId = createAiWorkspaceId("msg");
    idMap.set(msg.id, newId);
    return { ...msg, id: newId };
  }).map((msg) => {
    const copy = { ...msg };
    if (copy.rewriteOf && idMap.has(copy.rewriteOf)) copy.rewriteOf = idMap.get(copy.rewriteOf);
    else delete copy.rewriteOf;
    if (copy.supersededBy && idMap.has(copy.supersededBy)) copy.supersededBy = idMap.get(copy.supersededBy);
    else delete copy.supersededBy;
    return copy;
  });
  const mappedThrough = sourceSession.compact?.throughId
    ? idMap.get(sourceSession.compact.throughId)
    : undefined;
  const branchId = createAiWorkspaceId("conversation");
  const branch: ChatSession = {
    ...sourceSession,
    id: branchId,
    title: `${sourceSession.title || "灵枢问策"}（分支）`,
    parentConversationId: sourceSession.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: remapped,
  };
  if (mappedThrough && sourceSession.compact) {
    branch.compact = { ...sourceSession.compact, throughId: mappedThrough };
  } else {
    delete branch.compact;
  }
  try {
    if (sync) {
      const ok = sync.save(branch);
      if (!ok) return { ok: false, error: "分支保存失败，原对话未改动。" };
      void sync.synchronize();
      setActiveChatId(branch.id);
      return { ok: true, branch, sessions: null };
    }
    const ok = upsertChatSession(branch);
    if (!ok) return { ok: false, error: "分支保存失败，原对话未改动。" };
    setActiveChatId(branch.id);
    return { ok: true, branch, sessions: getChatSessions() };
  } catch {
    return { ok: false, error: "分支保存失败，本机存储空间不足或受限。" };
  }
}

export function rewindSessionInStorage(params: {
  sourceSession: ChatSession;
  removeFromIndex: number;
  baseMessageIds: string[];
  baseUpdatedAt: number;
  sync: AiConversationSync | null;
}): { ok: true; updatedMain: ChatSession; sessions: ChatSession[] | null } | { ok: false; error: string } {
  const { sourceSession, removeFromIndex, baseMessageIds, baseUpdatedAt, sync } = params;
  const readCurrentMain = (): ChatSession | undefined =>
    sync
      ? sync.snapshot().sessions.find((s) => s.id === sourceSession.id)
      : getChatSessions().find((s) => s.id === sourceSession.id);
  const matchesBase = (candidate: ChatSession | undefined): candidate is ChatSession =>
    Boolean(
      candidate &&
        candidate.updatedAt === baseUpdatedAt &&
        candidate.messages.length === baseMessageIds.length &&
        candidate.messages.every((m, idx) => m.id === baseMessageIds[idx]),
    );

  const beforeBackup = readCurrentMain();
  if (!matchesBase(beforeBackup)) {
    return { ok: false, error: "对话已变化，请关闭窗口确认最新消息后再回退。" };
  }

  const backupIdMap = new Map<string, string>();
  const backupMessages = beforeBackup.messages
    .map((m) => {
      const nextId = createAiWorkspaceId("msg");
      backupIdMap.set(m.id, nextId);
      return { ...m, id: nextId };
    })
    .map((m) => {
      const copy = { ...m };
      if (copy.rewriteOf && backupIdMap.has(copy.rewriteOf)) copy.rewriteOf = backupIdMap.get(copy.rewriteOf);
      else delete copy.rewriteOf;
      if (copy.supersededBy && backupIdMap.has(copy.supersededBy)) copy.supersededBy = backupIdMap.get(copy.supersededBy);
      else delete copy.supersededBy;
      return copy;
    });
  const mappedThrough = beforeBackup.compact?.throughId ? backupIdMap.get(beforeBackup.compact.throughId) : undefined;
  const backupSession: ChatSession = {
    ...beforeBackup,
    id: createAiWorkspaceId("conversation"),
    title: `${beforeBackup.title || "灵枢问策"}（回退前备份）`,
    parentConversationId: beforeBackup.id,
    createdAt: Date.now(),
    updatedAt: Date.now(),
    messages: backupMessages,
  };
  if (mappedThrough && beforeBackup.compact) {
    backupSession.compact = { ...beforeBackup.compact, throughId: mappedThrough };
  } else {
    delete backupSession.compact;
  }

  try {
    const backupOk = sync ? sync.save(backupSession) : upsertChatSession(backupSession);
    if (!backupOk) {
      return { ok: false, error: "回退未完成：无法保存回退前备份，原对话未改动。" };
    }
  } catch {
    return { ok: false, error: "回退未完成：备份写入失败，原对话未改动。" };
  }

  const afterBackup = readCurrentMain();
  if (!matchesBase(afterBackup)) {
    return { ok: false, error: "对话已变化，停止回退以保留最新消息。" };
  }

  const retainedRaw = afterBackup.messages.slice(0, Math.max(0, removeFromIndex));
  const retainedIds = new Set(retainedRaw.map((m) => m.id));
  const retained = retainedRaw.map((msg) => {
    if (msg.supersededBy && !retainedIds.has(msg.supersededBy)) {
      const nextMsg = { ...msg };
      delete nextMsg.supersededBy;
      return nextMsg;
    }
    return msg;
  });
  const compactIndex = afterBackup.compact
    ? afterBackup.messages.findIndex((m) => m.id === afterBackup.compact?.throughId)
    : -1;
  const keepCompact = compactIndex >= 0 && compactIndex < removeFromIndex;
  const updatedMain: ChatSession = {
    ...afterBackup,
    messages: retained,
    updatedAt: Date.now(),
  };
  if (keepCompact && afterBackup.compact) {
    updatedMain.compact = afterBackup.compact;
  } else {
    delete updatedMain.compact;
  }

  try {
    if (sync) {
      const ok = sync.save(updatedMain);
      if (!ok) return { ok: false, error: "回退未完成：已保留完整备份，原对话未改动。" };
      void sync.synchronize();
      return { ok: true, updatedMain, sessions: null };
    }
    const ok = upsertChatSession(updatedMain);
    if (!ok) return { ok: false, error: "回退未完成：已保留完整备份，原对话未改动。" };
    return { ok: true, updatedMain, sessions: getChatSessions() };
  } catch {
    return { ok: false, error: "回退未完成：已保留完整备份，原对话未改动。" };
  }
}
