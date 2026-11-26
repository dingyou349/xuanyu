import React, { useMemo } from "react";
import { filterBaziShenShaByGroups, type BaZiShenShaGroups } from "./baziShenShaGroupsSource";
import { collectBaZiPillarGods } from "./baziPillarGodsSource";
import {
  NaYin,
  getRelation,
  getXunEmpty,
  getChangSheng,
  ZHI_CANG_GAN,
  type FlowSelection,
} from "./BaZiLuckFlowPanel";

// ==========================================
// 国学八字细盘权威算法与关系定义 (对齐 PC BaZiFineChart.js)
// ==========================================

const GAN_HE: [string, string, string][] = [
  ["甲", "己", "土"],
  ["乙", "庚", "金"],
  ["丙", "辛", "水"],
  ["丁", "壬", "木"],
  ["戊", "癸", "火"],
];

const GAN_CHONG: [string, string][] = [
  ["甲", "庚"],
  ["乙", "辛"],
  ["丙", "壬"],
  ["丁", "癸"],
];

const ZHI_LIUHE: [string, string, string][] = [
  ["子", "丑", "土"],
  ["寅", "亥", "木"],
  ["卯", "戌", "火"],
  ["辰", "酉", "金"],
  ["巳", "申", "水"],
  ["午", "未", "火"],
];

const ZHI_CHONG: [string, string][] = [
  ["子", "午"],
  ["丑", "未"],
  ["寅", "申"],
  ["卯", "酉"],
  ["辰", "戌"],
  ["巳", "亥"],
];

const ZHI_SANHE: [[string, string, string], string][] = [
  [["申", "子", "辰"], "水"],
  [["亥", "卯", "未"], "木"],
  [["寅", "午", "戌"], "火"],
  [["巳", "酉", "丑"], "金"],
];

const ZHI_SANHUI: [[string, string, string], string][] = [
  [["寅", "卯", "辰"], "木"],
  [["巳", "午", "未"], "火"],
  [["申", "酉", "戌"], "金"],
  [["亥", "子", "丑"], "水"],
];

const ZHI_XING: [string, string][] = [
  ["寅", "巳"],
  ["巳", "申"],
  ["申", "寅"],
  ["丑", "戌"],
  ["戌", "未"],
  ["未", "丑"],
  ["子", "卯"],
  ["辰", "辰"],
  ["午", "午"],
  ["酉", "酉"],
  ["亥", "亥"],
];

const ZHI_HAI: [string, string][] = [
  ["子", "未"],
  ["丑", "午"],
  ["寅", "巳"],
  ["卯", "辰"],
  ["申", "亥"],
  ["酉", "戌"],
];

const ZHI_PO: [string, string][] = [
  ["子", "酉"],
  ["午", "卯"],
  ["申", "巳"],
  ["寅", "亥"],
  ["辰", "丑"],
  ["戌", "未"],
];

const STEM_ELEMENT: Record<string, string> = {
  甲: "Wood",
  乙: "Wood",
  丙: "Fire",
  丁: "Fire",
  戊: "Earth",
  己: "Earth",
  庚: "Metal",
  辛: "Metal",
  壬: "Water",
  癸: "Water",
};

const BRANCH_MAIN_STEM: Record<string, string> = {
  子: "癸",
  丑: "己",
  寅: "甲",
  卯: "乙",
  辰: "戊",
  巳: "丙",
  午: "丁",
  未: "己",
  申: "庚",
  酉: "辛",
  戌: "戊",
  亥: "壬",
};

const ELEMENT_INDEX: Record<string, number> = {
  Wood: 0,
  wood: 0,
  木: 0,
  Fire: 1,
  fire: 1,
  火: 1,
  Earth: 2,
  earth: 2,
  土: 2,
  Metal: 3,
  metal: 3,
  金: 3,
  Water: 4,
  water: 4,
  水: 4,
};

