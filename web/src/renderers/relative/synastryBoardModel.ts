import { ZODIAC_SIGNS } from "../astro/astroConstants";
import { object } from "../../utils/resultValue";
import { menuById, workbenchTabs } from "../../design/workbench";
import type { ThemeId } from "../../theme/index";
import { formatRelativeBodyName } from "./relativeCoreAspectLabels";

export interface SynastryBoardProps {
  chart: {
    name?: string;
    result?: unknown;
    params?: {
      options?: Record<string, unknown>;
    };
  };
  theme?: ThemeId;
  variant?: string;
}

export type SynastrySubMode =
  | "synastry"
  | "composite"
  | "davison"
  | "midpoint"
  | "marks"
  | "scoring"
  | "ashtakoota";

export interface SynastryPositionItem {
  id: string;
  lon: number;
  sign: string;
}

export interface SynastryHouseItem {
  id: string;
  lon: number;
}

export interface CrossAspectItem {
  pA: string;
  pB: string;
  degA: number;
  degB: number;
  orb: number;
  aspect: string;
  symbol: string;
  nature: "harmonic" | "tense" | "neutral";
}

export const PLANET_GLYPHS: Record<string, string> = {
  Sun: "☉", Moon: "☽", Mercury: "☿", Venus: "♀", Mars: "♂", Jupiter: "♃", Saturn: "♄",
  Uranus: "♅", Neptune: "♆", Pluto: "♇", Asc: "AC", MC: "MC", Node: "☊", Chiron: "⚷",
};

export const RELATIVE_SUBTECHNIQUES = workbenchTabs(menuById("relativechart")).map(({ variant, label, subGroup, plainGuide }) => ({
  value: variant as SynastrySubMode,
  label: variant === "marks" ? "马克斯盘" : label,
  group: subGroup,
  title: plainGuide,
}));

export const RELATIVE_MODES = RELATIVE_SUBTECHNIQUES.map(({ value }) => value);

export const RELATIVE_MODE_TITLES: Record<SynastrySubMode, string> = {
  synastry: "比较盘",
  composite: "组合盘",
  davison: "影响盘",
  midpoint: "时空中点盘",
  marks: "马克斯盘",
  scoring: "关系量化",
  ashtakoota: "八重合",
};

export const WHEELED_MODES = new Set<SynastrySubMode>(["synastry", "composite", "davison", "midpoint", "marks"]);

export const RELATIVE_MODE_SUBTAB: Record<SynastrySubMode, string> = {
  synastry: "Comp",
  composite: "Composite",
  davison: "Synastry",
  midpoint: "TimeSpace",
  marks: "Marks",
  scoring: "Score",
  ashtakoota: "Ashtakoota",
};

export function extractPositions(c: Record<string, unknown>): SynastryPositionItem[] {
  const list = Array.isArray(c.positions)
    ? c.positions
    : Array.isArray(object(c.chart).objects)
      ? ((c.chart as Record<string, unknown>).objects as unknown[])
      : [];
  return list
    .map((item) => {
      const p = object(item);
      const id = typeof p.id === "string" ? p.id : "";
      const lon = typeof p.lon === "number" && Number.isFinite(p.lon) ? p.lon : NaN;
      const sign = String(
        p.sign || (Number.isFinite(lon) ? ZODIAC_SIGNS[Math.floor((((lon % 360) + 360) % 360) / 30)]?.zh : ""),
      );
      return { id, lon, sign };
    })
    .filter((p) => p.id && Number.isFinite(p.lon));
}

export function extractHouses(c: Record<string, unknown>): SynastryHouseItem[] {
  const list = Array.isArray(c.houses)
    ? c.houses
    : Array.isArray(object(c.chart).houses)
      ? ((c.chart as Record<string, unknown>).houses as unknown[])
      : [];
  return list
    .map((item) => {
      const h = object(item);
      const id = typeof h.id === "string" ? h.id : "";
      const lon = typeof h.lon === "number" && Number.isFinite(h.lon) ? h.lon : NaN;
      return { id, lon };
    })
    .filter((h) => h.id && Number.isFinite(h.lon));
}

export function computeCrossAspects(posA: SynastryPositionItem[], posB: SynastryPositionItem[]): CrossAspectItem[] {
  const aspects: CrossAspectItem[] = [];
  const aspectDefs = [
    { deg: 0, name: "合相", sym: "☌", nature: "neutral" as const, maxOrb: 8 },
    { deg: 60, name: "六合", sym: "⚹", nature: "harmonic" as const, maxOrb: 5 },
    { deg: 90, name: "刑相", sym: "□", nature: "tense" as const, maxOrb: 7 },
    { deg: 120, name: "拱相", sym: "△", nature: "harmonic" as const, maxOrb: 8 },
    { deg: 180, name: "冲相", sym: "☍", nature: "tense" as const, maxOrb: 8 },
  ];

  posA.forEach((a) => {
    posB.forEach((b) => {
      let delta = Math.abs(a.lon - b.lon);
      if (delta > 180) delta = 360 - delta;
      for (const def of aspectDefs) {
        const orb = Math.abs(delta - def.deg);
        if (orb <= def.maxOrb) {
          aspects.push({
            pA: a.id,
            pB: b.id,
            degA: a.lon,
            degB: b.lon,
            orb: Math.round(orb * 10) / 10,
            aspect: def.name,
            symbol: def.sym,
            nature: def.nature,
          });
          break;
        }
      }
    });
  });

  return aspects.sort((x, y) => x.orb - y.orb);
}

export function buildLegacyComparisonText(
  partnerAName: string,
  partnerBName: string,
  posA: SynastryPositionItem[],
  posB: SynastryPositionItem[],
  crossAspects: CrossAspectItem[],
): string {
  return [
    "【双盘比较】",
    `[${partnerAName}]`,
    ...posA.map((p) => `${formatRelativeBodyName(p.id)}：${p.sign} ${p.lon}°`),
    `[${partnerBName}]`,
    ...posB.map((p) => `${formatRelativeBodyName(p.id)}：${p.sign} ${p.lon}°`),
    "[交叉相位]",
    ...(crossAspects.length
      ? crossAspects.map(
          (a) => `${formatRelativeBodyName(a.pA)} ${a.aspect} ${formatRelativeBodyName(a.pB)} · 容许度 ${a.orb}°`,
        )
      : ["无接触"]),
  ].join("\n");
}
