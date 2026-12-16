/**
 * 六爻白话转译、用神角色索引与快捷 AI 追问模板。
 *
 * 原则：全部结论与提示严格来源于本地原版引擎（analysis / cast / nongli）真实字段，
 * 不编造固定吉凶或虚构条文；字段缺失时显式留空或如实说明。
 */

import type {
  LiuYaoAnalysis,
  LiuYaoCastSummary,
  LiuYaoMove,
  LiuYaoYao,
  LiuYaoYongShenSlot,
} from "./liuyaoTypes";

export type LiuYaoRoleKind = "yong" | "secondary" | "yuan" | "ji" | "chou";

export interface LiuYaoRoleBadge {
  kind: LiuYaoRoleKind;
  short: string;
  label: string;
  tone: "accent" | "safe" | "cinnabar" | "neutral" | "bronze";
  primary: boolean;
}

export const POS_LABEL_CN = ["初爻", "二爻", "三爻", "四爻", "五爻", "上爻"] as const;
export const POS_SHORT_CN = ["初", "二", "三", "四", "五", "上"] as const;

export const LIUQIN_PLAIN_ROLE: Record<string, { summary: string; themes: string }> = {
  父母: {
    summary: "庇护、文书、长辈与根基",
    themes: "契约证件、学业考试、房屋车船、师长父母、消息音信",
  },
  兄弟: {
    summary: "同辈、合作、分润与竞争",
    themes: "朋友同事、竞争对手、破耗分财、合伙分担",
  },
  子孙: {
    summary: "福德、解法、创意与解忧",
    themes: "开心顺遂、医药疗愈、财源生发、子女晚辈、排忧解难",
  },
  妻财: {
    summary: "财富、资源、收益与感情（男测）",
    themes: "钱财利润、薪资回报、器物资产、男测伴侣与实利",
  },
  官鬼: {
    summary: "事业、规则、压力与感情（女测）",
    themes: "功名职位、考核约束、担忧病症、女测伴侣与官方事务",
  },
};

export const LIUSHEN_PLAIN_MEANING: Record<string, string> = {
  青龙: "主喜庆、正道、新机遇与贵人顺遂",
  朱雀: "主口舌、文书、沟通表达与消息往来",
  勾陈: "主牵连、滞缓、田土房产与熟人旧事",
  螣蛇: "主虚惊、多思、曲折变化与反复不定",
  白虎: "主急迫、刚猛、血光压力与当断则断",
  玄武: "主暗昧、隐秘、投机防骗与内心私虑",
};

export const WANGSHUAI_PLAIN_HINT: Record<string, { label: string; hint: string; tone: "safe" | "accent" | "warn" | "cinnabar" | "neutral" }> = {
  旺: { label: "当令极旺", hint: "得月建扶持，气势充沛，最有实效", tone: "safe" },
  相: { label: "得气相生", hint: "得令相生，力量充足，可担当事体", tone: "safe" },
  休: { label: "平缓休养", hint: "退气平平，宜借日辰或动爻扶助", tone: "neutral" },
  囚: { label: "受制偏弱", hint: "力量受限，进展易迟缓或受掣肘", tone: "warn" },
  死: { label: "失令无气", hint: "气力极弱，需待旺相之日或动爻生扶", tone: "cinnabar" },
};

export const HIGH_FREQ_ASK_TYPES: ReadonlyArray<{ key: string; short: string }> = [
  { key: "self", short: "综合运势" },
  { key: "wealth", short: "求财买卖" },
  { key: "career", short: "事业功名" },
  { key: "marriage_f", short: "感情(女)" },
  { key: "marriage_m", short: "感情(男)" },
  { key: "study", short: "学业考试" },
  { key: "illness", short: "健康疾病" },
  { key: "travel", short: "出行行人" },
  { key: "lost", short: "失物寻物" },
  { key: "home", short: "家宅房产" },
];

export function yaoLineTitle(pos: number, yin: boolean): string {
  const glyph = yin ? "六" : "九";
  if (pos === 1) return `初${glyph}`;
  if (pos === 6) return `上${glyph}`;
  return `${glyph}${POS_SHORT_CN[pos - 1] || ""}`;
}

/**
 * 从引擎 `analysis.yongShen.located` 构建爻位(1..6) → 用神角色映射。
 * 优先级：用神 > 兼看 > 原神 > 忌神 > 仇神。
 */
