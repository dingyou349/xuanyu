// 罕见字（CJK 扩展 B 及以后码位，U+20000–U+3FFFF）的探测、文本回退与代理对安全切片。
// 古籍原文里的这些字，多数系统字体没有字形。软件自带一款只收这些字的小字体（见 rareFontChars.ts），
// 收录字在网页界面照原字显示；画布贴图或未收录字按本机系统字体探测，画不出时再换通行写法或拆字说明。
// 原始数据与存档始终保持原字，只在显示出口做回退。
import { RARE_FONT_CHARS } from "./rareFontChars";

export interface RareCharEntry {
  parts?: string;
  same?: string;
}

export const RARE_CHARS: Readonly<Record<string, RareCharEntry>> = {
  // —— 太玄经（首辞 / 赞辞）——
  "𠑩": { parts: "左亻右矍", same: "矍" },
  "𠯒": { parts: "上化下口" },
  "𠹑": { parts: "左口右臬" },
  "𡛖": { parts: "左女右厄" },
  "𡢘": { parts: "左女右黽" },
  "𢙅": { parts: "上合下心" },
  "𤕠": { parts: "左爻右守" },
  "𥅠": { parts: "左目右后" },
  "𥅡": { parts: "左目右而" },
  "𥘩": { parts: "左示右匀" },
  "𥧲": { parts: "上穴下㴆", same: "浸" },
  "𦉑": { parts: "左缶右虖", same: "罅" },
  "𦴑": { parts: "上艹下柑" },
  "𧋈": { parts: "左虫右豸", same: "豸" },
  "𧋒": { parts: "左虫右赤" },
  "𨲞": { parts: "左镸右剔" },
  "𨲠": { parts: "左镸右差" },
  "𪃿": { parts: "左哥右鳥" },
  "𪖣": { parts: "左鼻右至", same: "䶍" },
  // —— 灵棋经（四库本异体字）——
  "𠉀": { same: "候" },
  "𠖇": { same: "冥" },
  "𡛸": { same: "姻" },
  "𡨋": { same: "冥" },
  "𢓺": { same: "徒" },
  "𣺌": { same: "渺" },
  "𤓰": { same: "瓜" },
  "𤣥": { same: "玄" },
  "𥦗": { same: "窗" },
  "𦕈": { same: "眇" },
  "𩔗": { same: "類" },
  "𫎇": { same: "蒙" },
  "𭭕": { same: "歡" },
  // —— 典籍书库（通行的繁简转换表列为异体；书库正文为繁体，回退写繁体）——
  "𠞰": { same: "剿" },
  "𡻕": { same: "歲" },
  "𤨏": { same: "瑣" },
  "𦍑": { same: "羌" },
  "𦵏": { same: "葬" },
  "𨽻": { same: "隸" },
  // —— 类推简化字（通行写法即其繁体）——
  "𫄨": { parts: "左纟右希", same: "絺" },
  "𫓧": { parts: "左钅右夫", same: "鈇" },
};

// 扩展 B 及以后（辅助平面的表意文字）。
const RARE_RE = /[\u{20000}-\u{3FFFF}]/u;
const RARE_RE_G = /[\u{20000}-\u{3FFFF}]/gu;

export function hasRareChar(text: unknown): boolean {
  return RARE_RE.test(`${text == null ? "" : text}`);
}

// 该字画不出时使用的替代：通行写法 → 拆字说明 → 原字（未登记字不猜测）。
export function rareCharFallback(ch: string): string {
  const it = RARE_CHARS[ch];
  if (!it) return ch;
  if (it.same) return it.same;
  return it.parts ? `〔${it.parts}〕` : ch;
}

// 说明文字（悬浮提示 / 注脚用）：「左口右臬」「同「矍」」。
export function rareCharGloss(ch: string): string {
  const it = RARE_CHARS[ch];
  if (!it) return "";
  return [it.parts || "", it.same ? `同「${it.same}」` : ""].filter(Boolean).join(",");
}

// —— 本机系统字体像素探测 ——
// 与未分配码位及同区段首末码位比对画布像素签名：完全相同或无墨即判定系统缺字。
const BLOCK_ENDS = [0x2a6df, 0x2b73f, 0x2b81f, 0x2ceaf, 0x2ebef, 0x2ee5f, 0x2fa1f, 0x3134f, 0x323af, 0x3ffff];
const BLOCK_STARTS = [0x20000, 0x2a700, 0x2b740, 0x2b820, 0x2ceb0, 0x2ebf0, 0x2f800, 0x30000, 0x31350, 0x323b0];
const UNASSIGNED_REFS = [0x3fffd, 0x2fffd, 0x2fa20];

function referenceCodePoints(cp: number): number[] {
  const k = BLOCK_ENDS.findIndex((e) => cp <= e);
  const refs = UNASSIGNED_REFS.slice();
  if (k >= 0) refs.push(BLOCK_ENDS[k], BLOCK_STARTS[k] + 1);
  return refs.filter((r, idx) => r !== cp && refs.indexOf(r) === idx);
}

const BUNDLED = new Set(Array.from(RARE_FONT_CHARS));
let _probeOverride: ((ch: string) => boolean) | null = null;
const _renderable = new Map<string, boolean>();
let _ctx: CanvasRenderingContext2D | null | undefined;

