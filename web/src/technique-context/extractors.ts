import { baziOriginalContextLines, baziOriginalLuckLines } from "../renderers/bazi/baziOriginalContext";
import { collectMountedAiSnapshots, renderAiSnapshots } from "../ai/snapshotRegistry";
import { getTechniqueAliasList, originalTechniqueLabel } from "../ai/originalTechniqueRegistry";
import {
  listTechniqueSnapshots,
  resolveTechniqueSnapshotForChart,
  techniqueSnapshotRequiresSource,
  type TechniqueSnapshotRecord,
} from "../ai/techniqueSnapshots";
import { sourceSignature } from "../ai/sourceIdentity";
import { buildIndiaSnapshotTextGuarded } from "../ai/original/eastern";
import {
  CORE_KEY_SET,
  formatDegree,
  ORIGINAL_COVERED_BY_CORE,
  SUPPORTED_TECHNIQUES,
  ZH_ASPECTS,
  ZH_PLANETS,
  ZH_ZODIAC,
} from "./catalog";

export type UnknownRecord = Record<string, unknown>;

export function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as UnknownRecord)
    : null;
}

export function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export interface TechniqueExtractionState {
  chart: UnknownRecord;
  kind: string;
  params: UnknownRecord;
  res: UnknownRecord;
  isIndia: boolean;
  resolvedKeys: Set<string>;
  selectedKeys: string[];
  options: {
    snapshots?: TechniqueSnapshotRecord[];
    includeMountedSnapshots?: boolean;
    requiredSourceSignature?: string;
  };
  techniquesUsed: string[];
  sections: string[];
  missing: (label: string) => void;
}

function hasEvidence(value: unknown): boolean {
  if (typeof value === "string") return value.trim().length > 0;
  if (typeof value === "number") return Number.isFinite(value);
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value && typeof value === "object" && Object.keys(value).length > 0);
}

export function appendWesternSections(state: TechniqueExtractionState): void {
  const { kind, res, resolvedKeys, techniquesUsed, sections, missing } = state;

  if (resolvedKeys.has("natal")) {
    const starLines: string[] = ["【技法一：西方古典本命星曜与宫位配置】"];
    const objects = ["astrology", "hellenastro"].includes(kind)
      ? (asRecord(res.objects) ?? asRecord(res.planets) ?? {})
      : {};
    if (Object.keys(objects).length > 0) {
      Object.entries(objects).forEach(([k, v]) => {
        const planet = asRecord(v);
        if (!planet) return;
        const zhName = ZH_PLANETS[k] || k;
        const signKey = stringValue(planet.sign);
        const sign = ZH_ZODIAC[signKey] || signKey;
        const degStr = formatDegree(planet.signLon ?? planet.lon);
        const houseStr = planet.house ? `落第${String(planet.house)}宫` : "";
        const retroStr =
          Boolean(planet.retrograde) || (typeof planet.speed === "number" && planet.speed < 0)
            ? "[逆行 ℞]"
            : "";
        starLines.push(`· ${zhName}: ${sign} ${degStr} ${houseStr} ${retroStr}`.trim());
      });
    }

    const houses = ["astrology", "hellenastro"].includes(kind) ? res.houses : null;
    if (houses && typeof houses === "object" && Object.keys(houses).length > 0) {
      starLines.push("\n[四轴与宫位起点]");
      if (Array.isArray(houses)) {
        houses.forEach((rawHouse, idx) => {
          const h = asRecord(rawHouse);
          const signKey = stringValue(h?.sign);
          const hSign = ZH_ZODIAC[signKey] || signKey;
          const hDeg = formatDegree(h?.cusp ?? h?.lon);
          starLines.push(`· 第${idx + 1}宫起点: ${hSign} ${hDeg}`);
        });
      } else {
        Object.entries(houses as UnknownRecord).forEach(([k, rawHouse]) => {
          const h = asRecord(rawHouse);
          const signKey = stringValue(h?.sign);
          const hSign = ZH_ZODIAC[signKey] || signKey;
          const hDeg = formatDegree(h?.cusp ?? h?.lon);
          starLines.push(`· ${k}: ${hSign} ${hDeg}`);
        });
      }
    }

    if (starLines.length > 1) {
      techniquesUsed.push("本命星曜与宫位");
      sections.push(starLines.join("\n"));
    } else missing("本命星曜与宫位");
  }

  if (resolvedKeys.has("aspects")) {
    const aspectLines: string[] = ["【技法二：本命主要相位格局】"];
    const aspects = ["astrology", "hellenastro"].includes(kind) ? res.aspects : undefined;
    if (Array.isArray(aspects)) {
      techniquesUsed.push("相位格局与出入相");
      if (aspects.length === 0) aspectLines.push("· 已取得相位列表，当前列表为空。");
      aspects.slice(0, 16).forEach((rawAspect) => {
        const a = asRecord(rawAspect);
        if (!a) return;
        const name1 = stringValue(a.name1);
        const name2 = stringValue(a.name2);
        const aspName = stringValue(a.aspect);
        const p1 = ZH_PLANETS[name1] || name1;
        const p2 = ZH_PLANETS[name2] || name2;
        const asp = ZH_ASPECTS[aspName] || aspName;
        const orb = a.orb !== undefined ? `(容许度 ${Number(a.orb).toFixed(2)}°)` : "";
        const app = a.applying !== undefined ? (a.applying ? "入相" : "出相") : "";
        aspectLines.push(`· ${p1} 与 ${p2} 形成 ${asp} ${orb} ${app}`.trim());
      });
    } else {
      missing("相位格局与出入相");
      aspectLines.push("· 未取得相位列表，未推算替代结果。");
    }
    sections.push(aspectLines.join("\n"));
  }
}