export function buildLiuyaoYaoRoleMap(analysis: LiuYaoAnalysis | null | undefined): Map<number, LiuYaoRoleBadge[]> {
  const map = new Map<number, LiuYaoRoleBadge[]>();
  const located = analysis?.yongShen?.located;
  if (!located || typeof located !== "object") return map;

  const addRole = (
    roleObj: LiuYaoYongShenSlot | null | undefined,
    kind: LiuYaoRoleKind,
    short: string,
    label: string,
    tone: LiuYaoRoleBadge["tone"],
  ) => {
    if (!roleObj) return;
    const primaryPos = Number(roleObj.primary);
    const candidates = Array.isArray(roleObj.candidates) ? roleObj.candidates : [];
    const positions = candidates.length
      ? candidates.map((c) => Number(c?.pos)).filter((p) => p >= 1 && p <= 6)
      : Number.isInteger(primaryPos) && primaryPos >= 1 && primaryPos <= 6
        ? [primaryPos]
        : [];
    const seen = new Set<number>();
    for (const pos of positions) {
      if (seen.has(pos)) continue;
      seen.add(pos);
      const list = map.get(pos) || [];
      list.push({
        kind,
        short,
        label,
        tone,
        primary: pos === primaryPos,
      });
      map.set(pos, list);
    }
  };

  addRole(located.yong, "yong", "用", "用神", "accent");
  addRole(located.secondary, "secondary", "兼", "兼看", "bronze");
  addRole(located.yuan, "yuan", "原", "原神", "safe");
  addRole(located.ji, "ji", "忌", "忌神", "cinnabar");
  addRole(located.chou, "chou", "仇", "仇神", "neutral");

  return map;
}

/** 根据盘面选出默认聚焦的「关键爻」（主用神爻 → 首个动爻 → 世爻 → 初爻）。 */
export function pickDefaultFocusYao(analysis: LiuYaoAnalysis | null | undefined): number {
  const yongPrimary = Number(analysis?.yongShen?.located?.yong?.primary);
  if (Number.isInteger(yongPrimary) && yongPrimary >= 1 && yongPrimary <= 6) {
    return yongPrimary;
  }
  const moves = Array.isArray(analysis?.dongBian?.moves) ? analysis.dongBian.moves : [];
  if (moves.length > 0 && Number.isInteger(Number(moves[0]?.pos))) {
    return Number(moves[0].pos);
  }
  const shiPos = Number(analysis?.palaceType?.shi);
  if (Number.isInteger(shiPos) && shiPos >= 1 && shiPos <= 6) {
    return shiPos;
  }
  return 1;
}

/** 单爻动变白话说明（仅消费引擎 dongBian.moves 真实标记）。 */
export function describeMoveBadges(move: LiuYaoMove | null | undefined): Array<{ label: string; tone: "safe" | "cinnabar" | "warn" | "neutral"; plain: string }> {
  if (!move) return [];
  const list: Array<{ label: string; tone: "safe" | "cinnabar" | "warn" | "neutral"; plain: string }> = [];
  if (move.jinShen) list.push({ label: "化进神", tone: "safe", plain: "力量渐增，事情有推进、步步走高之象" });
  if (move.tuiShen) list.push({ label: "化退神", tone: "cinnabar", plain: "力量渐减，事情易退缩、热度回落或改意" });
  if (move.huiTou?.sheng) list.push({ label: "回头生", tone: "safe", plain: "变爻反过来生助本爻，越往后越有底气与助力" });
  if (move.huiTou?.he) list.push({ label: "回头合", tone: "safe", plain: "变爻与本爻相合，有牵绊羁绊或合和落地之象" });
  if (move.huiTou?.ke) list.push({ label: "回头克", tone: "cinnabar", plain: "变爻反克本爻，容易半途受挫、反悔或自损" });
  if (move.huiTou?.chong) list.push({ label: "回头冲", tone: "warn", plain: "变爻反冲本爻，变化剧烈、反复或容易冲散" });
  if (move.fanYin) list.push({ label: "反吟", tone: "warn", plain: "反复拉锯、进退两难，事情易出现折返" });
  if (move.fuYin) list.push({ label: "伏吟", tone: "warn", plain: "停滞难舒、内心焦虑呻吟，宜耐心待机" });
  if (move.huaKong) list.push({ label: "化空", tone: "warn", plain: "动而化空，表面有动作但短期落不到实处" });
  if (move.huaPo) list.push({ label: "化破", tone: "cinnabar", plain: "动而化破，后续承接力不足，防中途生变" });
  if (move.huaMu) list.push({ label: "化墓", tone: "warn", plain: "动而入墓，易受困、藏匿或暂被搁置" });
  if (move.huaJue) list.push({ label: "化绝", tone: "cinnabar", plain: "动而化绝，后续乏力，需防虎头蛇尾" });
  return list;
}

