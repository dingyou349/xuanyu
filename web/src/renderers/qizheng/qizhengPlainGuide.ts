import type { buildGuolaoMoiraInfoFacts } from "./qizhengMoiraTables";
export {
  QIZHENG_PLANET_GUIDE,
  QIZHENG_PALACE_GUIDE,
  HIGH_FREQ_QIZHENG_PALACES,
  QIZHENG_MINI_GLOSSARY,
} from "./qizhengPlainDictionaries";

export type QiZhengRingDensity = "clean" | "standard" | "full";

export type QiZhengSelectedTarget =
  | {
      kind: "planet";
      id: string;
      label: string;
      fullName: string;
      isTransit?: boolean;
      isElectionDynamic?: boolean;
      degree?: number | null;
      coordinate?: string;
      branch?: string | null;
      mansion?: string | null;
      dignity?: string;
      motion?: string;
      speed?: number | null;
      azimuth?: number | null;
      altitude?: number | null;
      mountainText?: string | null;
    }
  | {
      kind: "palace";
      branch: string;
      houseName: string;
      houseNumber?: string;
      branchLord?: string;
    }
  | {
      kind: "mansion";
      name: string;
      fullName?: string;
      startLon?: number | null;
      span?: number | null;
      occupants?: string[];
    }
  | {
      kind: "mountain";
      shan: string;
      centerDeg: number;
      plateLabel: string;
      element: string;
      occupants?: string[];
    };

export interface FourRoleCard {
  roleKey: "en" | "yong" | "nan" | "chou";
  badge: string;
  title: string;
  tone: string;
  starElement: string;
  planetLabel: string;
  planetFullName: string;
  branch: string | null;
  mansion: string | null;
  summary: string;
}

const ELEMENT_TO_PLANET: Record<string, { label: string; fullName: string }> = {
  木: { label: "木", fullName: "木星" },
  火: { label: "火", fullName: "火星" },
  土: { label: "土", fullName: "土星" },
  金: { label: "金", fullName: "金星" },
  水: { label: "水", fullName: "水星" },
  日: { label: "日", fullName: "太阳" },
  月: { label: "月", fullName: "太阴" },
};

export function normalizePlanetChar(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (s.includes("太阳") || s === "日") return "日";
  if (s.includes("太阴") || s === "月") return "月";
  for (const ch of ["金", "木", "水", "火", "土", "罗", "计", "炁", "孛", "天", "海", "冥"]) {
    if (s.includes(ch)) return ch;
  }
  return s.charAt(0);
}

export function buildFourRolesCompass(
  facts: ReturnType<typeof buildGuolaoMoiraInfoFacts>,
  natalPlanets: Array<{
    def: { id: string; label: string; fullName: string };
    zhi: string | null;
    mansion: string | null;
  }>,
): FourRoleCard[] {
  const row = facts.helperRows?.[0];
  if (!row || !Array.isArray(row.roles) || row.roles.length < 4) return [];
  // row.roles 顺序为 [难, 仇, 恩, 用]
  const defs: Array<{
    roleKey: FourRoleCard["roleKey"];
    idx: number;
    badge: string;
    title: string;
    tone: string;
    hint: string;
  }> = [
    { roleKey: "en", idx: 2, badge: "恩", title: "恩星 · 贵人滋养", tone: "生我助力", hint: "天然滋养命主，宜主动靠拢该星落宫方向。" },
    { roleKey: "yong", idx: 3, badge: "用", title: "用星 · 才华变现", tone: "我生产出", hint: "最利发挥个人能力与主业产出，努力易见成效。" },
    { roleKey: "nan", idx: 0, badge: "难", title: "难星 · 考验功课", tone: "克我压力", hint: "最易触发压力与磨炼的领域，遇事求稳、守好底线。" },
    { roleKey: "chou", idx: 1, badge: "仇", title: "仇星 · 消耗拉扯", tone: "耗泄防损", hint: "易分散精力或引发额外支出，宜提前设边界。" },
  ];

  return defs.map((d) => {
    const elemRaw = String(row.roles[d.idx] || "").trim();
    const elemChar = elemRaw.charAt(0);
    const mapped = ELEMENT_TO_PLANET[elemChar] || { label: elemChar || "—", fullName: elemRaw || "暂无数据" };
    const found = natalPlanets.find((p) => p.def.label === mapped.label);
    return {
      roleKey: d.roleKey,
      badge: d.badge,
      title: d.title,
      tone: d.tone,
      starElement: elemRaw || "—",
      planetLabel: mapped.label,
      planetFullName: mapped.fullName,
      branch: found?.zhi ?? null,
      mansion: found?.mansion ?? null,
      summary: `${mapped.fullName}${found?.zhi ? `落${found.zhi}宫` : ""}${found?.mansion ? `（${found.mansion}）` : ""} · ${d.hint}`,
    };
  });
}

