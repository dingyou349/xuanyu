import { navigateAppPath } from "../routes/router";
import { savePendingChartDraft } from "../pages/community/communityApi";
import type { UserProfile } from "../profile/profileManager";

export interface DianjiSheetItem {
  id: string;
  bookId: string;
  bookTitle: string;
  chapter: number;
  chapterTitle: string;
  paragraph: number;
  excerpt: string;
  note?: string;
  addedAt: number;
}

export interface DianjiSourceSheet {
  id: string;
  title: string;
  description?: string;
  items: DianjiSheetItem[];
  includeProfileSummary?: boolean;
  updatedAt: number;
}

const STORAGE_KEY = "xuanyu.dianji.sourceSheets.v1";
export const DIANJI_SHEETS_CHANGED_EVENT = "xuanyu:dianji-sheets-changed";

function notifySheetsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(DIANJI_SHEETS_CHANGED_EVENT));
  }
}

export function listSourceSheets(): DianjiSourceSheet[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DianjiSourceSheet[]) : [];
  } catch {
    return [];
  }
}

function saveSourceSheets(sheets: DianjiSourceSheet[]): DianjiSourceSheet[] {
  const trimmed = sheets.slice(0, 30);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trimmed));
      notifySheetsChanged();
    } catch {
      /* ignore */
    }
  }
  return trimmed;
}

export function ensureDefaultSourceSheet(): DianjiSourceSheet {
  const existing = listSourceSheets();
  if (existing.length > 0) return existing[0];
  return createSourceSheet("我的专题研习札记单");
}

export function createSourceSheet(title: string, description = ""): DianjiSourceSheet {
  const clean = title.trim().slice(0, 60) || "未命名专题研习单";
  const created: DianjiSourceSheet = {
    id: `sheet-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: clean,
    description: description.trim() || undefined,
    items: [],
    includeProfileSummary: false,
    updatedAt: Date.now(),
  };
  saveSourceSheets([created, ...listSourceSheets()]);
  return created;
}

export function updateSourceSheetMeta(
  sheetId: string,
  patch: Partial<Pick<DianjiSourceSheet, "title" | "description" | "includeProfileSummary">>,
): DianjiSourceSheet | null {
  const list = listSourceSheets();
  let updated: DianjiSourceSheet | null = null;
  const next = list.map((sheet) => {
    if (sheet.id !== sheetId) return sheet;
    updated = { ...sheet, ...patch, updatedAt: Date.now() };
    return updated;
  });
  if (updated) saveSourceSheets(next);
  return updated;
}

export function deleteSourceSheet(sheetId: string): void {
  saveSourceSheets(listSourceSheets().filter((s) => s.id !== sheetId));
}

export function addItemToSourceSheet(
  sheetId: string,
  item: Omit<DianjiSheetItem, "id" | "addedAt">,
): { sheet: DianjiSourceSheet; duplicate: boolean } {
  let list = listSourceSheets();
  if (!list.some((s) => s.id === sheetId)) {
    const fallback = ensureDefaultSourceSheet();
    sheetId = fallback.id;
    list = listSourceSheets();
  }
  let duplicate = false;
  let targetSheet = list[0];
  const next = list.map((sheet) => {
    if (sheet.id !== sheetId) return sheet;
    const exists = sheet.items.some(
      (x) =>
        x.bookId === item.bookId &&
        x.chapter === item.chapter &&
        x.paragraph === item.paragraph,
    );
    if (exists) {
      duplicate = true;
      targetSheet = sheet;
      return sheet;
    }
    const created: DianjiSheetItem = {
      ...item,
      excerpt: item.excerpt.trim().slice(0, 600),
      id: `item-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      addedAt: Date.now(),
    };
    const updated: DianjiSourceSheet = {
      ...sheet,
      items: [...sheet.items, created].slice(0, 60),
      updatedAt: Date.now(),
    };
    targetSheet = updated;
    return updated;
  });
  saveSourceSheets(next);
  return { sheet: targetSheet, duplicate };
}

export function removeItemFromSourceSheet(sheetId: string, itemId: string): void {
  const next = listSourceSheets().map((sheet) =>
    sheet.id === sheetId
      ? { ...sheet, items: sheet.items.filter((x) => x.id !== itemId), updatedAt: Date.now() }
      : sheet,
  );
  saveSourceSheets(next);
}

export function updateSheetItemNote(sheetId: string, itemId: string, note: string): void {
  const next = listSourceSheets().map((sheet) =>
    sheet.id === sheetId
      ? {
          ...sheet,
          items: sheet.items.map((x) =>
            x.id === itemId ? { ...x, note: note.trim() || undefined } : x,
          ),
          updatedAt: Date.now(),
        }
      : sheet,
  );
  saveSourceSheets(next);
}

export function buildSourceSheetMarkdown(
  sheet: DianjiSourceSheet,
  activeProfile?: UserProfile | null,
): string {
  const lines: string[] = [`# ${sheet.title}`, ""];
  if (sheet.description) lines.push(sheet.description, "");
  if (sheet.includeProfileSummary && activeProfile) {
    lines.push(
      `> 附对照命盘：${activeProfile.name}（${activeProfile.date.slice(0, 7)} · 已脱敏）`,
      "",
    );
  }
  sheet.items.forEach((item, idx) => {
    lines.push(`## ${idx + 1}. 《${item.bookTitle}》· ${item.chapterTitle}`);
    lines.push("", `> ${item.excerpt}`, "");
    if (item.note) lines.push(`**研习批注**：${item.note}`, "");
  });
  lines.push("---", "整理自玄语典籍 · 跨书互证研习单");
  return lines.join("\n");
}

export function downloadSourceSheetMarkdown(
  sheet: DianjiSourceSheet,
  activeProfile?: UserProfile | null,
): void {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const md = buildSourceSheetMarkdown(sheet, activeProfile);
  const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${sheet.title.replace(/[\\/:*?"<>|]/g, "_")}.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function shareSourceSheetToCommunity(
  sheet: DianjiSourceSheet,
  activeProfile?: UserProfile | null,
): void {
  const excerptBody = sheet.items
    .slice(0, 5)
    .map(
      (item, idx) =>
        `${idx + 1}. 《${item.bookTitle}》${item.chapterTitle}：\n「${item.excerpt.slice(0, 140)}」${item.note ? `\n按：${item.note}` : ""}`,
    )
    .join("\n\n");
  savePendingChartDraft({
    technique: "general",
    title: `典籍互证：${sheet.title}`.slice(0, 56),
    body: `${sheet.description ? `${sheet.description}\n\n` : ""}${excerptBody}`.slice(0, 2000),
    chartSnapshot: {
      technique: "general",
      chartLabel:
        sheet.includeProfileSummary && activeProfile
          ? `${activeProfile.name} · 典籍专题研习单`
          : `专题研习单（收录 ${sheet.items.length} 条古籍互证）`,
      highlights: sheet.items.slice(0, 4).map((i) => `《${i.bookTitle}》`),
    },
  });
  if (typeof window !== "undefined") {
    navigateAppPath("/community");
  }
}
