import { AstroMsg, AstroMsgCN, AstroTxtMsg } from "../astro/astroClassicalBridge";
import { numericText, pointName } from "./labText";
import type { StudioDeltaTone } from "../../components/workbench/StudioProTable";

export interface AuxPlainHighlight {
  id: string;
  label: string;
  badge?: string;
  tone?: StudioDeltaTone;
  detail: string;
  /** Optional planet/point ID so clicking a highlight can focus it on the wheel. */
  focusId?: string;
}

export interface AuxPlainPrompt {
  label: string;
  prompt: string;
}

export interface AuxPlainModel {
  eyebrow: string;
  headline: string;
  lead: string;
  guideLine: string;
  tone?: "neutral" | "prompt" | "caution";
  actionHint?: {
    text: string;
    buttonLabel: string;
  };
  metrics: Array<{ label: string; value: string; tone?: StudioDeltaTone }>;
  highlights: AuxPlainHighlight[];
  primerTitle: string;
  primerPoints: string[];
  aiPrompts: AuxPlainPrompt[];
  proSwitchText: string;
}

export type AuxPoint = {
  id: string;
  natalLon?: number;
  lon?: number;
  sign?: string;
  signlon?: number;
  lonspeed?: number;
  house?: number | string;
};

export const SIGN_ZH: Record<string, string> = {
  Aries: "白羊",
  Taurus: "金牛",
  Gemini: "双子",
  Cancer: "巨蟹",
  Leo: "狮子",
  Virgo: "处女",
  Libra: "天秤",
  Scorpio: "天蝎",
  Sagittarius: "射手",
  Capricorn: "摩羯",
  Aquarius: "水瓶",
  Pisces: "双鱼",
};

export const SIGN_PLAIN: Record<string, string> = {
  Aries: "直率果断、主动开拓的方式",
  Taurus: "稳健务实、重视质感与积累的方式",
  Gemini: "灵活沟通、多线探索与信息流转的方式",
  Cancer: "细腻共情、保护根基与内在安全感的方式",
  Leo: "自信表达、吸引关注与创造舞台的方式",
  Virgo: "细致分析、秩序打磨与务实落地的方式",
  Libra: "平衡协作、审美协调与关系博弈的方式",
  Scorpio: "深度洞察、专注转化与直击核心的方式",
  Sagittarius: "视野拓展、理想探索与坦率推进的方式",
  Capricorn: "结构规划、长期扛责与结果导向的方式",
  Aquarius: "跳脱常规、理性创新与群体视角的方式",
  Pisces: "直觉包容、艺术想象与柔性流动的方式",
};

export const PLANET_PLAIN: Record<string, string> = {
  Sun: "核心意志、自我光芒与外显目标",
  Moon: "情绪安全感、日常习惯与内在需求",
  Mercury: "思考沟通、学习谈判与信息流",
  Venus: "人际好感、审美偏好、合作与财缘",
  Mars: "行动力、竞争魄力、推进与摩擦点",
  Jupiter: "扩张机会、贵人助力、眼界与成长",
  Saturn: "责任压力、长期结构、考验与沉淀",
  Uranus: "突发变动、独立革新与破局灵感",
  Neptune: "理想憧憬、灵性直觉与边界模糊感",
  Pluto: "深层重塑、权力议题与彻底蜕变",
  "North Node": "成长方向与时代课题牵引",
  "South Node": "熟悉惯性与旧模式回响",
  Chiron: "敏感议题与自我疗愈专长",
  "Pars Fortuna": "顺势而为的世俗机缘与收获点",
  Asc: "外在第一印象、身体活力与行事入口",
  MC: "事业高点、公众声望与长期成就方向",
  Desc: "亲密伴侣、重要合作与一对一关系",
  IC: "家庭根基、居住安定感与私密内心",
};

export const HOUSE_PLAIN: Record<number, string> = {
  1: "1宫（自我形象、活力与人生起步）",
  2: "2宫（正财收入、资源积累与自我价值）",
  3: "3宫（沟通学习、短途奔波与日常交流）",
  4: "4宫（家庭根基、房产居所与内在安宁）",
  5: "5宫（恋爱愉悦、创作才华与子女乐趣）",
  6: "6宫（日常职场、工作节奏与健康作息）",
  7: "7宫（合作伴侣、签约博弈与一对一关系）",
  8: "8宫（深度资源、偏财税务与心理转化）",
  9: "9宫（远行深造、出版传播与宏观信念）",
  10: "10宫（事业声望、社会定位与公开成就）",
  11: "11宫（社群人脉、团队愿景与长期理想）",
  12: "12宫（潜意识休整、幕后酝酿与隐性课题）",
};

export const ANGLE_LABEL: Record<string, { name: string; theme: string }> = {
  Asc: { name: "上升 AC", theme: "个人存在感、气场与第一印象" },
  MC: { name: "天顶 MC", theme: "事业能见度、公众声望与天花板" },
  Desc: { name: "下降 DC", theme: "人际合作、伴侣互动与贵人关系" },
  IC: { name: "天底 IC", theme: "居住归属感、家庭根基与内在安定" },
};

export const CORE_PLANET_IDS = [
  "Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter",
  "Saturn", "Uranus", "Neptune", "Pluto", "North Node", "Chiron",
];

export function auxPlanetCn(id?: string): string {
  if (!id) return "—";
  return AstroMsgCN[id] || pointName(id) || id;
}

export function auxSignCn(sign?: string): string {
  if (!sign) return "—";
  return SIGN_ZH[sign] || AstroTxtMsg[sign] || AstroMsg[sign] || sign;
}

export function fmtOptNum(v: number | null | undefined, digits = 2): string {
  return typeof v === "number" && Number.isFinite(v) ? numericText(v, digits) : "—";
}

export function signedShortestArc(fromLon?: number, toLon?: number): number | null {
  if (typeof fromLon !== "number" || !Number.isFinite(fromLon) || typeof toLon !== "number" || !Number.isFinite(toLon)) {
    return null;
  }
  return (((toLon - fromLon + 540) % 360) + 360) % 360 - 180;
}

export function angularDistance(a?: number, b?: number): number | null {
  const arc = signedShortestArc(a, b);
  return arc === null ? null : Math.abs(arc);
}

export function parseHouseNumber(house: unknown): number | null {
  if (typeof house === "number" && Number.isInteger(house) && house >= 1 && house <= 12) return house;
  if (typeof house === "string") {
    const match = /\d+/.exec(house);
    if (match) {
      const n = Number(match[0]);
      if (n >= 1 && n <= 12) return n;
    }
  }
  return null;
}