export interface PlainAskTopic {
  id: string;
  title: string;
  tag: string;
  desc: string;
  prompt: (ctx: { lifeText: string; lifeMaster: string; transitSummary: string }) => string;
}

export const QIZHENG_PLAIN_ASK_TOPICS: PlainAskTopic[] = [
  {
    id: "portrait",
    title: "先天格局与核心天赋",
    tag: "命宫 × 命度宿主",
    desc: "结合命宫主、命度宿主与恩难仇用四役，清晰拆解你的性格底色与最省力的成长路径。",
    prompt: ({ lifeText, lifeMaster }) =>
      `请用清晰晓畅的语言，结合我的七政四余命盘（立命 ${lifeText}，命主 ${lifeMaster}，以及恩难仇用四役与十一曜庙旺），分析我的核心性格优势、适合深耕的天赋方向与盲区提醒。`,
  },
  {
    id: "career",
    title: "事业赛道与晋升抓手",
    tag: "官禄 × 恩用星",
    desc: "看清官禄宫落星、太阳与恩用星助力，明确适合掌舵、专研还是跨界拓展。",
    prompt: ({ transitSummary }) =>
      `请结合我的七政四余官禄宫、命度宿主、恩星与用星落宫${transitSummary}，清晰解析我最适合的事业形态、职场贵人方向与近两年的突破抓手。`,
  },
  {
    id: "wealth",
    title: "财富渠道与守财建议",
    tag: "财帛 × 田宅",
    desc: "拆解财帛宫现金流与田宅宫资产沉淀，标出易增财与易耗散的关键星曜。",
    prompt: ({ transitSummary }) =>
      `请结合我的七政四余财帛宫、田宅宫、太阴金木与难仇星分布${transitSummary}，清晰讲明我的赚钱优势、潜在耗财风险以及更稳妥的财富积累建议。`,
  },
  {
    id: "relationship",
    title: "感情关系与长期相处",
    tag: "夫妻 × 金月",
    desc: "结合夫妻宫、金星太阴与四余交织，温和拆解亲密互动模式与择偶默契。",
    prompt: ({ transitSummary }) =>
      `请结合我的七政四余夫妻宫、金星、太阴及罗计月孛位置${transitSummary}，用客观温和的语言分析我的感情相处模式、理想伴侣特质与长期维系建议。`,
  },
  {
    id: "annual",
    title: "当前大限与今年流年",
    tag: "洞微大限 × 流年",
    desc: "聚焦当前行运大限、小限飞限与流年星曜，梳理今年最值得发力与该避坑的事项。",
    prompt: ({ transitSummary }) =>
      `请结合我当前的七政四余大限、小限飞限与流年星曜动向${transitSummary}，帮我梳理今年最值得推进的 2 个顺势机会，以及最需要注意求稳风控的 2 个方面。`,
  },
  {
    id: "wellbeing",
    title: "精力节奏与心态平衡",
    tag: "福德 × 疾厄",
    desc: "识别难星压力源与福德滋养入口，找到最适合你的减压与长期稳态方式。",
    prompt: () =>
      `请结合我的七政四余福德宫、疾厄宫、太阴与紫炁位置，清晰分析我的压力来源、情绪恢复特点，以及最适合我的日常身心养护方式。`,
  },
];