export function appendEasternAndDivinationSections(state: TechniqueExtractionState): void {
  const { kind, res, resolvedKeys, techniquesUsed, sections, missing } = state;

  if (resolvedKeys.has("bazi")) {
    const baziLines: string[] = ["【技法四：东方四柱八字与十神藏干】"];
    const originalLines = baziOriginalContextLines(res);
    const four = asRecord(res.fourColumns) ?? asRecord(res.fourPillars) ?? asRecord(res.pillars) ?? {};
    const extractPillar = (rawPillar: unknown, defaultLabel: string) => {
      const p = asRecord(rawPillar);
      if (!p) return `${defaultLabel}: 待推算`;
      const stemObj = asRecord(p.stem);
      const branchObj = asRecord(p.branch);
      const stemText = stemObj ? stringValue(stemObj.cell) : stringValue(p.stem);
      const branchText = branchObj ? stringValue(branchObj.cell) : stringValue(p.branch);
      const gz = stringValue(p.ganzi) || `${stemText}${branchText}`;
      const rel = (stemObj ? stringValue(stemObj.relative) : "") || stringValue(p.relative);
      const naying = p.naying ? `[纳音: ${String(p.naying)}]` : "";
      return `${defaultLabel}: ${gz} (${rel || "干支"}) ${naying}`.trim();
    };

    if (four.year || four.month || four.day || four.time) {
      baziLines.push(`· ${extractPillar(four.year, "年柱")}`);
      baziLines.push(`· ${extractPillar(four.month, "月柱")}`);
      baziLines.push(`· ${extractPillar(four.day, "日柱(日元)")}`);
      baziLines.push(`· ${extractPillar(four.time, "时柱")}`);
      if (originalLines.length) baziLines.push(...originalLines);
    } else if (originalLines.length) {
      baziLines.push(...originalLines);
    } else if (res.ganzhi) {
      baziLines.push(`· 四柱干支：${String(res.ganzhi)}`);
    } else {
      baziLines.push("· 未取得八字四柱实算结果。");
    }
    if (baziLines.some((line) => !line.includes("未取得") && line !== baziLines[0])) {
      techniquesUsed.push("八字四柱与十神");
    } else missing("八字四柱与十神");
    sections.push(baziLines.join("\n"));
  }

  if (resolvedKeys.has("dayun")) {
    const dayunLines: string[] = ["【技法五：八字大运吉凶流转】"];
    const sourceDirs = baziOriginalLuckLines(res);
    const dirs = res.direction || res.dayun;
    if (Array.isArray(dirs) && dirs.length > 0) {
      dirs.slice(0, 8).forEach((rawDir, idx) => {
        const d = asRecord(rawDir);
        if (!d) return;
        const gz = stringValue(d.ganzi) || `${stringValue(d.stem)}${stringValue(d.branch)}` || stringValue(d.label);
        const age = d.age !== undefined ? `${String(d.age)}岁` : `运程${idx + 1}`;
        dayunLines.push(`· ${age}: ${gz} (${stringValue(d.relative) || "大运"})`);
      });
      if (sourceDirs.length) dayunLines.push(...sourceDirs);
    } else if (sourceDirs.length) {
      dayunLines.push(...sourceDirs);
    } else {
      dayunLines.push("· 当前盘面未提供经原版历法计算的大运，不推造起运岁数与运限。");
    }
    if ((Array.isArray(dirs) && dirs.length > 0) || sourceDirs.length > 0) {
      techniquesUsed.push("大运交运与流年");
    } else missing("大运交运与流年");
    sections.push(dayunLines.join("\n"));
  }

  if (resolvedKeys.has("ziwei") || resolvedKeys.has("sihua")) {
    const zwLines: string[] = ["【技法六：紫微斗数十二宫星曜与四化】"];
    const ziweiRec = asRecord(res.ziwei);
    const chartRec = asRecord(res.chart);
    const zwHouses = ziweiRec?.houses || chartRec?.houses || res.houses || [];
    const isZiweiHouses =
      Array.isArray(zwHouses) &&
      zwHouses.some((rawHouse) => {
        const h = asRecord(rawHouse);
        return (
          Array.isArray(h?.majorStars) ||
          Array.isArray(h?.starsMain) ||
          /命宫|身宫|兄弟宫|夫妻宫/.test(String(h?.name || ""))
        );
      });
    if (isZiweiHouses) {
      techniquesUsed.push("紫微斗数全景与四化");
      zwHouses.forEach((rawHouse) => {
        const h = asRecord(rawHouse);
        if (!h) return;
        const houseName = stringValue(h.name) || stringValue(h.label);
        const gz = stringValue(h.ganzi);
        const stars = Array.isArray(h.majorStars)
          ? h.majorStars
          : Array.isArray(h.starsMain)
            ? h.starsMain
            : [];
        const majorStars = stars
          .map((star) => {
            if (typeof star === "string") return star;
            const starRec = asRecord(star);
            if (!starRec) return "";
            const label = stringValue(starRec.name) || stringValue(starRec.label);
            const brightness = stringValue(starRec.brightness);
            return `${label}${brightness ? `(${brightness})` : ""}`;
          })
          .filter(Boolean)
          .join("、");
        zwLines.push(`· ${houseName} [${gz}]: ${majorStars || "未提供主星"}`);
      });
    } else {
      missing("紫微斗数全景与四化");
      zwLines.push("· 未取得可确认的紫微十二宫结果。");
    }
    sections.push(zwLines.join("\n"));
  }

  if (resolvedKeys.has("liuyao")) {
    const lyLines: string[] = ["【技法七：周易六爻卦象与世应断法】"];
    if (res.guaName) lyLines.push(`· 本卦名称：${String(res.guaName)}`);
    if (Array.isArray(res.yaos) && res.yaos.length > 0) {
      res.yaos.forEach((rawYao) => {
        const y = asRecord(rawYao);
        if (!y) return;
        const pos = stringValue(y.name) || `第${String(y.pos)}爻`;
        const sixKin = stringValue(y.sixKin);
        const sixGod = stringValue(y.sixGod);
        const branch = stringValue(y.branch);
        const moving = y.moving ? `[动爻 ${stringValue(y.movingSymbol) || "○"}]` : "";
        const sy = y.shiYing ? `[${String(y.shiYing)}]` : "";
        lyLines.push(`· ${pos} ${sy}: ${sixGod} ${sixKin} ${branch} ${moving}`.trim());
      });
    }
    if (res.guaName || (Array.isArray(res.yaos) && res.yaos.length > 0)) {
      techniquesUsed.push("周易六爻纳甲");
    } else {
      missing("周易六爻纳甲");
      lyLines.push("· 未取得六爻实算结果。");
    }
    sections.push(lyLines.join("\n"));
  }

  const directCore: Array<{ key: string; label: string; kinds: string[]; valid: boolean }> = [
    { key: "qimen", label: "奇门遁甲九宫格局", kinds: ["qimen", "dunjia"], valid: [res.qiju, res.pattern, res.palaces, res.ninePalaces].some(hasEvidence) },
    { key: "qizheng", label: "七政四余", kinds: ["qizheng", "guolao", "qizhengkin"], valid: [res.planets, res.objects, res.chart].some(hasEvidence) },
    { key: "taiyi", label: "太乙神数", kinds: ["taiyi"], valid: [res.raw, res.taiyiPalace, res.palaces].some(hasEvidence) },
    { key: "jinkou", label: "金口诀", kinds: ["jinkou"], valid: [res.rows, res.plates, res.sections].some(hasEvidence) },
  ];
  for (const item of directCore) {
    if (!resolvedKeys.has(item.key)) continue;
    if (item.kinds.includes(kind) && item.valid) {
      techniquesUsed.push(item.label);
      sections.push(`【${item.label} · 本盘真实返回】\n${JSON.stringify(res, null, 2).slice(0, 16000)}`);
    } else missing(item.label);
  }
  if (resolvedKeys.has("dignities")) missing("古典尊贵力量 (Dignities)");
}