/** 提炼单爻白话状态摘要（旬空/月破/暗动/入墓/旺衰）。 */
export function describeYaoStatePlain(
  yao: LiuYaoYao | null | undefined,
  move?: LiuYaoMove | null,
  roles?: LiuYaoRoleBadge[],
): string {
  if (!yao) return "";
  const parts: string[] = [];
  if (roles?.length) {
    parts.push(`本爻为「${roles.map((r) => r.label).join("·")}」`);
  } else if (yao.shiYing === "世") {
    parts.push("持世，代表求测人自身立场与当下状态");
  } else if (yao.shiYing === "应") {
    parts.push("临应，代表对方、合作方或所测目标环境");
  }
  const ws = yao.wangShuai ? WANGSHUAI_PLAIN_HINT[yao.wangShuai] : undefined;
  if (ws) {
    parts.push(`月令${yao.wangShuai}（${ws.hint}）`);
  }
  if (yao.xunKong) parts.push(`${yao.voidKind || "旬空"}，当下暂虚，待出空或冲实应事`);
  if (yao.yuePo) parts.push("月破，当月受冲损力，宜待合日或过月再看");
  if (yao.anDong === "暗动") parts.push("旺而受日冲为暗动，暗中有推动力");
  if (yao.ruMu) parts.push("入墓，暂受约束或不易舒展");
  if (move?.bian) {
    const moveDesc = describeMoveBadges(move);
    const tail = moveDesc.length ? `（${moveDesc.map((m) => m.label).join("、")}）` : "";
    parts.push(`发动化出${move.bian.liuqin || ""}${move.bian.zhi || ""}${move.bian.wuxing || ""}${tail}`);
  }
  if (!parts.length) {
    const qin = yao.liuqin ? LIUQIN_PLAIN_ROLE[yao.liuqin] : undefined;
    return qin ? `${yao.liuqin}主${qin.summary}，静守本位。` : "静爻守位，随日月旺衰定力。";
  }
  return `${parts.join("；")}。`;
}

/** 构造四枚白话快捷 AI 追问词（自动融入真实卦名、动爻、用神与用户所问）。 */
export function buildLiuyaoQuickAiPrompts(
  analysis: LiuYaoAnalysis | null | undefined,
  cast: LiuYaoCastSummary | null | undefined,
  question: string,
): ReadonlyArray<{ id: string; label: string; prompt: string }> {
  const benName = analysis?.gua?.name || cast?.guaName || "本卦";
  const bianName = analysis?.dongBian?.bianGua?.name;
  const askLabel = analysis?.yongShen?.label || "所测事项";
  const yong = analysis?.yongShen?.yong || "世";
  const yongPos = analysis?.yongShen?.located?.yong?.primary;
  const moving: number[] = Array.isArray(cast?.moving) ? cast.moving : [];
  const guaTag = bianName ? `${benName}之${bianName}` : `${benName}（静卦）`;
  const qPrefix = question.trim() ? `我所问之事为「${question.trim()}」，占测类别「${askLabel}」。` : `当前占测类别为「${askLabel}」。`;
  const yongDesc = yongPos ? `主用神${yong}在第${yongPos}爻` : `用神取${yong}`;
  const moveDesc = moving.length ? `第${moving.join("、")}爻发动` : "六爻皆静";

  return [
    {
      id: "verdict",
      label: "综论本卦",
      prompt: `${qPrefix}本次起得「${guaTag}」，${moveDesc}，${yongDesc}。请先用清晰晓畅的语言给出整体趋势与核心结论，再解释其中理据。`,
    },
    {
      id: "yongshen",
      label: "用神与成败",
      prompt: `${qPrefix}请围绕「${guaTag}」中的用神（${yongDesc}）、世应关系以及原神/忌神生克，深入分析这件事的有利条件、核心阻力与成败关键。`,
    },
    {
      id: "yingqi",
      label: "应期与时机",
      prompt: `${qPrefix}结合「${guaTag}」的动变、旬空、月破、合冲与应期线索，推演这件事最可能在哪些关键时间节点出现转机或尘埃落定？`,
    },
    {
      id: "action",
      label: "避坑与行动建议",
      prompt: `${qPrefix}根据「${guaTag}」的卦象与六神、世应态势，给我 3 条具体可执行的行动建议，以及近期最需要回避的风险点。`,
    },
  ];
}

/** 构造单爻定向 AI 追问词。 */
export function buildLiuyaoSingleYaoAiPrompt(
  analysis: LiuYaoAnalysis | null | undefined,
  yao: LiuYaoYao | null | undefined,
  move: LiuYaoMove | null | undefined,
  roles: LiuYaoRoleBadge[],
  question: string,
): string {
  const benName = analysis?.gua?.name || "本卦";
  const title = yaoLineTitle(Number(yao?.pos || 1), Boolean(yao?.yin));
  const rolePart = roles.length ? `（${roles.map((r) => r.label).join("·")}）` : "";
  const movePart = move?.bian
    ? `，此爻发动化${move.bian.liuqin || ""}${move.bian.zhi || ""}${move.bian.wuxing || ""}`
    : "（静爻）";
  const qPart = question.trim() ? `针对所问「${question.trim()}」，` : "";
  return `${qPart}请重点精解「${benName}」中第${yao?.pos}爻【${title} · ${yao?.liuqin || ""}${yao?.zhi || ""}${yao?.wuxing || ""}】${rolePart}${movePart}在当前日月环境下的旺衰生克含义，以及对我这件事的具体启示。`;
}
