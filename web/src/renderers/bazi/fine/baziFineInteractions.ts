import { PILLAR_PALACE_PLAIN, resolveDayMasterProfile, resolveTenGodSimple } from "../baziBeginnerInsights";
import type { BaZiColumnData } from "./baziFineColumns";
import {
  GAN_CHONG,
  GAN_HE,
  ZHI_CHONG,
  ZHI_HAI,
  ZHI_LIUHE,
  ZHI_PO,
  ZHI_SANHE,
  ZHI_SANHUI,
  ZHI_XING,
} from "./baziFineRelations";

export type CellFocus = { kind: "stem" | "branch"; colIdx: number };
export type FocusTone = "he" | "clash" | "xing" | "hai" | "po";

export interface TelemetryEntry {
  id: string;
  label: string;
  badge: string;
  tone: FocusTone;
  partnerCols: number[];
}

export interface CellInteractionResult {
  sourceLabel: string;
  entries: TelemetryEntry[];
  partnerCols: Set<number>;
  partnerTones: Map<number, FocusTone>;
}

function pillarPrefix(title: string): string {
  if (title.startsWith("年")) return "年";
  if (title.startsWith("月")) return "月";
  if (title.startsWith("日")) return "日";
  if (title.startsWith("时")) return "时";
  if (title.startsWith("大运")) return "运";
  if (title.startsWith("流年")) return "流";
  return title.slice(0, 1);
}

