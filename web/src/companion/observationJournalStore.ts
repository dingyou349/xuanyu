import { useEffect, useState } from "react";
import { getSession } from "../api";
import { formatLocalDateStr } from "./dailyRhythmEngine";

export type DailyMood = "smooth" | "steady" | "bumpy";
export type JournalVerdict = "accurate" | "partial" | "miss";
export type JournalEntrySource = "daily_draw" | "ai_turn" | "chart_note";

export interface DailyCheckInRecord {
  date: string;
  profileId: string;
  mood: DailyMood;
  note?: string;
  rhythmTitle: string;
  drawnCardTitle?: string;
  updatedAt: number;
}

export interface JournalEntryRecord {
  id: string;
  sourceKey?: string;
  date: string;
  profileId: string;
  source: JournalEntrySource;
  title: string;
  summary: string;
  prompt?: string;
  verdict?: JournalVerdict;
  verdictNote?: string;
  createdAt: number;
}

export interface ObservationJournalState {
  checkIns: DailyCheckInRecord[];
  entries: JournalEntryRecord[];
}

export const MOOD_META: Record<DailyMood, { label: string; short: string; hint: string }> = {
  smooth: { label: "顺遂", short: "顺", hint: "思路顺畅、推进省力" },
  steady: { label: "平稳", short: "平", hint: "波澜不大、按部就班" },
  bumpy: { label: "有阻", short: "阻", hint: "偶有卡顿、适合慢半拍" },
};

export const VERDICT_META: Record<JournalVerdict, { label: string }> = {
  accurate: { label: "吻合" },
  partial: { label: "半准" },
  miss: { label: "有偏差" },
};

const LEGACY_STORAGE_KEY = "xuanyu.observation.journal.v1";
const STORAGE_KEY_PREFIX = "xuanyu.observation.journal.v2.";
export const JOURNAL_CHANGED_EVENT = "xuanyu:journal-changed";
const MAX_CHECKINS = 180;
const MAX_ENTRIES = 120;

const EMPTY_STATE: ObservationJournalState = { checkIns: [], entries: [] };

function journalStorageKey(ownerOverride?: string | null): string {
  const owner = ownerOverride !== undefined ? (ownerOverride || "").trim() : (getSession()?.user?.id || "").trim();
  return owner ? `${STORAGE_KEY_PREFIX}account.${encodeURIComponent(owner)}` : `${STORAGE_KEY_PREFIX}anonymous`;
}

function parseJournalJson(raw: string | null): ObservationJournalState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ObservationJournalState>;
    return {
      checkIns: Array.isArray(parsed.checkIns) ? parsed.checkIns : [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
    };
  } catch {
    return null;
  }
}

export function readObservationJournal(ownerOverride?: string | null): ObservationJournalState {
  if (typeof window === "undefined") return EMPTY_STATE;
  try {
    const key = journalStorageKey(ownerOverride);
    const parsed = parseJournalJson(window.localStorage.getItem(key));
    if (parsed) return parsed;
    // One-time legacy read strictly for anonymous local sessions (never bleed legacy global data into signed-in accounts).
    const isAnonymous = key.endsWith(".anonymous");
    if (isAnonymous) {
      const legacy = parseJournalJson(window.localStorage.getItem(LEGACY_STORAGE_KEY));
      if (legacy) return legacy;
    }
    return EMPTY_STATE;
  } catch {
    return EMPTY_STATE;
  }
}

function writeObservationJournal(
  next: ObservationJournalState,
  ownerOverride?: string | null,
): ObservationJournalState {
  if (typeof window !== "undefined") {
    try {
      const key = journalStorageKey(ownerOverride);
      window.localStorage.setItem(key, JSON.stringify(next));
      if (key.endsWith(".anonymous")) {
        window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      }
      window.dispatchEvent(new CustomEvent(JOURNAL_CHANGED_EVENT));
    } catch {
      /* ignore storage quota failures */
    }
  }
  return next;
}

export function replaceObservationJournal(
  next: ObservationJournalState,
  ownerOverride?: string | null,
): ObservationJournalState {
  return writeObservationJournal(
    {
      checkIns: next.checkIns.slice(0, MAX_CHECKINS),
      entries: next.entries.slice(0, MAX_ENTRIES),
    },
    ownerOverride,
  );
}

/** Notify active journal views when the signed-in account changes or logs out. */
export function notifyObservationJournalAccountChanged(): void {
  if (typeof window === "undefined") return;
  try {
    window.dispatchEvent(new CustomEvent(JOURNAL_CHANGED_EVENT));
  } catch {
    /* ignore */
  }
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return formatLocalDateStr(dt);
}

