import React from "react";
import type { DianjiPlateKey } from "../dianjiPlate";
import type { DianjiBookSummary } from "../dianjiTypes";
import { completenessTone, dynastyShort } from "./shelfModel";

export type CodexShade = "a" | "b" | "c";
export type CodexTitleTier = "hero" | "std" | "long" | "dual";

export interface CodexBindingSpec {
  shade: CodexShade;
  silkPos: string;
  hasCorners: boolean;
  sealText: string;
  titleTier: CodexTitleTier;
  statusTag: { label: string; tone: "warn" | "info" } | null;
}

const SILK_POSITIONS = [
  "18% 22%",
  "74% 30%",
  "42% 72%",
  "82% 76%",
  "26% 64%",
  "60% 18%",
] as const;

function hashBookId(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const DYNASTY_SEAL_RULES: ReadonlyArray<[RegExp, string]> = [
  [/先秦|周|春秋|战国|戰國/, "周"],
  [/秦/, "秦"],
  [/汉|漢/, "汉"],
  [/三国|三國|魏|蜀|吴|吳/, "魏"],
  [/晋|晉/, "晋"],
  [/南北朝|六朝|北齐|北周|梁|陈/, "六朝"],
  [/隋/, "隋"],
  [/唐/, "唐"],
  [/五代/, "五代"],
  [/宋/, "宋"],
  [/辽|遼/, "辽"],
  [/金/, "金"],
  [/元/, "元"],
  [/明清/, "明清"],
  [/明/, "明"],
  [/清/, "清"],
  [/民国|民國/, "民国"],
  [/近代|现代|現代/, "近"],
];

function extractSealText(book: Pick<DianjiBookSummary, "dynasty" | "era" | "layout">): string {
  const raw = dynastyShort(book.dynasty) || book.era || "";
  for (const [re, seal] of DYNASTY_SEAL_RULES) {
    if (re.test(raw)) return seal;
  }
  if (/传本|傳本|旧题|舊題/.test(raw)) return "传";
  if (book.layout === "scan") return "影";
  return "藏";
}

function resolveTitleTier(mainTitle: string): CodexTitleTier {
  const len = Array.from(mainTitle.trim()).length;
  if (len <= 5) return "hero";
  if (len <= 8) return "std";
  if (len <= 11) return "long";
  return "dual";
}

function resolveStatusTag(
  book: Pick<DianjiBookSummary, "completeness" | "completenessLabel" | "layout">,
): { label: string; tone: "warn" | "info" } | null {
  if (book.layout === "scan" || book.completeness === "scan-only") {
    return { label: "影印", tone: "info" };
  }
  const tone = completenessTone(book.completeness);
  if (tone === "good") return null;
  const raw = (book.completenessLabel || "").trim();
  if (!raw) return null;
  if (/残卷|殘卷/.test(raw)) return { label: "残卷", tone: "warn" };
  if (/残|殘/.test(raw)) return { label: "残本", tone: "warn" };
  if (/节|節|辑|輯/.test(raw)) return { label: "辑本", tone: "warn" };
  return { label: raw.slice(0, 3), tone: tone === "info" ? "info" : "warn" };
}

/**
 * 为 186 部典籍生成「一书一韵」的确定性线装书封规格：
 * - 同门类下通过 3 档染绢深浅 + 6 组织锦裁切位移打破复制粘贴感；
 * - 大卷册（>= 8 卷 / >= 12 万字 / 影印本）自动装配传统古籍包角；
 * - 仅残本/残卷/影印展示克制角标，消除「据来源底本足本」重复噪音。
 */
export function resolveBookBindingSpec(
  book: Pick<
    DianjiBookSummary,
    "id" | "dynasty" | "era" | "chapterCount" | "charCount" | "completeness" | "completenessLabel" | "layout"
  >,
  mainTitle: string,
): CodexBindingSpec {
  const h = hashBookId(book.id);
  const shades: readonly CodexShade[] = ["a", "b", "c"];
  const shade = shades[h % 3];
  const silkPos = SILK_POSITIONS[(h >>> 3) % SILK_POSITIONS.length];
  const hasCorners =
    book.layout === "scan" || (book.chapterCount || 0) >= 8 || (book.charCount || 0) >= 120000;
  return {
    shade,
    silkPos,
    hasCorners,
    sealText: extractSealText(book),
    titleTier: resolveTitleTier(mainTitle),
    statusTag: resolveStatusTag(book),
  };
}

const TRIGRAM_LINES: ReadonlyArray<readonly [boolean, boolean, boolean]> = [
  [true, true, true],
  [false, true, true],
  [true, false, true],
  [false, false, true],
  [true, true, false],
  [false, true, false],
  [true, false, false],
  [false, false, false],
];

/**
 * 六大门类博物馆级极细线描古籍纹章水印（错落于书封中下右侧，与左上竖排题签形成黄金对角呼应）。
 */
export function DianjiBookCoverEmblem({
  plate,
  shade = "a",
}: {
  plate: DianjiPlateKey;
  shade?: CodexShade;
}) {
  const rot = shade === "a" ? 0 : shade === "b" ? 11 : -9;

  return (
    <svg
      className="xy-dj-codex-emblem"
      viewBox="0 0 180 240"
      fill="none"
      stroke="currentColor"
      aria-hidden="true"
      focusable="false"
    >
      {plate === "xingxiang" && (
        <g transform={`translate(114 156) rotate(${rot})`}>
          <circle r="70" strokeWidth="0.7" strokeOpacity="0.65" />
          <circle r="62" strokeWidth="0.5" strokeDasharray="2 3.5" strokeOpacity="0.55" />
          <circle r="43" strokeWidth="0.75" strokeOpacity="0.7" />
          <circle r="21" strokeWidth="0.55" strokeOpacity="0.5" />
          <ellipse rx="70" ry="26" transform="rotate(-24)" strokeWidth="0.55" strokeOpacity="0.55" />
          <ellipse rx="70" ry="26" transform="rotate(36)" strokeWidth="0.45" strokeOpacity="0.4" />
          <line x1="-76" y1="0" x2="76" y2="0" strokeWidth="0.45" strokeOpacity="0.45" />
          <line x1="0" y1="-76" x2="0" y2="76" strokeWidth="0.45" strokeOpacity="0.45" />
          {Array.from({ length: 28 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 28;
            const r1 = i % 7 === 0 ? 56 : 62;
            const r2 = 70;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * r1}
                y1={Math.sin(ang) * r1}
                x2={Math.cos(ang) * r2}
                y2={Math.sin(ang) * r2}
                strokeWidth={i % 7 === 0 ? "0.9" : "0.5"}
                strokeOpacity={i % 7 === 0 ? "0.75" : "0.45"}
              />
            );
          })}
          {/* 北斗七星微连线 */}
          <polyline
            points="-30,-16 -18,-10 -6,-8 4,-1 15,6 26,3 23,-9"
            strokeWidth="0.65"
            strokeOpacity="0.82"
          />
          {[
            [-30, -16],
            [-18, -10],
            [-6, -8],
            [4, -1],
            [15, 6],
            [26, 3],
            [23, -9],
            [0, 0],
          ].map(([cx, cy], idx) => (
            <circle
              key={idx}
              cx={cx}
              cy={cy}
              r={idx === 7 ? "2.1" : "1.35"}
              fill="currentColor"
              fillOpacity={idx === 7 ? "0.85" : "0.72"}
              stroke="none"
            />
          ))}
        </g>
      )}

      {plate === "mingli" && (
        <g transform={`translate(114 156) rotate(${rot})`}>
          <circle r="68" strokeWidth="0.7" strokeOpacity="0.65" />
          <circle r="58" strokeWidth="0.5" strokeOpacity="0.52" />
          <circle r="38" strokeWidth="0.75" strokeOpacity="0.7" />
          {Array.from({ length: 12 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 12;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * 58}
                y1={Math.sin(ang) * 58}
                x2={Math.cos(ang) * 68}
                y2={Math.sin(ang) * 68}
                strokeWidth="0.65"
                strokeOpacity="0.62"
              />
            );
          })}
          <path
            d="M 0 -38 A 19 19 0 0 1 0 0 A 19 19 0 0 0 0 38"
            strokeWidth="0.8"
            strokeOpacity="0.75"
          />
          <circle cx="0" cy="-19" r="3.4" strokeWidth="0.7" strokeOpacity="0.75" />
          <circle cx="0" cy="19" r="3.4" fill="currentColor" fillOpacity="0.58" stroke="none" />
          <path
            d="M -64 -34 C -54 -44 -42 -42 -38 -32 C -32 -40 -20 -40 -14 -30"
            strokeWidth="0.6"
            strokeOpacity="0.5"
          />
          <path
            d="M -20 50 C -10 42 4 42 12 52 C 20 44 34 45 42 54"
            strokeWidth="0.6"
            strokeOpacity="0.5"
          />
        </g>
      )}

      {plate === "sanshi" && (
        <g transform={`translate(112 154) rotate(${rot})`}>
          <circle r="68" strokeWidth="0.7" strokeOpacity="0.65" />
          <circle r="60" strokeWidth="0.45" strokeDasharray="3 3" strokeOpacity="0.55" />
          <rect x="-42" y="-42" width="84" height="84" strokeWidth="0.75" strokeOpacity="0.72" />
          <line x1="-14" y1="-42" x2="-14" y2="42" strokeWidth="0.55" strokeOpacity="0.58" />
          <line x1="14" y1="-42" x2="14" y2="42" strokeWidth="0.55" strokeOpacity="0.58" />
          <line x1="-42" y1="-14" x2="42" y2="-14" strokeWidth="0.55" strokeOpacity="0.58" />
          <line x1="-42" y1="14" x2="42" y2="14" strokeWidth="0.55" strokeOpacity="0.58" />
          <polygon points="0,-10 10,0 0,10 -10,0" strokeWidth="0.65" strokeOpacity="0.75" />
          <circle r="2" fill="currentColor" fillOpacity="0.75" stroke="none" />
          {Array.from({ length: 8 }, (_, i) => {
            const ang = (i * Math.PI) / 4;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * 60}
                y1={Math.sin(ang) * 60}
                x2={Math.cos(ang) * 68}
                y2={Math.sin(ang) * 68}
                strokeWidth="0.7"
                strokeOpacity="0.65"
              />
            );
          })}
        </g>
      )}

      {plate === "yichan" && (
        <g transform={`translate(114 156) rotate(${rot})`}>
          <circle r="68" strokeWidth="0.65" strokeOpacity="0.6" />
          <circle r="40" strokeWidth="0.65" strokeOpacity="0.62" />
          <circle r="18" strokeWidth="0.5" strokeDasharray="2 2.5" strokeOpacity="0.5" />
          {TRIGRAM_LINES.map((lines, idx) => (
            <g key={idx} transform={`rotate(${idx * 45}) translate(0 -52)`}>
              {lines.map((solid, row) => {
                const y = (row - 1) * 4.5;
                return solid ? (
                  <line key={row} x1="-9" y1={y} x2="9" y2={y} strokeWidth="1.2" strokeOpacity="0.78" />
                ) : (
                  <g key={row}>
                    <line x1="-9" y1={y} x2="-2" y2={y} strokeWidth="1.2" strokeOpacity="0.78" />
                    <line x1="2" y1={y} x2="9" y2={y} strokeWidth="1.2" strokeOpacity="0.78" />
                  </g>
                );
              })}
            </g>
          ))}
          <circle r="2.2" fill="currentColor" fillOpacity="0.75" stroke="none" />
        </g>
      )}

      {plate === "kanyu" && (
        <g transform={`translate(114 154) rotate(${rot * 0.4})`}>
          <circle r="64" strokeWidth="0.65" strokeOpacity="0.6" />
          <circle r="50" strokeWidth="0.55" strokeOpacity="0.55" />
          <circle r="32" strokeWidth="0.65" strokeOpacity="0.65" />
          <circle r="14" strokeWidth="0.6" strokeOpacity="0.65" />
          {Array.from({ length: 24 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 24;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * 50}
                y1={Math.sin(ang) * 50}
                x2={Math.cos(ang) * 64}
                y2={Math.sin(ang) * 64}
                strokeWidth="0.5"
                strokeOpacity="0.55"
              />
            );
          })}
          <polygon points="0,-28 3.5,0 0,28 -3.5,0" strokeWidth="0.75" strokeOpacity="0.82" />
          <path
            d="M -78 44 Q -52 20 -26 38 T 24 30 T 76 46"
            strokeWidth="0.75"
            strokeOpacity="0.58"
          />
          <path
            d="M -72 56 Q -40 36 -8 50 T 68 54"
            strokeWidth="0.55"
            strokeOpacity="0.45"
          />
        </g>
      )}

      {plate === "zeji" && (
        <g transform={`translate(114 156) rotate(${rot})`}>
          <circle r="68" strokeWidth="0.7" strokeOpacity="0.65" />
          <circle r="56" strokeWidth="0.5" strokeOpacity="0.52" />
          <circle r="34" strokeWidth="0.75" strokeOpacity="0.7" />
          {Array.from({ length: 24 }, (_, i) => {
            const ang = (i * Math.PI * 2) / 24;
            const major = i % 6 === 0;
            return (
              <line
                key={i}
                x1={Math.cos(ang) * (major ? 46 : 56)}
                y1={Math.sin(ang) * (major ? 46 : 56)}
                x2={Math.cos(ang) * 68}
                y2={Math.sin(ang) * 68}
                strokeWidth={major ? "0.95" : "0.5"}
                strokeOpacity={major ? "0.8" : "0.48"}
              />
            );
          })}
          <circle cx="-6" cy="-4" r="14" strokeWidth="0.75" strokeOpacity="0.75" />
          <path d="M 8 -14 A 13 13 0 1 1 8 10 A 10 10 0 1 0 8 -14 Z" strokeWidth="0.7" strokeOpacity="0.75" />
          <line x1="0" y1="-44" x2="0" y2="44" strokeWidth="0.5" strokeOpacity="0.48" />
        </g>
      )}
    </svg>
  );
}