const ELEMENT_COLOR_VARS: Record<string, string> = {
  Wood: "var(--horosa-bazi-wood)",
  Fire: "var(--horosa-bazi-fire)",
  Earth: "var(--horosa-bazi-earth)",
  Metal: "var(--horosa-bazi-metal)",
  Water: "var(--horosa-bazi-water)",
};

const TEN_GOD_MSG: Record<string, string> = {
  才: "偏财",
  财: "正财",
  伤: "伤官",
  食: "食神",
  杀: "七杀",
  官: "正官",
  印: "正印",
  枭: "偏印",
  比: "比肩",
  劫: "劫财",
  日元: "日元",
};

function formatRel(rel?: string): string {
  if (!rel) return "";
  if (rel === "日元") return "日元";
  return TEN_GOD_MSG[rel] || rel;
}

function cellElementIndex(cell?: string): number | null {
  if (!cell) return null;
  const stem = STEM_ELEMENT[cell] ? cell : BRANCH_MAIN_STEM[cell];
  const el = STEM_ELEMENT[stem];
  const idx = el ? ELEMENT_INDEX[el] : undefined;
  return idx === undefined ? null : idx;
}

function interactionOf(ea: number | null, eb: number | null): "same" | "forward" | "backward" | null {
  if (ea === null || eb === null) return null;
  if (ea === eb) return "same";
  if ((ea + 1) % 5 === eb) return "forward";
  if ((eb + 1) % 5 === ea) return "backward";
  return null;
}

interface RelationItem {
  key: string;
  start: number;
  end: number;
  label: string;
  type: string;
  lane?: number;
}

function pairRelations(
  values: string[],
  pairs: ([string, string] | [string, string, string])[],
  type: string,
  fixedLabel?: string,
): RelationItem[] {
  const rels: RelationItem[] = [];
  for (let i = 0; i < values.length; i++) {
    for (let j = i + 1; j < values.length; j++) {
      const a = values[i];
      const b = values[j];
      if (!a || !b) continue;
      for (const pair of pairs) {
        if ((a === pair[0] && b === pair[1]) || (a === pair[1] && b === pair[0])) {
          const label = fixedLabel || (pair as any)[2] || "";
          rels.push({
            key: `${type}-${i}-${j}-${label}`,
            start: i,
            end: j,
            label,
            type,
          });
        }
      }
    }
  }
  return rels;
}

function groupRelations(
  values: string[],
  groups: [[string, string, string], string][],
  type: string,
): RelationItem[] {
  const rels: RelationItem[] = [];
  groups.forEach((group) => {
    const branches = group[0];
    const label = group[1];
    const idxs = branches.map((b) => values.indexOf(b)).filter((idx) => idx >= 0);
    if (idxs.length === branches.length) {
      const start = Math.min(...idxs);
      const end = Math.max(...idxs);
      rels.push({
        key: `${type}-${start}-${end}-${label}`,
        start,
        end,
        label,
        type,
      });
    }
  });
  return rels;
}

function compactRelations(rels: RelationItem[], limit: number): RelationItem[] {
  const seen = new Set<string>();
  return rels
    .filter((item) => {
      if (seen.has(item.key)) return false;
      seen.add(item.key);
      return true;
    })
    .sort((a, b) => (b.end - a.start) - (a.end - a.start))
    .slice(0, limit);
}

function relOverlaps(a: RelationItem, b: RelationItem): boolean {
  return !(a.end < b.start || a.start > b.end);
}

function layoutRelations(rels: RelationItem[]): RelationItem[] {
  const lanes: RelationItem[][] = [];
  return rels.map((item) => {
    let lane = lanes.findIndex((line) => !line.some((existing) => relOverlaps(existing, item)));
    if (lane < 0) {
      lane = lanes.length;
      lanes.push([]);
    }
    const next = { ...item, lane };
    lanes[lane].push(next);
    return next;
  });
}

function elementClass(label: string): string {
  const map: Record<string, string> = {
    木: "wood",
    火: "fire",
    土: "earth",
    金: "metal",
    水: "water",
    冲: "clash",
    刑: "xing",
    害: "hai",
    破: "po",
  };
  return map[label] || "neutral";
}

