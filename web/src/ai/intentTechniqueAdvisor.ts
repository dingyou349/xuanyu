import { resolveTechniqueRoute } from "./provenanceContracts";

export type IntentCategory =
  | "annual-luck"
  | "relationship"
  | "career-wealth"
  | "election"
  | "divination";

export interface IntentTechniqueAdviceInput {
  /** 用户当前输入的问题 */
  question: string;
  /** 当前已挂载技法键列表 */
  mountedTechniques: readonly string[];
  /** 是否已挂载合盘对方命盘 */
  hasPartnerChart?: boolean;
  /** 是否已有有效命盘/基准盘（默认 true；显式 false 时仅推荐可按当下时间起课的事盘/择日技法） */
  hasChart?: boolean;
}

export interface SuggestedTechniqueItem {
  /** 规范技法键（对应 SUPPORTED_TECHNIQUES） */
  key: string;
  /** 中文展示名称 */
  label: string;
  /** 预估新增字符数 */
  estimatedChars: number;
  /** 该技法的简明用途说明 */
  reason: string;
}

export interface IntentTechniqueSuggestion {
  /** 命中的主要意图分类 */
  intent: IntentCategory;
  /** 触发提示的话题标签（如 "流年运势"、"感情合盘"） */
  matchedTopic: string;
  /** 建议补充挂载的技法键（已剔除已挂载项） */
  recommendedKeys: string[];
  /** 建议技法明细列表 */
  techniques: SuggestedTechniqueItem[];
  /** 预估总增补字符数 */
  estimatedAdditionalChars: number;
  /** 清晰通俗的整段推荐理由 */
  reason: string;
  /** 是否同时建议一键挂载合盘对方 */
  suggestPartnerChart: boolean;
  /** 是否建议切入即时起式 / 事盘模式 */
  suggestCaseMode?: boolean;
  /** 若建议占事，优先使用的事盘技法键 */
  preferredCaseTechnique?: string;
}

interface TechniqueMetaSpec {
  label: string;
  estimatedChars: number;
  reason: string;
}

const TECHNIQUE_META: Record<string, TechniqueMetaSpec> = {
  dayun: {
    label: "大运流年",
    estimatedChars: 650,
    reason: "补全十年大运与流年干支生克",
  },
  sihua: {
    label: "生年四化",
    estimatedChars: 550,
    reason: "定位禄权科忌引动宫位与吉凶重心",
  },
  profection: {
    label: "小限法",
    estimatedChars: 450,
    reason: "锁定本年度激活宫位与年主星",
  },
  solarreturn: {
    label: "太阳返照",
    estimatedChars: 950,
    reason: "查看生日起一整年的年度运势盘",
  },
  aspects: {
    label: "相位格局",
    estimatedChars: 600,
    reason: "解析星体合冲刑拱的互动张力",
  },
  relative: {
    label: "双人合盘",
    estimatedChars: 900,
    reason: "叠加双盘比较与中点关系互动",
  },
  bazi: {
    label: "四柱八字",
    estimatedChars: 700,
    reason: "看清格局喜忌、十神与财官旺衰",
  },
  ziwei: {
    label: "紫微斗数",
    estimatedChars: 900,
    reason: "结合官禄/财帛/夫妻十二宫星曜",
  },
  natal: {
    label: "西洋占星",
    estimatedChars: 800,
    reason: "参照本命星曜、宫位与先天禀赋",
  },
  huangli: {
    label: "老黄历日课",
    estimatedChars: 500,
    reason: "核对每日宜忌、建除与冲煞避讳",
  },
  tongshu: {
    label: "通书择日",
    estimatedChars: 550,
    reason: "参考传统董公与三元通书吉课",
  },
  election: {
    label: "择日盘",
    estimatedChars: 650,
    reason: "筛选天象与月亮不受克的起事窗口",
  },
  qimen: {
    label: "奇门遁甲",
    estimatedChars: 850,
    reason: "以九宫门星神仪直断当下事体成败与方位",
  },
  liuyao: {
    label: "周易六爻",
    estimatedChars: 750,
    reason: "取世应动爻与用神旺衰推演事态走势",
  },
  liureng: {
    label: "大六壬",
    estimatedChars: 850,
    reason: "凭四课三传理顺事态来龙去脉与应期",
  },
};