export function appendVedicAndSnapshotSections(state: TechniqueExtractionState): void {
  const { chart, params, res, isIndia, resolvedKeys, selectedKeys, options, techniquesUsed, sections, missing } = state;

  const india = asRecord(res.india) ?? asRecord(res.vedic) ?? res;
  const indiaChart = asRecord(india.chart);
  const indiaJyotish = asRecord(india.jyotish);
  const indiaParams = asRecord(india.params);
  let indiaText = "";
  const hasIndiaResult = Boolean(
    (Array.isArray(indiaChart?.objects) && indiaChart.objects.length > 0) ||
      (indiaJyotish && Object.keys(indiaJyotish).length > 0),
  );
  if (isIndia && hasIndiaResult && india.chart) {
    try {
      indiaText = buildIndiaSnapshotTextGuarded(
        india,
        indiaParams || params,
        Number(indiaParams?.chartnum ?? params.chartnum ?? 1),
      );
    } catch {
      indiaText = "";
    }
  }
  if (
    !indiaText &&
    resolvedKeys.has("vedic") &&
    (options.requiredSourceSignature === undefined || options.requiredSourceSignature === sourceSignature(chart))
  ) {
    const saved = resolveTechniqueSnapshotForChart("indiachart", chart, options.snapshots);
    if (saved && (options.requiredSourceSignature === undefined || saved.meta?.sourceSignature === options.requiredSourceSignature)) {
      indiaText = saved.content;
    }
  }
  if (resolvedKeys.has("vedic")) {
    if (indiaText) {
      techniquesUsed.push("印度吠陀占星");
      sections.push(`【印度吠陀占星 · 实算】\n${indiaText}`);
    } else missing("印度吠陀占星");
  }
  if (resolvedKeys.has("nakshatra")) {
    const nakshatras = isIndia ? asRecord(indiaJyotish?.nakshatras) : null;
    if (nakshatras && Object.keys(nakshatras).length) {
      techniquesUsed.push("吠陀二十七月宿 (Nakshatras)");
      sections.push(`【吠陀月宿 · 实算】\n${JSON.stringify(nakshatras, null, 2)}`);
    } else missing("吠陀二十七月宿 (Nakshatras)");
  }
  if (resolvedKeys.has("dasha")) {
    const dasha = isIndia ? asRecord(indiaJyotish?.dasha) : null;
    if (dasha && Object.keys(dasha).length) {
      techniquesUsed.push("维姆绍塔里达夏限运 (Vimshottari Dasha)");
      sections.push(`【达夏限运 · 实算】\n${JSON.stringify(dasha, null, 2)}`);
    } else missing("维姆绍塔里达夏限运 (Vimshottari Dasha)");
  }

  const mountedModules = new Set<string>();
  const required = options.requiredSourceSignature;
  const scopedSnapshots =
    required === undefined
      ? options.snapshots
      : (options.snapshots ?? listTechniqueSnapshots()).filter(
          (record) => required === sourceSignature(chart) && record.meta?.sourceSignature === required,
        );
  for (const key of selectedKeys) {
    const definition =
      SUPPORTED_TECHNIQUES.find((item) => item.key === key) ||
      SUPPORTED_TECHNIQUES.find((item) => item.originalKey === key);
    if (CORE_KEY_SET.has(key) && !definition?.originalKey) continue;
    const label = definition?.name || originalTechniqueLabel(key);
    const lookupKey = definition?.originalKey || key;
    if (mountedModules.has(lookupKey)) continue;
    mountedModules.add(lookupKey);
    const record = resolveTechniqueSnapshotForChart(lookupKey, chart, scopedSnapshots);
    if (!record) {
      if (ORIGINAL_COVERED_BY_CORE[key] && !definition?.originalKey) continue;
      missing(label);
      continue;
    }
    sections.push(
      `【${label}】（原版技法模块快照 · ${record.module}${record.createdAt ? ` · ${record.createdAt}` : ""}）\n${record.content.trim()}`,
    );
    if (!techniquesUsed.includes(label)) techniquesUsed.push(label);
  }
}

