import { findBaZiSchoolDecision } from "../settings/baziSettingsConstants";
import { filterBaziShenShaByGroups, type BaZiShenShaGroups } from "../baziShenShaGroupsSource";
import { collectBaZiPillarGods } from "../baziPillarGodsSource";
import {
  NaYin,
  ZHI_CANG_GAN,
  getChangSheng,
  getRelation,
  getXunEmpty,
  type FlowSelection,
} from "../BaZiLuckFlowPanel";
import {
  asBaZiResult,
  getBranchCell,
  getBranchNode,
  getStemCell,
  getStemNode,
  isRecord,
  type BaZiPillarLike,
  type BaZiPillarNode,
  type BaZiResultData,
  type BaZiResultInput,
  type BaZiStemBranchNode,
} from "../baziTypes";
import { BRANCH_MAIN_STEM, ELEMENT_ZH_LABEL, STEM_ELEMENT, formatRel } from "./baziFineRelations";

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

export interface BaZiSchoolMark {
  label: string;
  verdict: string;
  xi: string[];
  ji: string[];
  roles?: Record<string, string>;
  bar?: string;
  note?: string;
}

function asPillarNode(value: unknown): BaZiPillarNode | undefined {
  return isRecord(value) ? (value as BaZiPillarNode) : undefined;
}

export function buildBaZiFineColumns({
  baziResult,
  mode,
  showDaYun,
  activeLuck,
  activeYear,
  flowSelection,
  showShenSha,
  shenshaGroups,
}: {
  baziResult: BaZiResultInput;
  mode: "fine" | "simple";
  showDaYun?: boolean;
  activeLuck?: BaZiPillarLike;
  activeYear?: BaZiPillarLike;
  flowSelection?: FlowSelection | null;
  showShenSha: boolean;
  shenshaGroups?: BaZiShenShaGroups;
}): BaZiColumnData[] {
  if (!baziResult) return [];
  const data = asBaZiResult(baziResult);
  const four = data.fourColumns || {};
  const dayStem = getStemCell(four.day);

  const buildCol = (
    title: string,
    pInput: BaZiPillarLike,
    kind: "flow" | "luck" | "natal" | "day",
    isStart = false,
  ): BaZiColumnData => {
    const p = asPillarNode(pInput);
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
    const raw = asPillarNode(p.rawDirect) || p;
    const stem = getStemCell(raw) || (typeof p.stem === "string" ? p.stem : "");
    const branch = getBranchCell(raw) || (typeof p.branch === "string" ? p.branch : "");
    const stemRel =
      formatRel(getStemNode(raw)?.relative || p.stemRel || raw.stemRel) ||
      (stem && dayStem ? getRelation(dayStem, stem) : "");
    // PC shortRel(branch) only reads a genuine ten-god field;
    // 十二长生 cannot be used as a surrogate for 副星.
    const branchRel = formatRel(getBranchNode(raw)?.relative || p.branchRel || raw.branchRel);

    const hiddenList: string[] = [];
    const appendHidden = (list: BaZiStemBranchNode[]) => {
      list.forEach((s) => {
        if (s) hiddenList.push(`${s.cell || ""}${formatRel(s.relative)}`);
      });
    };
    if (Array.isArray(raw.stemInBranch) && raw.stemInBranch.length > 0) {
      appendHidden(raw.stemInBranch);
    } else if (Array.isArray(p.stemInBranch) && p.stemInBranch.length > 0) {
      appendHidden(p.stemInBranch);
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

  const dirs = Array.isArray(data.direction) ? data.direction : [];
  const hasDirs = dirs.length > 0;

  let luckTarget: BaZiPillarLike = null;
  let yearTarget: BaZiPillarLike = null;

  if (flowSelection) {
    luckTarget = flowSelection.luckPillar;
    yearTarget = flowSelection.yearPillar;
  }

  const luckRec = isRecord(activeLuck) ? activeLuck : undefined;
  const yearRec = isRecord(activeYear) ? activeYear : undefined;
  const isSmall = (flowSelection?.luckType || luckRec?.type) === "small";

  if (!luckTarget && activeLuck !== undefined) {
    luckTarget = isSmall
      ? ((yearRec?.smallPillar ?? yearRec?.pillar) as BaZiPillarLike)
      : ((luckRec?.pillar ?? luckRec?.rawDirect ?? activeLuck) as BaZiPillarLike);
  }
  if (!yearTarget && activeYear !== undefined) {
    yearTarget = isSmall
      ? ((yearRec?.liunianPillar ?? yearRec?.pillar) as BaZiPillarLike)
      : ((yearRec?.pillar ?? yearRec?.rawDirect ?? activeYear) as BaZiPillarLike);
  }

  if (!luckTarget && hasDirs) {
    luckTarget = dirs[0]?.mainDirect || (dirs[0] as BaZiPillarLike);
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

  return flowCols.length > 0 ? [...flowCols, ...natals] : natals;
}

export function computeBaZiSchoolMark(
  baziData: BaZiResultData,
  school: string,
): BaZiSchoolMark | null {
  if (school === "mangpai") {
    const cells = baziData.mangpai?.cells;
    if (!Array.isArray(cells) || !cells.length) return null;
    const roles: Record<string, string> = {};
    for (const c of cells) if (typeof c?.label === "string") roles[c.label.charAt(0)] = c.role;
    const zhu = cells.filter((c) => c?.role === "主").map((c) => c.label).join("·");
    const bin = cells.filter((c) => c?.role === "宾").map((c) => c.label).join("·");
    return {
      label: "盲派",
      verdict: "",
      xi: [],
      ji: [],
      roles,
      bar: `主位 ${zhu || "—"} ｜ 宾位 ${bin || "—"}`,
      note: "盲派以日时为主位(自身)、年月为宾位(外界),看主宾做功。",
    };
  }
  const first = findBaZiSchoolDecision(baziData.gejuYongShen, school);
  if (first) {
    return {
      label: school === "tongguan" ? "通关取用" : first.school || "格局派",
      verdict: first.verdict || "",
      xi: Array.isArray(first.xi) ? first.xi : [],
      ji: Array.isArray(first.ji) ? first.ji : [],
    };
  }
  return null;
}

export function resolveSchoolCellClass(
  schoolMark: BaZiSchoolMark | null,
  showSchoolMarks: boolean,
  cell: string,
  branch = false,
): string {
  if (!schoolMark || !showSchoolMarks) return "";
  if (schoolMark.xi.includes(cell)) return " is-yong";
  if (schoolMark.ji.includes(cell)) return " is-ji";
  const gan = branch ? BRANCH_MAIN_STEM[cell] : cell;
  const el = STEM_ELEMENT[gan];
  const cn = el ? ELEMENT_ZH_LABEL[el] : undefined;
  if (cn && schoolMark.xi.includes(cn)) return " is-yong";
  if (cn && schoolMark.ji.includes(cn)) return " is-ji";
  return "";
}