const ALIAS_NORMALIZE: Record<string, string> = {
  astrochart: "natal",
  astrology: "natal",
  guolao: "qizheng",
  qizhengkin: "qizheng",
  indiachart: "vedic",
  india: "vedic",
  relativechart: "relative",
  synastry: "relative",
  sixyao: "liuyao",
  guazhan: "liuyao",
  dunjia: "qimen",
  "liureng-gods": "liureng",
  liuren: "liureng",
  zodiacalrelease: "zodialrelease",
  prog: "progressions",
};

function canonicalKeySet(mounted: readonly string[]): Set<string> {
  const set = new Set<string>();
  for (const raw of mounted) {
    const key = String(raw ?? "").trim().toLowerCase();
    if (!key) continue;
    set.add(key);
    const aliased = ALIAS_NORMALIZE[key];
    if (aliased) set.add(aliased);
    const route = resolveTechniqueRoute(key);
    if (route) {
      set.add(route.key.toLowerCase());
      if (route.subtab) set.add(route.subtab.toLowerCase());
    }
  }
  return set;
}

function buildItems(keys: readonly string[], mountedSet: Set<string>): SuggestedTechniqueItem[] {
  const result: SuggestedTechniqueItem[] = [];
  for (const key of keys) {
    if (mountedSet.has(key.toLowerCase())) continue;
    const spec = TECHNIQUE_META[key];
    if (!spec) continue;
    result.push({
      key,
      label: spec.label,
      estimatedChars: spec.estimatedChars,
      reason: spec.reason,
    });
  }
  return result;
}

const SLASH_AUTO_CMD_RE = /^\/(?:流年|合盘|清空|帮助|help)\b/i;

const DIVINATION_RE = /(奇门|遁甲|六爻|周易起卦|大六壬|六壬|占一卦|起一卦|算一卦|卜一卦|起卦|起课|占卜|找东西|失物|寻物|寻人|走失|这件事能成吗|能成吗|成不成|能不能成|会不会成功|打官司|诉讼)/i;
const ELECTION_RE = /(择日|选日子|选个日子|哪天好|哪天适合|好日子|黄道吉日|吉日|吉时|搬家|乔迁|入宅|签约|签合同|开业|开张|动土|破土|领证|嫁娶|订婚|结婚日期|动工)/i;
const RELATIONSHIP_RE = /(感情|桃花|姻缘|恋爱|恋情|婚姻|婚恋|合盘|配对|正缘|伴侣|对象|另一半|前任|暧昧|复合|脱单|夫妻|女友|男友|老公|老婆|爱人|暗恋|婚期)/i;
const PARTNER_HINT_RE = /(合盘|配对|伴侣|对象|另一半|前任|暧昧|复合|女友|男友|老公|老婆|爱人|对方|两个人|我们俩|彼此|\bTA\b)/i;
const ANNUAL_RE = /(流年|大运|岁运|今年|明年|去年|下半年|上半年|近期运势|最近运势|运势|本命年|犯太岁|小限|返照|太阳返照|流月|\b20[2-3]\d\b)/i;
const CAREER_WEALTH_RE = /(事业|工作|跳槽|辞职|离职|转行|升职|加薪|创业|副业|财运|赚钱|求财|偏财|正财|投资|理财|合伙|发财|考公|考研|仕途|职场|业务)/i;

/**
 * 纯前端毫秒级意图选技建议引擎（0 额外模型调用）。
 * 依据用户问题识别命理/占卜意图，剔除已挂载技法，估算字符增补量并给出透明理由。
 */
