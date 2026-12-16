import { buildQimenXiangTipObj } from "../../platform/qimen/QimenXiangDoc";

export type QimenXiangType = "stem" | "door" | "star" | "god" | "branch" | "palace";

export interface QimenXiangSegment {
  text: string;
  tone: "plain" | "strong" | "highlight";
}

export interface QimenXiangSection {
  title?: string;
  lines: QimenXiangSegment[][];
}

export interface QimenXiangEntry {
  type: QimenXiangType;
  key: string;
  title: string;
  sections: QimenXiangSection[];
}

const TOKEN_REGEX = /(<font\s+color=[^>]+>[\s\S]*?<\/font>|\*\*[^*]+\*\*)/gi;

function parseInlineSegments(rawLine: string): QimenXiangSegment[] {
  const segments: QimenXiangSegment[] = [];
  let cursor = 0;
  for (const match of rawLine.matchAll(TOKEN_REGEX)) {
    const idx = match.index ?? 0;
    if (idx > cursor) {
      const plain = rawLine.slice(cursor, idx);
      if (plain) segments.push({ text: plain, tone: "plain" });
    }
    const token = match[0];
    if (/^<font/i.test(token)) {
      const inner = token.replace(/^<font[^>]*>/i, "").replace(/<\/font>$/i, "");
      if (inner) segments.push({ text: inner, tone: "highlight" });
    } else if (token.startsWith("**") && token.endsWith("**")) {
      const inner = token.slice(2, -2);
      if (inner) segments.push({ text: inner, tone: "strong" });
    }
    cursor = idx + token.length;
  }
  if (cursor < rawLine.length) {
    const tail = rawLine.slice(cursor);
    if (tail) segments.push({ text: tail, tone: "plain" });
  }
  return segments;
}

/**
 * Safely parses `QimenXiangDoc.js` entries into structured React-renderable sections
 * without `dangerouslySetInnerHTML`.
 */
export function lookupQimenXiang(type: QimenXiangType, rawText: string): QimenXiangEntry | null {
  const raw = buildQimenXiangTipObj(type, rawText) as {
    type: QimenXiangType;
    key: string;
    title: string;
    blocks?: Array<{ type: string; text?: string }>;
  } | null;
  if (!raw || !Array.isArray(raw.blocks)) return null;

  const sections: QimenXiangSection[] = [];
  let current: QimenXiangSection = { lines: [] };

  for (const block of raw.blocks) {
    if (block.type === "blank" || block.type === "divider") continue;
    if (block.type === "subTitle" && block.text) {
      if (current.title || current.lines.length > 0) sections.push(current);
      current = { title: block.text.trim(), lines: [] };
      continue;
    }
    if (block.type === "text" && block.text) {
      const trimmed = block.text.trim();
      if (!trimmed) continue;
      const segments = parseInlineSegments(trimmed);
      if (segments.length > 0) current.lines.push(segments);
    }
  }
  if (current.title || current.lines.length > 0) sections.push(current);
  if (!sections.length) return null;

  return {
    type: raw.type,
    key: raw.key,
    title: raw.title,
    sections,
  };
}