export interface BaZiColumnData {
  title: string;
  kind: "flow" | "luck" | "natal" | "day";
  stem: string;
  branch: string;
  stemRel?: string;
  branchRel?: string;
  hidden: string[];
  shenSha: string[];
  naying?: string;
  nayingPhase?: string;
  ganziPhase?: string;
  xunEmpty?: string;
  isNatalStart?: boolean;
}

export interface BaZiFineBoardProps {
  baziResult: any;
  /** "simple" mirrors the original 简盘: four natal columns, no NaYin/phase/xun rows. */
  mode?: "fine" | "simple";
  showDaYun?: boolean;
  activeLuck?: any;
  activeYear?: any;
  flowSelection?: FlowSelection | any;
  showRelations?: boolean;
  showSchoolMarks?: boolean;
  onlyZiGanShen?: boolean;
  showShenSha?: boolean;
  shenshaGroups?: BaZiShenShaGroups;
  phaseType?: number;
  school?: string;
}

export const BaZiFineBoard: React.FC<BaZiFineBoardProps> = ({
  baziResult,
  mode = "fine",
  showDaYun,
  activeLuck,
  activeYear,
  flowSelection,
  showRelations = true,
  showSchoolMarks = false,
  onlyZiGanShen = false,
  showShenSha = true,
  shenshaGroups,
  phaseType,
  school = "zonghe",
}) => {
  const columns = useMemo<BaZiColumnData[]>(() => {
    if (!baziResult) return [];
    const four = baziResult.fourColumns || {};
    const dayStem = four.day?.stem?.cell || "";

    const buildCol = (
      title: string,
      p: any,
      kind: "flow" | "luck" | "natal" | "day",
      isStart = false,
    ): BaZiColumnData => {
      if (!p) {
        return {
          title,
          kind,
          stem: "",
          branch: "",
          hidden: [],
          shenSha: [],
          isNatalStart: isStart,
        };
      }
      const raw = p.rawDirect || p;
      const stem =
        raw.stem?.cell ||
        (typeof raw.stem === "string" ? raw.stem : "") ||
        raw.ganzi?.charAt(0) ||
        p.stem ||
        "";
      const branch =
        raw.branch?.cell ||
        (typeof raw.branch === "string" ? raw.branch : "") ||
        raw.ganzi?.charAt(1) ||
        p.branch ||
        "";
      const stemRel =
        formatRel(raw.stem?.relative || p.stemRel || raw.stemRel) ||
        (stem && dayStem ? getRelation(dayStem, stem) : "");
      // PC shortRel(branch) only reads a genuine ten-god field;
      // 十二长生 cannot be used as a surrogate for 副星.
      const branchRel = formatRel(raw.branch?.relative || p.branchRel || raw.branchRel);

      const hiddenList: string[] = [];
      if (Array.isArray(raw.stemInBranch) && raw.stemInBranch.length > 0) {
        raw.stemInBranch.forEach((s: any) => {
          if (s) {
            hiddenList.push(`${s.cell || ""}${formatRel(s.relative)}`);
          }
        });
      } else if (Array.isArray(p.stemInBranch) && p.stemInBranch.length > 0) {
        p.stemInBranch.forEach((s: any) => {
          if (s) {
            hiddenList.push(`${s.cell || ""}${formatRel(s.relative)}`);
          }
        });
      } else if (branch && ZHI_CANG_GAN[branch]) {
        ZHI_CANG_GAN[branch].forEach((cg) => {
          const rel = dayStem ? getRelation(dayStem, cg) : "";
          hiddenList.push(`${cg}${formatRel(rel)}`);
        });
      }

      const gods = showShenSha
        ? filterBaziShenShaByGroups(
            Array.from(new Set([...collectBaZiPillarGods(raw), ...(raw !== p ? collectBaZiPillarGods(p) : [])])),
            shenshaGroups,
          )
        : [];

      const gz = stem && branch ? `${stem}${branch}` : raw.ganzi || p.ganzi || "";
      const derivedNaying = NaYin[gz] || "";
      const derivedChangSheng = dayStem && branch ? getChangSheng(dayStem, branch) : "";
      const derivedXunEmpty = stem && branch ? getXunEmpty(stem, branch) : "";

      return {
        title,
        kind,
        stem,
        branch,
        stemRel: kind === "day" ? "日元" : stemRel,
        branchRel,
        hidden: hiddenList,
        shenSha: Array.from(new Set(gods.filter(Boolean))),
        naying: raw.naying || p.naYin || p.naying || derivedNaying || "",
        nayingPhase: raw.nayingPhase || p.nayingPhase || "",
        ganziPhase: raw.ganziPhase || p.ganziPhase || derivedChangSheng || "",
        xunEmpty: raw.xunEmpty || p.xunEmpty || derivedXunEmpty || "",
        isNatalStart: isStart,
      };
    };

    const natals = [
      buildCol("年柱", four.year, "natal", mode !== "simple"),
      buildCol("月柱", four.month, "natal"),
      buildCol("日柱", four.day, "day"),
      buildCol("时柱", four.time, "natal"),
    ];

    if (mode === "simple" || showDaYun === false) {
      return natals;
    }

    // Check if DaYun & LiuNian are present
    const dirs = Array.isArray(baziResult?.direction) ? baziResult.direction : [];
    const hasDirs = dirs.length > 0;

    // 解析选中大运与流年 (严格对齐 PC 星阙端 BaZiFineChart.js 路由规范)
    let luckTarget: any = null;
    let yearTarget: any = null;

    if (flowSelection) {
      luckTarget = flowSelection.luckPillar;
      yearTarget = flowSelection.yearPillar;
    }

    const isSmall = (flowSelection?.luckType || activeLuck?.type) === "small";

    if (!luckTarget && activeLuck !== undefined) {
      luckTarget = isSmall
        ? (activeYear?.smallPillar || activeYear?.pillar)
        : (activeLuck?.pillar || activeLuck?.rawDirect || activeLuck);
    }
    if (!yearTarget && activeYear !== undefined) {
      yearTarget = isSmall
        ? (activeYear?.liunianPillar || activeYear?.pillar)
        : (activeYear?.pillar || activeYear?.rawDirect || activeYear);
    }

    // 默认兜底（未选择且未传入时，取首步大运）
    if (!luckTarget && hasDirs) {
      luckTarget = dirs[0]?.mainDirect || dirs[0];
    }
    if (!yearTarget && hasDirs && Array.isArray(dirs[0]?.subDirect) && dirs[0].subDirect.length > 0) {
      yearTarget = dirs[0].subDirect[0];
    }

    const flowCols: BaZiColumnData[] = [];
    if (yearTarget) {
      flowCols.push(buildCol("流年", yearTarget, "flow"));
    }
    if (luckTarget) {
      flowCols.push(buildCol("大运", luckTarget, "luck"));
    }

    if (flowCols.length > 0) {
      return [...flowCols, ...natals];
    }

    return natals;
  }, [baziResult, activeLuck, activeYear, flowSelection, showDaYun, mode, showShenSha, shenshaGroups]);

  // Compute Stem Relations & Branch Relations
  const stemRelations = useMemo(() => {
    const values = columns.map((c) => c.stem);
    const rels = [
      ...pairRelations(values, GAN_HE, "stem-he"),
      ...(showRelations ? pairRelations(values, GAN_CHONG, "stem-chong", "冲") : []),
    ];
    return compactRelations(rels, 4);
  }, [columns, showRelations]);

  const branchRelations = useMemo(() => {
    const values = columns.map((c) => c.branch);
    const rels = [
      ...groupRelations(values, ZHI_SANHE, "branch-sanhe"),
      ...groupRelations(values, ZHI_SANHUI, "branch-sanhui"),
      ...pairRelations(values, ZHI_LIUHE, "branch-liuhe"),
      ...(showRelations ? [
        ...pairRelations(values, ZHI_CHONG, "branch-chong", "冲"),
        ...pairRelations(values, ZHI_XING, "branch-xing", "刑"),
        ...pairRelations(values, ZHI_HAI, "branch-hai", "害"),
        ...pairRelations(values, ZHI_PO, "branch-po", "破"),
      ] : []),
    ];
    return compactRelations(rels, 9);
  }, [columns, showRelations]);

  // School Mark
  const schoolMark = useMemo(() => {
    if (school === "mangpai") {
      const cells = baziResult?.mangpai?.cells;
      if (!Array.isArray(cells) || !cells.length) return null;
      const roles: Record<string, string> = {};
      for (const c of cells) if (typeof c?.label === "string") roles[c.label.charAt(0)] = c.role;
      const zhu = cells.filter((c: any) => c?.role === "主").map((c: any) => c.label).join("·");
      const bin = cells.filter((c: any) => c?.role === "宾").map((c: any) => c.label).join("·");
      return {
        label: "盲派", verdict: "", xi: [] as string[], ji: [] as string[],
        roles, bar: `主位 ${zhu || "—"} ｜ 宾位 ${bin || "—"}`,
        note: "盲派以日时为主位(自身)、年月为宾位(外界),看主宾做功。",
      };
    }
    const gy = baziResult?.gejuYongShen;
    if (gy && Array.isArray(gy.schools) && gy.schools.length > 0) {
      const schoolLabels: Record<string, string> = {
        fuyi: "扶抑派", geju: "格局派", tiaohou: "调候派", bingyao: "病药派",
      };
      const wanted = schoolLabels[school];
      if (!wanted) return null;
      const first = gy.schools.find((row: any) => row?.school === wanted);
      if (!first) return null;
      return {
        label: first.school || "格局派",
        verdict: first.verdict || "",
        xi: Array.isArray(first.xi) ? first.xi : [],
        ji: Array.isArray(first.ji) ? first.ji : [],
      };
    }
    return null;
  }, [baziResult, school]);

  const schoolClass = (cell: string, branch = false): string => {
    if (!schoolMark || !showSchoolMarks) return "";
    if (schoolMark.xi.includes(cell)) return " is-yong";
    if (schoolMark.ji.includes(cell)) return " is-ji";
    const gan = branch ? BRANCH_MAIN_STEM[cell] : cell;
    const el = STEM_ELEMENT[gan];
    const cn = ({Wood:"木",Fire:"火",Earth:"土",Metal:"金",Water:"水"} as Record<string,string>)[el];
    if (cn && schoolMark.xi.includes(cn)) return " is-yong";
    if (cn && schoolMark.ji.includes(cn)) return " is-ji";
    return "";
  };

  const N = columns.length;
  if (!N) return null;

  // Horizontal adjacent element interaction
  const stemElements = columns.map((c) => cellElementIndex(c.stem));
  const branchElements = columns.map((c) => cellElementIndex(c.branch));

  const stemHConns: { i: number; rel: string }[] = [];
  for (let i = 0; i < N - 1; i++) {
    const r = interactionOf(stemElements[i], stemElements[i + 1]);
    if (r && r !== "same") stemHConns.push({ i, rel: r });
  }

  const branchHConns: { i: number; rel: string }[] = [];
  for (let i = 0; i < N - 1; i++) {
    const r = interactionOf(branchElements[i], branchElements[i + 1]);
    if (r && r !== "same") branchHConns.push({ i, rel: r });
  }

  // Relations layout
  const laidStem = layoutRelations(stemRelations);
  const stemLaneCount = laidStem.reduce((max, it) => Math.max(max, (it.lane || 0) + 1), 1);
  const stemGridH = Math.max(26, stemLaneCount * 22 + 4);

  const laidBranch = layoutRelations(branchRelations);
  const branchLaneCount = laidBranch.reduce((max, it) => Math.max(max, (it.lane || 0) + 1), 1);
  const branchGridH = Math.max(26, branchLaneCount * 22 + 4);

  // FenYe Month Ruler
  const siling = baziResult?.fenYe?.ruler?.gan || "";

  return (
    <div className={`horosa-bazi-fine-chart ${N === 4 ? "horosa-bazi-fine-chart-core" : ""} ${mode === "simple" ? "horosa-bazi-fine-chart-simple" : ""}`.trim()}>
      {/* School Mark Bar */}
      {schoolMark && showSchoolMarks && (
        <div className="horosa-bazi-fine-school-bar" title={schoolMark.note || ""}>
          <span className="horosa-bazi-fine-school-name">
            {schoolMark.label}
            {schoolMark.verdict ? ` · ${schoolMark.verdict}` : ""}
          </span>
          {schoolMark.xi.length > 0 && (
            <span className="horosa-bazi-fine-school-xi">
              喜 {schoolMark.xi.join(" · ")}
            </span>
          )}
          {schoolMark.ji.length > 0 && (
            <span className="horosa-bazi-fine-school-ji">
              忌 {schoolMark.ji.join(" · ")}
            </span>
          )}
          {schoolMark.bar && <span className="horosa-bazi-fine-school-role">{schoolMark.bar}</span>}
        </div>
      )}

      {/* Header Row */}
      <div
        className="horosa-bazi-fine-row horosa-bazi-fine-header"
        style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
      >
        <div className="horosa-bazi-fine-label" />
        {columns.map((c, i) => (
          <div
            key={i}
            className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
          >
            {c.title}
            {showSchoolMarks && schoolMark?.roles?.[c.title.charAt(0)] &&
              <em className={`horosa-bazi-fine-role-tag ${schoolMark.roles[c.title.charAt(0)] === "主" ? "is-zhu" : "is-bin"}`}>
                {schoolMark.roles[c.title.charAt(0)]}
              </em>}
          </div>
        ))}
      </div>

      {/* Main Star (Stem Ten God) */}
      <div
        className="horosa-bazi-fine-row horosa-bazi-fine-main-star-row"
        style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
      >
        <div className="horosa-bazi-fine-label">主星</div>
        {columns.map((c, i) => (
          <div
            key={i}
            className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
          >
            <strong style={{ color: c.kind === "day" ? "var(--horosa-bazi-fire)" : undefined }}>
              {c.stemRel || "—"}
            </strong>
          </div>
        ))}
      </div>

      {/* Upper Relations Grid (Stem Bridges) */}
      {laidStem.length > 0 && (
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-relation-row"
          style={{
            gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))`,
            minHeight: stemGridH,
          }}
        >
          <div className="horosa-bazi-fine-label" />
          <div
            className="horosa-bazi-fine-relation-grid"
            style={{ gridColumn: `2 / span ${N}`, height: stemGridH }}
          >
            {laidStem.map((item) => {
              const left = ((item.start + 0.5) / N) * 100;
              const width = Math.max(0, ((item.end - item.start) / N) * 100);
              return (
                <div
                  key={item.key}
                  className={`horosa-bazi-fine-relation horosa-bazi-fine-relation-${elementClass(item.label)}`}
                  style={{
                    left: `${left}%`,
                    top: `${(item.lane || 0) * 22}px`,
                    width: `${width}%`,
                  }}
                >
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Heavenly Stem Row with Horizontal Interconnections */}
      <div className="horosa-bazi-fine-row-wrap">
        {stemHConns.length > 0 && (
          <div className="horosa-bazi-fine-hconn-layer" style={{ left: 62 }}>
            {stemHConns.map((c) => {
              const left = ((c.i + 0.68) / N) * 100;
              const width = (0.64 / N) * 100;
              const arrow = c.rel === "forward" ? "right" : "left";
              return (
                <div
                  key={`stem-c-${c.i}`}
                  className="horosa-bazi-fine-conn horosa-bazi-fine-conn-h"
                  style={{ left: `${left}%`, width: `${width}%`, top: "50%" }}
                >
                  <span className="horosa-bazi-fine-conn-line" />
                  <span className={`horosa-bazi-fine-conn-arrow horosa-bazi-fine-conn-arrow-${arrow}`} />
                </div>
              );
            })}
          </div>
        )}
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-stem-row"
          style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
        >
          <div className="horosa-bazi-fine-label">天干</div>
          {columns.map((c, i) => {
            const el = STEM_ELEMENT[c.stem];
            const color = el ? ELEMENT_COLOR_VARS[el] : "var(--horosa-text)";
            return (
              <div
                key={i}
                className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
              >
                <span
                  className={`horosa-bazi-fine-glyph${schoolClass(c.stem)}`}
                  style={{ color }}
                >
                  {c.stem || "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Elemental 生克 interconnections are independent of 刑冲破害 toggle. */}
      {(
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-vconn-row"
          style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
          aria-hidden="true"
        >
          <div className="horosa-bazi-fine-label" />
          {columns.map((c, i) => {
            const r = interactionOf(stemElements[i], branchElements[i]);
            if (!r || r === "same") {
              return (
                <div
                  key={`vc-${i}`}
                  className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
                />
              );
            }
            const arrow = r === "forward" ? "down" : "up";
            return (
              <div
                key={`vc-${i}`}
                className={`horosa-bazi-fine-cell horosa-bazi-fine-vconn-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
              >
                <span className="horosa-bazi-fine-conn-vline" />
                <span className={`horosa-bazi-fine-conn-arrow horosa-bazi-fine-conn-arrow-${arrow}`} />
              </div>
            );
          })}
        </div>
      )}

      {/* Earthly Branch Row with Horizontal Interconnections */}
      <div className="horosa-bazi-fine-row-wrap">
        {branchHConns.length > 0 && (
          <div className="horosa-bazi-fine-hconn-layer" style={{ left: 62 }}>
            {branchHConns.map((c) => {
              const left = ((c.i + 0.68) / N) * 100;
              const width = (0.64 / N) * 100;
              const arrow = c.rel === "forward" ? "right" : "left";
              return (
                <div
                  key={`branch-c-${c.i}`}
                  className="horosa-bazi-fine-conn horosa-bazi-fine-conn-h"
                  style={{ left: `${left}%`, width: `${width}%`, top: "50%" }}
                >
                  <span className="horosa-bazi-fine-conn-line" />
                  <span className={`horosa-bazi-fine-conn-arrow horosa-bazi-fine-conn-arrow-${arrow}`} />
                </div>
              );
            })}
          </div>
        )}
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-branch-row"
          style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
        >
          <div className="horosa-bazi-fine-label">地支</div>
          {columns.map((c, i) => {
            const mainStem = BRANCH_MAIN_STEM[c.branch];
            const el = mainStem ? STEM_ELEMENT[mainStem] : undefined;
            const color = el ? ELEMENT_COLOR_VARS[el] : "var(--horosa-text)";
            return (
              <div
                key={i}
                className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
              >
                <span
                  className={`horosa-bazi-fine-glyph${schoolClass(c.branch,true)}`}
                  style={{ color }}
                >
                  {c.branch || "—"}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lower Relations Grid (Branch Hanging Bridges) */}
      {laidBranch.length > 0 && (
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-relation-row horosa-bazi-fine-branch-relations"
          style={{
            gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))`,
            minHeight: branchGridH,
          }}
        >
          <div className="horosa-bazi-fine-label" />
          <div
            className="horosa-bazi-fine-relation-grid"
            style={{ gridColumn: `2 / span ${N}`, height: branchGridH }}
          >
            {laidBranch.map((item) => {
              const left = ((item.start + 0.5) / N) * 100;
              const width = Math.max(0, ((item.end - item.start) / N) * 100);
              return (
                <div
                  key={item.key}
                  className={`horosa-bazi-fine-relation horosa-bazi-fine-relation-${elementClass(item.label)}`}
                  style={{
                    left: `${left}%`,
                    top: `${(item.lane || 0) * 22}px`,
                    width: `${width}%`,
                  }}
                >
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Branch Secondary Star (原版：仅取消「只显示地支藏干十神」时另立一行) */}
      {onlyZiGanShen === false && (
        <div
          className="horosa-bazi-fine-row horosa-bazi-fine-info-row"
          style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
        >
          <div className="horosa-bazi-fine-label">副星</div>
          {columns.map((c, i) => (
            <div
              key={i}
              className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
            >
              {c.branchRel || "—"}
            </div>
          ))}
        </div>
      )}

      {/* Hidden Stems */}
      <div
        className="horosa-bazi-fine-row horosa-bazi-fine-hidden-row"
        style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
      >
        <div className="horosa-bazi-fine-label">藏干</div>
        {columns.map((c, i) => (
          <div
            key={i}
            className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
          >
            {c.hidden.length > 0 ? (
              c.hidden.map((txt, sIdx) => {
                const isSiling = siling && c.title === "月柱" && txt.charAt(0) === siling;
                return (
                  <span
                    key={sIdx}
                    style={isSiling ? { color: "var(--horosa-gold)", fontWeight: 800 } : undefined}
                  >
                    {txt}
                  </span>
                );
              })
            ) : (
              <span className="horosa-bazi-fine-empty">—</span>
            )}
          </div>
        ))}
      </div>

      {/* 原版：盘面神煞行仅简盘列出；细盘神煞在右栏甲板。显隐/分组仍受开关控制。 */}
      {mode === "simple" && showShenSha && <div
        className="horosa-bazi-fine-row horosa-bazi-fine-shensha-row"
        style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
      >
        <div className="horosa-bazi-fine-label">神煞</div>
        {columns.map((c, i) => (
          <div
            key={i}
            className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
          >
            {c.shenSha.length > 0 ? (
              c.shenSha.slice(0, 6).map((txt, sIdx) => (
                <span key={sIdx}>{txt}</span>
              ))
            ) : (
              <span className="horosa-bazi-fine-empty">—</span>
            )}
          </div>
        ))}
      </div>}

      {mode !== "simple" && (
        <>
          {/* NaYin */}
          <div
            className="horosa-bazi-fine-row horosa-bazi-fine-info-row"
            style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
          >
            <div className="horosa-bazi-fine-label">纳音</div>
            {columns.map((c, i) => (
              <div
                key={i}
                className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
              >
                {c.naying || "—"}
              </div>
            ))}
          </div>

          {/* Windows fine board: 星运=日干对各支，自坐=每柱干对自身支。 */}
          {([
            ["星运", (c: BaZiColumnData) => getChangSheng(baziResult?.fourColumns?.day?.stem?.cell || "", c.branch, phaseType)],
            ["自坐", (c: BaZiColumnData) => getChangSheng(c.stem, c.branch, phaseType)],
          ] as const).map(([label, getPhase]) => (
            <div key={label} className="horosa-bazi-fine-row horosa-bazi-fine-info-row"
              style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}>
              <div className="horosa-bazi-fine-label">{label}</div>
              {columns.map((c, i) => (
                <div key={i} className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}>
                  {getPhase(c) || "—"}
                </div>
              ))}
            </div>
          ))}

          {/* Xun Empty (空亡) */}
          <div
            className="horosa-bazi-fine-row horosa-bazi-fine-info-row"
            style={{ gridTemplateColumns: `62px repeat(${N}, minmax(0, 1fr))` }}
          >
            <div className="horosa-bazi-fine-label">空亡</div>
            {columns.map((c, i) => (
              <div
                key={i}
                className={`horosa-bazi-fine-cell ${c.isNatalStart ? "horosa-bazi-fine-natal-start" : ""}`}
              >
                {c.xunEmpty || "—"}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