export function adviseIntentTechniques(
  input: IntentTechniqueAdviceInput,
): IntentTechniqueSuggestion | null {
  const question = String(input.question ?? "").trim();
  if (question.length < 2 || SLASH_AUTO_CMD_RE.test(question)) {
    return null;
  }

  const mountedSet = canonicalKeySet(input.mountedTechniques ?? []);
  const hasPartnerChart = Boolean(input.hasPartnerChart);
  const hasChart = input.hasChart !== false;

  // 1. 占事（奇门 / 六爻 / 六壬）—— 不依赖本命盘，支持以当下时间即时起式
  if (DIVINATION_RE.test(question)) {
    let candidates: string[];
    let preferredCaseTechnique = "qimen";
    let matchedTopic = "占事决策";
    if (/六爻|起卦|算一卦|卜一卦|占一卦/.test(question)) {
      candidates = ["liuyao", "qimen"];
      preferredCaseTechnique = "liuyao";
      matchedTopic = "周易占卦";
    } else if (/六壬/.test(question)) {
      candidates = ["liureng", "qimen"];
      preferredCaseTechnique = "liureng";
      matchedTopic = "大六壬课";
    } else if (/奇门|遁甲/.test(question)) {
      candidates = ["qimen", "liureng"];
      preferredCaseTechnique = "qimen";
      matchedTopic = "奇门占断";
    } else {
      candidates = ["qimen", "liuyao", "liureng"];
      preferredCaseTechnique = "qimen";
      matchedTopic = /失物|找东西|寻物|寻人/.test(question) ? "寻物占断" : "事体成败占断";
    }

    const techniques = buildItems(candidates, mountedSet);
    const hasAnyDivinationMounted = ["qimen", "liuyao", "liureng"].some((k) => mountedSet.has(k));
    const suggestCaseMode = !hasChart || !hasAnyDivinationMounted;
    if (techniques.length === 0 && !suggestCaseMode) return null;

    const estimatedAdditionalChars = techniques.reduce((sum, item) => sum + item.estimatedChars, 0);
    const names = techniques.map((item) => item.label).join("、");
    return {
      intent: "divination",
      matchedTopic,
      recommendedKeys: techniques.map((item) => item.key),
      techniques,
      estimatedAdditionalChars,
      reason: techniques.length
        ? `检测到你在问「${matchedTopic}」，建议按当前时刻起式并添选：${names}（+约 ${estimatedAdditionalChars} 字），相比单看本命盘更能直接断成败与应期。`
        : `检测到你在问「${matchedTopic}」，当前尚未进入事盘模式，建议切入事盘以当前时刻起课推演。`,
      suggestPartnerChart: false,
      suggestCaseMode,
      preferredCaseTechnique,
    };
  }

  // 2. 择日（黄历 / 通书 / 择日盘）—— 可独立按日期时间推算
  if (ELECTION_RE.test(question)) {
    const candidates = ["huangli", "tongshu", "election"];
    const techniques = buildItems(candidates, mountedSet);
    if (techniques.length === 0) return null;
    const estimatedAdditionalChars = techniques.reduce((sum, item) => sum + item.estimatedChars, 0);
    const names = techniques.map((item) => item.label).join("、");
    const matchedTopic = /搬家|乔迁|入宅/.test(question)
      ? "搬家择日"
      : /签约|开业|开张/.test(question)
        ? "开业签约择日"
        : /结婚|领证|嫁娶|订婚/.test(question)
          ? "婚嫁择日"
          : "吉日择时";
    return {
      intent: "election",
      matchedTopic,
      recommendedKeys: techniques.map((item) => item.key),
      techniques,
      estimatedAdditionalChars,
      reason: `检测到你在问「${matchedTopic}」，建议添选：${names}（+约 ${estimatedAdditionalChars} 字），可同时校核每日宜忌、传统通书与天象吉时窗口。`,
      suggestPartnerChart: false,
      suggestCaseMode: !hasChart,
      preferredCaseTechnique: "election",
    };
  }

  // 以下命盘深度技法依赖本人命盘；未加载命盘时不强推命理子技法
  if (!hasChart) {
    return null;
  }

  // 3. 感情 / 桃花 / 合盘
  if (RELATIONSHIP_RE.test(question)) {
    const mentionsPartner = PARTNER_HINT_RE.test(question);
    const candidates = hasPartnerChart
      ? ["relative", "sihua", "aspects"]
      : ["sihua", "aspects"];
    const techniques = buildItems(candidates, mountedSet);
    const suggestPartnerChart = mentionsPartner && !hasPartnerChart;
    if (techniques.length === 0 && !suggestPartnerChart) return null;

    const estimatedAdditionalChars = techniques.reduce((sum, item) => sum + item.estimatedChars, 0);
    const names = techniques.map((item) => item.label).join("、");
    const matchedTopic = mentionsPartner ? "感情合盘" : "感情桃花";

    let reason = "";
    if (techniques.length > 0 && suggestPartnerChart) {
      reason = `检测到你在问「${matchedTopic}」，建议添选：${names}（+约 ${estimatedAdditionalChars} 字），并一键关联对方命盘以查看双盘互动。`;
    } else if (techniques.length > 0) {
      reason = `检测到你在问「${matchedTopic}」，建议添选：${names}（+约 ${estimatedAdditionalChars} 字），让情感互动、四化牵引与星象相位更清晰。`;
    } else {
      reason = "检测到你在问双人感情与互动关系，建议一键关联对方命盘并开启双人合盘。";
    }

    return {
      intent: "relationship",
      matchedTopic,
      recommendedKeys: techniques.map((item) => item.key),
      techniques,
      estimatedAdditionalChars,
      reason,
      suggestPartnerChart,
    };
  }

  // 4. 流年 / 大运 / 年运
  if (ANNUAL_RE.test(question)) {
    const candidates = ["dayun", "sihua", "profection", "solarreturn"];
    const techniques = buildItems(candidates, mountedSet);
    if (techniques.length === 0) return null;

    const yearMatch = /\b(20[2-3]\d)\b/.exec(question);
    const matchedTopic = yearMatch ? `${yearMatch[1]}流年` : "流年大运";
    const estimatedAdditionalChars = techniques.reduce((sum, item) => sum + item.estimatedChars, 0);
    const names = techniques.map((item) => item.label).join("、");

    return {
      intent: "annual-luck",
      matchedTopic,
      recommendedKeys: techniques.map((item) => item.key),
      techniques,
      estimatedAdditionalChars,
      reason: `检测到你在问「${matchedTopic}」，建议添选：${names}（+约 ${estimatedAdditionalChars} 字），避免只用静态本命盘推算流年走势。`,
      suggestPartnerChart: false,
    };
  }

  // 5. 事业 / 财运
  if (CAREER_WEALTH_RE.test(question)) {
    const candidates = ["bazi", "dayun", "ziwei", "sihua", "natal"];
    const techniques = buildItems(candidates, mountedSet);
    if (techniques.length === 0) return null;

    const matchedTopic = /跳槽|辞职|转行|创业/.test(question)
      ? "事业变动"
      : /财|赚钱|投资/.test(question)
        ? "事业与财运"
        : "事业发展";
    const estimatedAdditionalChars = techniques.reduce((sum, item) => sum + item.estimatedChars, 0);
    const names = techniques.map((item) => item.label).join("、");

    return {
      intent: "career-wealth",
      matchedTopic,
      recommendedKeys: techniques.map((item) => item.key),
      techniques,
      estimatedAdditionalChars,
      reason: `检测到你在问「${matchedTopic}」，建议添选：${names}（+约 ${estimatedAdditionalChars} 字），综合财官格局、运限节律与星象配置。`,
      suggestPartnerChart: false,
    };
  }

  return null;
}