export function renderMountedSnapshotsForChart(
  chart: UnknownRecord,
  selectedKeys: string[],
  options: { includeMountedSnapshots?: boolean; requiredSourceSignature?: string },
  techniquesUsed: string[],
): string {
  const required = options.requiredSourceSignature;
  const selectedAliases = new Set(
    selectedKeys.flatMap((key) => [key, ORIGINAL_COVERED_BY_CORE[key], ...getTechniqueAliasList(key)].filter(Boolean)),
  );
  const snapshotKeys: Record<string, string[]> = {
    india: ["vedic", "indiachart"], liuyao: ["liuyao", "sixyao"], fenzhi: ["jieqi"],
    dice: ["otherbu"], tarot: ["tarot"], qimen: ["qimen"],
    qizheng: ["qizheng", "guolao"], qizhengkin: ["qizhengkin"],
    calendar: ["huangli", "rizi"], direction: [],
  };
  const snapshots =
    options.includeMountedSnapshots === false || (required !== undefined && required !== sourceSignature(chart))
      ? []
      : collectMountedAiSnapshots(required).filter((snapshot) => {
          const parts = snapshot.id.split(".");
          const aliases = [...parts, ...(snapshotKeys[parts[0]] || [])];
          return (
            aliases.some((alias) => selectedAliases.has(alias)) &&
            ((!snapshot.sourceSignature && !techniqueSnapshotRequiresSource(parts[0])) ||
              snapshot.sourceSignature === sourceSignature(chart))
          );
        });
  const snapshotText = renderAiSnapshots(snapshots);
  for (const snapshot of snapshots) {
    if (!techniquesUsed.includes(snapshot.title)) techniquesUsed.push(snapshot.title);
  }
  return snapshotText;
}