interface InkSignature {
  ink: number;
  h: number;
}

function inkSignature(ch: string): InkSignature | null {
  if (_ctx === undefined) {
    _ctx = null;
    try {
      if (typeof navigator !== "undefined" && /jsdom/i.test(`${navigator.userAgent || ""}`)) {
        return null;
      }
      if (typeof document === "undefined") return null;
      const cv = document.createElement("canvas");
      cv.width = 40;
      cv.height = 40;
      const c = cv.getContext?.("2d");
      if (c && typeof c.getImageData === "function") {
        c.font = "28px sans-serif";
        c.textBaseline = "alphabetic";
        _ctx = c;
      }
    } catch {
      _ctx = null;
    }
  }
  if (!_ctx) return null;
  _ctx.clearRect(0, 0, 40, 40);
  _ctx.fillText(ch, 4, 32);
  const d = _ctx.getImageData(0, 0, 40, 40).data;
  let ink = 0;
  let h = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i]) {
      ink += 1;
      h = (h * 31 + d[i] + i) | 0;
    }
  }
  return { ink, h };
}

// 测试 / 无画布环境可注入判定；传 null 还原。
export function setRareGlyphProbe(fn: ((ch: string) => boolean) | null): void {
  _probeOverride = typeof fn === "function" ? fn : null;
  _renderable.clear();
}

// 本机系统字体是否可画（Canvas 贴图无法使用随包罕见字字体）。无法探测时一律保留原字。
export function systemRenders(ch: string): boolean {
  const cached = _renderable.get(ch);
  if (cached !== undefined) return cached;
  let ok = true;
  try {
    if (_probeOverride) {
      ok = !!_probeOverride(ch);
    } else {
      const a = inkSignature(ch);
      if (a) {
        if (!a.ink) {
          ok = false;
        } else {
          const cp = ch.codePointAt(0);
          if (cp !== undefined) {
            ok = !referenceCodePoints(cp).some((r) => {
              const b = inkSignature(String.fromCodePoint(r));
              return !!b && b.ink === a.ink && b.h === a.h;
            });
          }
        }
      }
    }
  } catch {
    ok = true;
  }
  _renderable.set(ch, ok);
  return ok;
}

// 网页 DOM 文字是否可画：随包字体已收录的字直接放行，其余看本机系统字体；测试注入判定时以注入为准。
export function canRenderRareChar(ch: string): boolean {
  if (!_probeOverride && BUNDLED.has(ch)) return true;
  return systemRenders(ch);
}

// 显示用：不可画的登记字替换为回退写法，其余原样；不含罕见字时零开销直接返回。
export function rareSafeText(text: string): string;
export function rareSafeText(text: null): null;
export function rareSafeText(text: undefined): undefined;
export function rareSafeText<T>(text: T): T | string;
export function rareSafeText(text: unknown): unknown {
  if (text == null) return text;
  const src = `${text}`;
  if (!RARE_RE.test(src)) return text;
  return src.replace(RARE_RE_G, (ch) => (RARE_CHARS[ch] && !canRenderRareChar(ch) ? rareCharFallback(ch) : ch));
}

// 画布贴图用（如天文馆星官名牌）：仅按本机系统字体判定，画不出的登记字替换回退写法。
export function rareSafeCanvasText(text: string): string;
export function rareSafeCanvasText(text: null): null;
export function rareSafeCanvasText(text: undefined): undefined;
export function rareSafeCanvasText<T>(text: T): T | string;
export function rareSafeCanvasText(text: unknown): unknown {
  if (text == null) return text;
  const src = `${text}`;
  if (!RARE_RE.test(src)) return text;
  return src.replace(RARE_RE_G, (ch) => (RARE_CHARS[ch] && !systemRenders(ch) ? rareCharFallback(ch) : ch));
}

// 递归处理嵌套数据结构中的字符串（只读拷贝；无罕见字子树原样复用）。
export function rareSafeDeep<T>(value: T): T {
  if (typeof value === "string") return rareSafeText(value) as T;
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((v) => {
      const next = rareSafeDeep(v);
      if (next !== v) changed = true;
      return next;
    });
    return (changed ? out : value) as T;
  }
  if (value && typeof value === "object") {
    const rec = value as Record<string, unknown>;
    let changed = false;
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(rec)) {
      const nk = rareSafeText(k);
      const next = rareSafeDeep(rec[k]);
      if (next !== rec[k] || nk !== k) changed = true;
      out[nk] = next;
    }
    return (changed ? out : value) as T;
  }
  return value;
}

// 检索摘录按 Unicode 码点切片（避免 UTF-16 .slice() 劈裂代理对），再过罕见字安全显示出口。
export function snippetTail(text: string | null | undefined, maxChars: number): string {
  const count = Math.max(0, Math.floor(Number(maxChars) || 0));
  if (count === 0) return "";
  const chars = Array.from(`${text || ""}`);
  return rareSafeText(chars.slice(Math.max(0, chars.length - count)).join(""));
}

export function snippetHead(text: string | null | undefined, maxChars: number): string {
  const count = Math.max(0, Math.floor(Number(maxChars) || 0));
  if (count === 0) return "";
  return rareSafeText(Array.from(`${text || ""}`).slice(0, count).join(""));
}
