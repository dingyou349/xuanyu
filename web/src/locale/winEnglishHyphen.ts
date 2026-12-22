// Windows-friendly English soft hyphenation for narrow UI controls (buttons, tabs, segmented pills, headers).
// Mirrors Horosa v3.17.0 winEnglishHyphen.js (fcdb1aa1), extended for Xuanyu button/tab/pill classes.

const SHY = String.fromCharCode(0xad);
const MIN_WORD = 9;
const MIN_SIDE = 4;

const PREFIXES = [
  "counter", "trans", "inter", "under", "super", "hyper",
  "micro", "multi", "astro", "retro", "over",
] as const;

const SUFFIXES = [
  "dences", "gences", "lences", "nences", "tences", "ments", "tions", "sions",
  "ships", "ables", "ically", "graphy", "spheres", "sphere", "scopes", "scope",
  "dence", "gence", "lence", "nence", "tence", "ment", "tion", "sion", "ness",
  "ship", "able", "ible", "ical", "ward", "wards",
  "points", "point", "houses", "house", "charts", "chart", "lines", "board",
  "place", "light", "stone", "times", "script", "stamp", "marks",
] as const;

const NOT_PREFIXED = /^superior/;
const MIN_GAP = 3;

function breaksOf(word: string): number[] {
  const w = word.toLowerCase();
  const at = new Set<number>();
  const ok = (i: number) => i >= MIN_SIDE && w.length - i >= MIN_SIDE;
  for (let k = 0; k < PREFIXES.length && !NOT_PREFIXED.test(w); k += 1) {
    const p = PREFIXES[k]!;
    if (w.startsWith(p) && ok(p.length)) {
      at.add(p.length);
      break;
    }
  }
  for (let k = 0; k < SUFFIXES.length; k += 1) {
    const s = SUFFIXES[k]!;
    if (w.endsWith(s) && ok(w.length - s.length)) {
      at.add(w.length - s.length);
      break;
    }
  }
  const sorted = Array.from(at).sort((a, b) => a - b);
  return sorted.filter((i, k) => k === sorted.length - 1 || sorted[k + 1]! - i >= MIN_GAP);
}

export function softHyphenate(text: unknown): string {
  const s = text === undefined || text === null ? "" : `${text}`;
  if (s.length < MIN_WORD || s.indexOf(SHY) >= 0) return s;
  return s.replace(/[A-Za-z]{9,}/g, (word) => {
    const at = breaksOf(word);
    if (!at.length) return word;
    let out = "";
    let from = 0;
    at.forEach((i) => {
      out += word.slice(from, i) + SHY;
      from = i;
    });
    return out + word.slice(from);
  });
}

export const HYPHEN_CONTROLS =
  'button, [role="tab"], .xy-cgpt-seg-btn, .xy-segmented button, .ant-btn, .ant-tabs-tab-btn, .ant-checkbox-wrapper, .ant-radio-wrapper, .ant-radio-button-wrapper, .ant-segmented-item-label, .ant-tag, th';

let enabled: boolean | null = null;

export function hyphenHelpEnabled(): boolean {
  if (enabled === null) {
    const ua = typeof navigator !== "undefined" ? `${navigator.userAgent || ""}` : "";
    enabled = /Windows NT/.test(ua) && !/jsdom/i.test(ua);
  }
  return enabled;
}

export function __setHyphenHelpForTest(v: boolean | null): void {
  enabled = v;
}

export function hyphenForControl(text: string, el: Element | null | undefined): string {
  if (!hyphenHelpEnabled() || !el || typeof el.closest !== "function" || typeof text !== "string" || text.length < MIN_WORD) {
    return text;
  }
  return el.closest(HYPHEN_CONTROLS) ? softHyphenate(text) : text;
}
