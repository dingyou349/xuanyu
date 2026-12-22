import { apiV2, getSession, getSessionGeneration, isSessionCurrent } from "../api";
import { cloudAccountEnabled, cloudArchivesEnabled } from "../cloudCapabilities";
import {
  MOOD_META,
  readObservationJournal,
  replaceObservationJournal,
  VERDICT_META,
  type DailyCheckInRecord,
  type JournalEntryRecord,
  type ObservationJournalState,
} from "./observationJournalStore";

export type JournalSyncStatus = "local" | "syncing" | "synced" | "error";

export interface JournalSyncResult {
  state: ObservationJournalState;
  status: JournalSyncStatus;
  updatedAt?: string;
}

interface RemoteJournalSnapshot {
  version: number;
  payload?: Partial<ObservationJournalState>;
  updatedAt?: string;
}

export function mergeObservationJournals(
  local: ObservationJournalState,
  remote: Partial<ObservationJournalState> | null | undefined,
): ObservationJournalState {
  const checkInMap = new Map<string, DailyCheckInRecord>();
  for (const item of local.checkIns) {
    if (item?.date) checkInMap.set(item.date, item);
  }
  for (const item of remote?.checkIns || []) {
    if (!item?.date) continue;
    const prev = checkInMap.get(item.date);
    if (!prev || (item.updatedAt || 0) >= (prev.updatedAt || 0)) {
      checkInMap.set(item.date, item);
    }
  }
  const checkIns = [...checkInMap.values()].sort((a, b) => b.date.localeCompare(a.date));

  const entryMap = new Map<string, JournalEntryRecord>();
  for (const item of local.entries) {
    if (item?.id) entryMap.set(item.id, item);
  }
  for (const item of remote?.entries || []) {
    if (!item?.id) continue;
    const prev = entryMap.get(item.id);
    if (!prev) {
      entryMap.set(item.id, item);
    } else if (!prev.verdict && item.verdict) {
      entryMap.set(item.id, { ...prev, ...item });
    } else if ((item.createdAt || 0) > (prev.createdAt || 0)) {
      entryMap.set(item.id, item);
    }
  }
  const entries = [...entryMap.values()].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  return { checkIns, entries };
}

export async function syncObservationJournalCloud(): Promise<JournalSyncResult> {
  const session = getSession();
  const owner = session?.user?.id?.trim() || "";
  const local = readObservationJournal(owner || null);
  if (!session?.accessToken || !owner || !cloudAccountEnabled() || !cloudArchivesEnabled()) {
    return { state: local, status: "local" };
  }
  const generation = getSessionGeneration();
  const stillSameAccount = () =>
    isSessionCurrent(generation) && (getSession()?.user?.id?.trim() || "") === owner;

  try {
    const fetched = await apiV2<{ journal: RemoteJournalSnapshot }>("/me/observation-journal");
    if (!stillSameAccount()) {
      return { state: readObservationJournal(), status: "local" };
    }
    const merged = mergeObservationJournals(local, fetched.journal?.payload);
    const saved = await apiV2<{ journal: RemoteJournalSnapshot }>(
      "/me/observation-journal",
      "PUT",
      { payload: merged },
    );
    if (!stillSameAccount()) {
      return { state: readObservationJournal(), status: "local" };
    }
    const finalState = mergeObservationJournals(merged, saved.journal?.payload);
    replaceObservationJournal(finalState, owner);
    return {
      state: finalState,
      status: "synced",
      updatedAt: saved.journal?.updatedAt,
    };
  } catch {
    return { state: stillSameAccount() ? local : readObservationJournal(), status: "error" };
  }
}

export function buildJournalMarkdown(state: ObservationJournalState): string {
  const lines: string[] = [
    "# 玄语 · 我的观象手账",
    "",
    `导出时间：${new Date().toLocaleString("zh-CN")}`,
    `体感记录：${state.checkIns.length} 天 · 收藏复盘：${state.entries.length} 条`,
    "",
  ];
  if (state.checkIns.length > 0) {
    lines.push("## 每日体感节律", "");
    for (const item of state.checkIns) {
      const moodLabel = MOOD_META[item.mood]?.label || item.mood;
      lines.push(`- **${item.date}** · ${moodLabel} · ${item.rhythmTitle}${item.note ? ` —— ${item.note}` : ""}`);
    }
    lines.push("");
  }
  if (state.entries.length > 0) {
    lines.push("## 收藏与准验复盘", "");
    for (const entry of state.entries) {
      const src = entry.source === "daily_draw" ? "今日一签" : entry.source === "ai_turn" ? "问策解盘" : "排盘笔记";
      const verdict = entry.verdict ? `【复盘：${VERDICT_META[entry.verdict].label}】` : "【待复盘】";
      lines.push(`### ${entry.date} · ${entry.title} ${verdict}`);
      lines.push(`来源：${src}`);
      lines.push("");
      lines.push(entry.summary);
      if (entry.verdictNote) {
        lines.push("", `> 复盘备注：${entry.verdictNote}`);
      }
      lines.push("");
    }
  }
  return lines.join("\n");
}

export function downloadJournalMarkdown(state: ObservationJournalState): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const md = buildJournalMarkdown(state);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `玄语观象手账-${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