export function getJournalStreak(
  state: ObservationJournalState = readObservationJournal(),
  todayStr: string = formatLocalDateStr(),
): number {
  const dates = new Set(state.checkIns.map((item) => item.date));
  if (dates.size === 0) return 0;
  let cursor = dates.has(todayStr) ? todayStr : shiftDateStr(todayStr, -1);
  if (!dates.has(cursor)) return 0;
  let streak = 0;
  while (dates.has(cursor)) {
    streak += 1;
    cursor = shiftDateStr(cursor, -1);
  }
  return streak;
}

export function getTodayCheckIn(
  state: ObservationJournalState = readObservationJournal(),
  dateStr: string = formatLocalDateStr(),
): DailyCheckInRecord | null {
  return state.checkIns.find((item) => item.date === dateStr) ?? null;
}

export function recordDailyCheckIn(input: {
  date?: string;
  profileId?: string;
  mood: DailyMood;
  note?: string;
  rhythmTitle: string;
  drawnCardTitle?: string;
}): DailyCheckInRecord {
  const date = input.date || formatLocalDateStr();
  const state = readObservationJournal();
  const record: DailyCheckInRecord = {
    date,
    profileId: input.profileId || "default",
    mood: input.mood,
    note: input.note?.trim() || undefined,
    rhythmTitle: input.rhythmTitle,
    drawnCardTitle: input.drawnCardTitle,
    updatedAt: Date.now(),
  };
  const nextCheckIns = [record, ...state.checkIns.filter((item) => item.date !== date)]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_CHECKINS);
  writeObservationJournal({ ...state, checkIns: nextCheckIns });
  return record;
}

export function saveJournalEntry(input: {
  sourceKey?: string;
  date?: string;
  profileId?: string;
  source: JournalEntrySource;
  title: string;
  summary: string;
  prompt?: string;
}): JournalEntryRecord {
  const state = readObservationJournal();
  if (input.sourceKey) {
    const existing = state.entries.find((item) => item.sourceKey === input.sourceKey);
    if (existing) return existing;
  }
  const created: JournalEntryRecord = {
    id: `j-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    sourceKey: input.sourceKey,
    date: input.date || formatLocalDateStr(),
    profileId: input.profileId || "default",
    source: input.source,
    title: input.title.trim().slice(0, 80),
    summary: input.summary.trim().slice(0, 420),
    prompt: input.prompt?.trim() || undefined,
    createdAt: Date.now(),
  };
  const nextEntries = [created, ...state.entries].slice(0, MAX_ENTRIES);
  writeObservationJournal({ ...state, entries: nextEntries });
  return created;
}

export function hasJournalSourceKey(
  sourceKey: string,
  state: ObservationJournalState = readObservationJournal(),
): boolean {
  return state.entries.some((item) => item.sourceKey === sourceKey);
}

export function updateJournalVerdict(
  entryId: string,
  verdict: JournalVerdict,
  verdictNote?: string,
): void {
  const state = readObservationJournal();
  const nextEntries = state.entries.map((item) =>
    item.id === entryId
      ? { ...item, verdict, verdictNote: verdictNote !== undefined ? verdictNote.trim() || undefined : item.verdictNote }
      : item,
  );
  writeObservationJournal({ ...state, entries: nextEntries });
}

export function removeJournalEntry(entryId: string): void {
  const state = readObservationJournal();
  writeObservationJournal({
    ...state,
    entries: state.entries.filter((item) => item.id !== entryId),
  });
}

export function getJournalStats(
  state: ObservationJournalState = readObservationJournal(),
  todayStr: string = formatLocalDateStr(),
) {
  const reviewed = state.entries.filter((item) => Boolean(item.verdict));
  const weighted = reviewed.reduce(
    (sum, item) => sum + (item.verdict === "accurate" ? 1 : item.verdict === "partial" ? 0.5 : 0),
    0,
  );
  return {
    streakDays: getJournalStreak(state, todayStr),
    totalCheckIns: state.checkIns.length,
    totalEntries: state.entries.length,
    reviewedEntries: reviewed.length,
    accuratePercent: reviewed.length > 0 ? Math.round((weighted / reviewed.length) * 100) : null,
  };
}

export function useObservationJournal(): ObservationJournalState {
  const [state, setState] = useState<ObservationJournalState>(() => readObservationJournal());
  useEffect(() => {
    const sync = () => setState(readObservationJournal());
    window.addEventListener(JOURNAL_CHANGED_EVENT, sync);
    window.addEventListener("xuanyu:session", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(JOURNAL_CHANGED_EVENT, sync);
      window.removeEventListener("xuanyu:session", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return state;
}