export function computeCellInteractions(
  columns: BaZiColumnData[],
  focus: CellFocus | null,
  showRelations: boolean,
): CellInteractionResult {
  const partnerCols = new Set<number>();
  const partnerTones = new Map<number, FocusTone>();
  const entries: TelemetryEntry[] = [];
  if (!focus || !columns[focus.colIdx]) {
    return { sourceLabel: "", entries, partnerCols, partnerTones };
  }

  const col = columns[focus.colIdx];
  const srcPrefix = pillarPrefix(col.title);
  const srcKindChar = focus.kind === "stem" ? "干" : "支";
  const srcGlyph = focus.kind === "stem" ? col.stem : col.branch;
  const sourceLabel = `${srcPrefix}${srcKindChar}「${srcGlyph || "—"}」`;
  if (!srcGlyph) {
    return { sourceLabel, entries, partnerCols, partnerTones };
  }

  const recordPartner = (idx: number, tone: FocusTone) => {
    partnerCols.add(idx);
    if (!partnerTones.has(idx) || tone === "clash") {
      partnerTones.set(idx, tone);
    }
  };

  const seen = new Set<string>();
  const pushEntry = (entry: TelemetryEntry) => {
    if (seen.has(entry.id)) return;
    seen.add(entry.id);
    entries.push(entry);
    for (const pIdx of entry.partnerCols) {
      recordPartner(pIdx, entry.tone);
    }
  };

  if (focus.kind === "stem") {
    const stems = columns.map((c) => c.stem);
    for (let j = 0; j < stems.length; j++) {
      if (j === focus.colIdx || !stems[j]) continue;
      const otherGlyph = stems[j];
      const otherPrefix = pillarPrefix(columns[j].title);
      for (const [a, b, hua] of GAN_HE) {
        if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
          pushEntry({
            id: `gan-he-${focus.colIdx}-${j}`,
            label: `${srcPrefix}干「${srcGlyph}」↔ ${otherPrefix}干「${otherGlyph}」· 合化${hua}`,
            badge: `合化${hua}`,
            tone: "he",
            partnerCols: [j],
          });
        }
      }
      if (showRelations) {
        for (const [a, b] of GAN_CHONG) {
          if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
            pushEntry({
              id: `gan-chong-${focus.colIdx}-${j}`,
              label: `${srcPrefix}干「${srcGlyph}」↔ ${otherPrefix}干「${otherGlyph}」· 天干相冲`,
              badge: "冲",
              tone: "clash",
              partnerCols: [j],
            });
          }
        }
      }
    }
  } else {
    const branches = columns.map((c) => c.branch);
    for (let j = 0; j < branches.length; j++) {
      if (j === focus.colIdx || !branches[j]) continue;
      const otherGlyph = branches[j];
      const otherPrefix = pillarPrefix(columns[j].title);
      for (const [a, b, hua] of ZHI_LIUHE) {
        if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
          pushEntry({
            id: `zhi-liuhe-${focus.colIdx}-${j}`,
            label: `${srcPrefix}支「${srcGlyph}」↔ ${otherPrefix}支「${otherGlyph}」· 六合化${hua}`,
            badge: `合${hua}`,
            tone: "he",
            partnerCols: [j],
          });
        }
      }
      if (showRelations) {
        for (const [a, b] of ZHI_CHONG) {
          if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
            pushEntry({
              id: `zhi-chong-${focus.colIdx}-${j}`,
              label: `${srcPrefix}支「${srcGlyph}」↔ ${otherPrefix}支「${otherGlyph}」· 六冲`,
              badge: "六冲",
              tone: "clash",
              partnerCols: [j],
            });
          }
        }
        for (const [a, b] of ZHI_XING) {
          if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
            const xingTag = a === b ? "自刑" : "相刑";
            pushEntry({
              id: `zhi-xing-${focus.colIdx}-${j}`,
              label: `${srcPrefix}支「${srcGlyph}」↔ ${otherPrefix}支「${otherGlyph}」· ${xingTag}`,
              badge: xingTag,
              tone: "xing",
              partnerCols: [j],
            });
          }
        }
        for (const [a, b] of ZHI_HAI) {
          if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
            pushEntry({
              id: `zhi-hai-${focus.colIdx}-${j}`,
              label: `${srcPrefix}支「${srcGlyph}」↔ ${otherPrefix}支「${otherGlyph}」· 六害`,
              badge: "六害",
              tone: "hai",
              partnerCols: [j],
            });
          }
        }
        for (const [a, b] of ZHI_PO) {
          if ((srcGlyph === a && otherGlyph === b) || (srcGlyph === b && otherGlyph === a)) {
            pushEntry({
              id: `zhi-po-${focus.colIdx}-${j}`,
              label: `${srcPrefix}支「${srcGlyph}」↔ ${otherPrefix}支「${otherGlyph}」· 六破`,
              badge: "六破",
              tone: "po",
              partnerCols: [j],
            });
          }
        }
      }
    }

    const collectGroup = (groups: [[string, string, string], string][], kindKey: string, suffix: string) => {
      for (const [members, hua] of groups) {
        if (!members.includes(srcGlyph)) continue;
        const memberCols = members.map((m) => branches.indexOf(m));
        if (memberCols.every((idx) => idx >= 0)) {
          const allMatching = branches
            .map((b, idx) => (members.includes(b) && idx !== focus.colIdx ? idx : -1))
            .filter((idx) => idx >= 0);
          const names = members.join("");
          pushEntry({
            id: `${kindKey}-${names}`,
            label: `${names} · ${suffix}${hua}`,
            badge: `${suffix}${hua}`,
            tone: "he",
            partnerCols: allMatching,
          });
        }
      }
    };
    collectGroup(ZHI_SANHE, "sanhe", "三合");
    collectGroup(ZHI_SANHUI, "sanhui", "三会");
  }

  return { sourceLabel, entries, partnerCols, partnerTones };
}

export function resolveSimpleCellHint(
  isPlainView: boolean,
  activeCell: CellFocus | null,
  activeColObj: BaZiColumnData | null,
): string | null {
  if (!isPlainView || !activeCell || !activeColObj) return null;
  if (activeCell.kind === "stem" && activeColObj.kind === "day") {
    const dm = resolveDayMasterProfile(activeColObj.stem);
    return dm ? `日元核心「${dm.stem}${dm.element} · ${dm.imagery}」：${dm.tagline}` : null;
  }
  const palace = PILLAR_PALACE_PLAIN[activeColObj.title];
  const godRaw = activeCell.kind === "stem" ? activeColObj.stemRel : activeColObj.branchRel;
  const god = resolveTenGodSimple(godRaw);
  if (god && palace) return `${activeColObj.title}（${palace}）· ${god.name}：${god.role}`;
  if (palace) return `${activeColObj.title}：${palace}`;
  return null;
}
