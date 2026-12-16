import {
  STARQUE_SPREADS,
  type SourceDeck,
  type StarqueSettings,
} from "./starqueNativeContract";

export type RitualShuffleStyle = "riffle" | "brassage" | "overhand";
export type RitualCutStyle = "three_pile" | "left_hand_three" | "yhvh_four";
export type RitualDealArchetype =
  | "fan"
  | "large_sequential"
  | "grand_tableau"
  | "first_reversal"
  | "opening_of_key";

export interface RitualQuickPrompt {
  label: string;
  question: string;
  preferredSpread: string;
}

export interface RitualCutPileSpec {
  id: number;
  label: string;
  sub: string;
  hebrew?: string;
}

export interface TarotRitualProfile {
  deckId: string;
  eyebrowLabel: string;
  ritualNoun: string;
  headline: string;
  lineageTag: string;
  lineageBadges: readonly string[];
  shuffleStyle: RitualShuffleStyle;
  shuffleTitle: string;
  shuffleActiveTitle: string;
  shuffleSubtitle: string;
  shuffleActionLabel: string;
  cutStyle: RitualCutStyle;
  cutTitle: string;
  cutSubtitle: string;
  cutQuickLabel: string;
  cutPiles: readonly RitualCutPileSpec[];
  dealArchetype: RitualDealArchetype;
  poolSize: number;
  poolBadge: string;
  fanCardCount: number;
  quickSpreadIds: readonly string[];
  quickPrompts: readonly RitualQuickPrompt[];
  supportsSignificator: boolean;
  requiresSignificator: boolean;
  isEtteillaDual: boolean;
  requiresReversals: boolean;
  usesFingers3Step: boolean;
}

interface DeckLineageSpec {
  eyebrowLabel: string;
  ritualNoun: string;
  headline: string;
  lineageTag: string;
  lineageBadges: readonly string[];
  shuffleStyle: RitualShuffleStyle;
  cutStyle: Exclude<RitualCutStyle, "yhvh_four">;
  quickSpreadIds: readonly string[];
  quickPrompts: readonly RitualQuickPrompt[];
  poolNote?: string;
}

const TAROT_PROMPTS: readonly RitualQuickPrompt[] = [
  { label: "近期感情走向", question: "这段关系接下来会如何发展？", preferredSpread: "relation" },
  { label: "事业与机会", question: "我当前在工作或事业上最该把握什么？", preferredSpread: "three_sit" },
  { label: "二择一抉择", question: "面对眼前的两个选择，各有什么利弊与走向？", preferredSpread: "choice5_e" },
  { label: "今日核心指引", question: "此刻最需要我觉察的一条核心启示是什么？", preferredSpread: "single" },
  { label: "深度全景剖析", question: "这件事的深层原因、阻碍与最终结果是什么？", preferredSpread: "celtic" },
];

const ORACLE_PROMPTS: readonly RitualQuickPrompt[] = [
  { label: "近期事态发展", question: "接下来一两周这件事最具体的动态是什么？", preferredSpread: "lenormand_3" },
  { label: "九宫核心局势", question: "围绕这件事的核心焦点与周边牵动有哪些？", preferredSpread: "lenormand_box9" },
  { label: "近期全景运势", question: "我未来数月在事业、感情与财务上的整体图景如何？", preferredSpread: "grand_tableau" },
  { label: "此刻直觉提示", question: "现在立刻需要注意的关键人物或征兆是什么？", preferredSpread: "single" },
];

const SALON_PROMPTS: readonly RitualQuickPrompt[] = [
  { label: "人际与消息", question: "近期围绕这件事会出现怎样的人与消息？", preferredSpread: "three" },
  { label: "当下破局之道", question: "面对当前局面，我该如何行动最有利？", preferredSpread: "three_sit" },
  { label: "九宫沙龙全貌", question: "这件事明面与暗处的完整脉络是什么？", preferredSpread: "lenormand_box9" },
  { label: "今日沙龙启示", question: "今日最需要我留心的一件事是什么？", preferredSpread: "single" },
];

const MAJORS_PROMPTS: readonly RitualQuickPrompt[] = [
  { label: "阶段人生课题", question: "我此刻正在经历怎样的深层人生原型课题？", preferredSpread: "croix" },
  { label: "身心灵校准", question: "此刻我的思想、感受与内在精神应如何对齐？", preferredSpread: "three_mbs" },
  { label: "十字正反合", question: "这件事的助力、阻力、理想与自然归宿是什么？", preferredSpread: "croix" },
  { label: "大牌静观一语", question: "此刻最应静心观照的一张大阿卡纳原型是什么？", preferredSpread: "single" },
];

const RENAISSANCE_PROMPTS: readonly RitualQuickPrompt[] = [
  { label: "事态三阶推演", question: "这件事的缘起、当前态势与后续演变如何？", preferredSpread: "three" },
  { label: "行动与结果", question: "我若采取行动，将把局面引向何处？", preferredSpread: "three_sit" },
  { label: "全景十牌阵", question: "这件事背后的深层脉络与最终落点是什么？", preferredSpread: "celtic" },
  { label: "凯旋一牌启示", question: "此刻最需要留心的主导象征是什么？", preferredSpread: "single" },
];

const DECK_LINEAGE_SPECS: Record<string, DeckLineageSpec> = {
  rws: {
    eyebrowLabel: "伟特塔罗 · 沉浸问牌",
    ritualNoun: "塔罗",
    headline: "静心片刻，默念你此刻最想问的问题",
    lineageTag: "78张现代经典 · 交错搓洗 · 支持逆位与首逆",
    lineageBadges: ["交错搓洗", "支持逆位", "含首逆占卜"],
    shuffleStyle: "riffle",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three", "choice5_e", "relation", "celtic", "first_reversal"],
    quickPrompts: TAROT_PROMPTS,
  },
  tdm: {
    eyebrowLabel: "马赛塔罗 · 法式古牌问卜",
    ritualNoun: "马赛塔罗",
    headline: "平心静气，让法式古牌为你映照事态脉络",
    lineageTag: "78张马赛古牌 · 桌面旋洗 · 正位直读与十字阵",
    lineageBadges: ["桌面旋洗", "左手切牌", "马赛十字"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three", "croix", "choice7_tdm", "horseshoe", "celtic"],
    quickPrompts: [
      { label: "马赛十字正反合", question: "这件事的助力、阻碍、主导与最终趋势是什么？", preferredSpread: "croix" },
      ...TAROT_PROMPTS.slice(0, 4),
    ],
  },
  thoth: {
    eyebrowLabel: "托特塔罗 · 赫尔墨斯仪式台",
    ritualNoun: "托特塔罗",
    headline: "收摄心神，以元素尊位与开钥古法观照局势",
    lineageTag: "78张托特体系 · 元素尊位 · 支持开钥五操作",
    lineageBadges: ["元素尊位", "开钥五操作", "YHVH四界切"],
    shuffleStyle: "riffle",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three", "tree_of_life", "celtic", "opening_of_key", "horseshoe"],
    quickPrompts: [
      { label: "开钥全盘推演", question: "我想从灵性、现实与命运全维度剖析这件事。", preferredSpread: "opening_of_key" },
      ...TAROT_PROMPTS.slice(0, 4),
    ],
  },
  golden_dawn: {
    eyebrowLabel: "金色黎明 · Book T 原典仪式",
    ritualNoun: "金色黎明塔罗",
    headline: "归于静定，依金色黎明 Book T 古法展开问牌",
    lineageTag: "78张金色黎明 · 生命之树 · 支持开钥五操作",
    lineageBadges: ["Book T古法", "元素尊位", "开钥五操作"],
    shuffleStyle: "riffle",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three", "tree_of_life", "celtic", "opening_of_key", "zodiac"],
    quickPrompts: [
      { label: "开钥五操作", question: "以完整 78 张开钥古法解析此问的全盘脉络。", preferredSpread: "opening_of_key" },
      ...TAROT_PROMPTS.slice(0, 4),
    ],
  },
  bota: {
    eyebrowLabel: "B.O.T.A. · 凝神静观问牌",
    ritualNoun: "B.O.T.A. 塔罗",
    headline: "轻缓呼吸，在色彩与原型符号中照见内心所问",
    lineageTag: "78张静观学派 · 支持逆位与色彩音阶",
    lineageBadges: ["凝神静观", "支持逆位", "含首逆占卜"],
    shuffleStyle: "riffle",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three_mbs", "tree_of_life", "celtic", "causal7", "first_reversal"],
    quickPrompts: TAROT_PROMPTS,
  },
  wirth: {
    eyebrowLabel: "维尔特 · 22 大阿卡纳原型问卜",
    ritualNoun: "22 大牌",
    headline: "只取廿二大阿卡纳原型，直问此事的根本法则",
    lineageTag: "22张纯大牌 · 法式桌面旋洗 · 精确22张完整扇面",
    lineageBadges: ["22纯大牌", "桌面旋洗", "法式十字"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three", "croix", "three_mbs", "horseshoe", "celtic"],
    quickPrompts: MAJORS_PROMPTS,
    poolNote: "22 张纯大阿卡纳完整牌池",
  },
  egyptian: {
    eyebrowLabel: "埃及塔罗 · 22 圣像大牌仪轨",
    ritualNoun: "埃及大牌",
    headline: "静心观想圣像与星象律动，映照三界启示",
    lineageTag: "22张埃及大牌 · 桌面旋洗 · 左手切牌",
    lineageBadges: ["22圣像大牌", "桌面旋洗", "星象三界"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three_mbs", "croix", "seven_planets7", "horseshoe", "celtic"],
    quickPrompts: MAJORS_PROMPTS,
    poolNote: "22 张埃及圣像大牌完整牌池",
  },
  etteilla: {
    eyebrowLabel: "埃蒂拉 · 18 世纪法式重排占卜",
    ritualNoun: "埃蒂拉牌",
    headline: "先立问卜者双指示牌，再行法式旋洗与正逆推演",
    lineageTag: "78张重排体系 · 男1/女8双指示牌 · 法式旋洗",
    lineageBadges: ["男1/女8双指示牌", "桌面旋洗", "含首逆占卜"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three", "three_sit", "relation", "horseshoe", "first_reversal"],
    quickPrompts: [
      { label: "近期局势", question: "这件事接下来的真实进展与转折点是什么？", preferredSpread: "three" },
      { label: "感情关系", question: "双方在这段关系中的真实心意与走向如何？", preferredSpread: "relation" },
      { label: "首逆深探", question: "这件事背后潜藏的阻滞或转机是什么？", preferredSpread: "first_reversal" },
      { label: "全景十牌", question: "全面审视此事的根源、外部影响与结局。", preferredSpread: "celtic" },
    ],
  },
  lenormand: {
    eyebrowLabel: "雷诺曼 · 36 张神谕牌桌",
    ritualNoun: "雷诺曼神谕",
    headline: "聚焦具体人、事与时间线，让雷诺曼直白成句",
    lineageTag: "36张无逆位 · 沙龙圆揉 · 支持 8×4+4 大牌阵",
    lineageBadges: ["36张无逆位", "名×饰成句", "8×4+4大牌阵"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "lenormand_3", "lenormand_box9", "grand_tableau"],
    quickPrompts: ORACLE_PROMPTS,
    poolNote: "36 张雷诺曼全副（正位直读）",
  },
  kipper: {
    eyebrowLabel: "基帕 · 36 张德式人物神谕",
    ritualNoun: "基帕神谕",
    headline: "默念关切之人与境遇，展开德式人物群像推演",
    lineageTag: "36张无逆位 · 人物主牌定位 · 支持 36 张大牌阵",
    lineageBadges: ["36张无逆位", "01男/02女锚点", "36张大牌阵"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "lenormand_3", "lenormand_box9", "grand_tableau"],
    quickPrompts: ORACLE_PROMPTS,
    poolNote: "36 张基帕全副（正位直读）",
  },
  sibilla: {
    eyebrowLabel: "西比拉 · 52 张法式沙龙神谕",
    ritualNoun: "西比拉沙龙牌",
    headline: "轻思人间日常与微妙情势，展开十九世纪沙龙占问",
    lineageTag: "52张沙龙神谕 · 圆洗与左手切牌 · 正位直读",
    lineageBadges: ["52张无逆位", "沙龙圆洗", "九宫直读"],
    shuffleStyle: "brassage",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three", "three_sit", "lenormand_box9"],
    quickPrompts: SALON_PROMPTS,
    poolNote: "52 张西比拉沙龙全副",
  },
  cartomancy: {
    eyebrowLabel: "传统扑克 · 52 张四花色占卜",
    ritualNoun: "扑克占卜",
    headline: "专注当下所问，以红黑花色与点数直断吉凶走势",
    lineageTag: "52张无逆位 · 左手三才三叠切 · 四花色直读",
    lineageBadges: ["52张扑克", "左手三才切", "红黑花色"],
    shuffleStyle: "riffle",
    cutStyle: "left_hand_three",
    quickSpreadIds: ["single", "three", "three_sit", "lenormand_box9", "celtic"],
    quickPrompts: SALON_PROMPTS,
    poolNote: "52 张传统扑克牌全副",
  },
  visconti: {
    eyebrowLabel: "维斯孔蒂 · 文艺复兴金箔宫廷牌",
    ritualNoun: "维斯孔蒂古牌",
    headline: "以护箔过手礼敬十五世纪米兰古牌，观照局势大势",
    lineageTag: "78张文艺复兴古牌 · 护箔过手洗 · 无逆位",
    lineageBadges: ["15世纪古牌", "过手洗牌", "正位直读"],
    shuffleStyle: "overhand",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three", "three_sit", "croix", "celtic"],
    quickPrompts: RENAISSANCE_PROMPTS,
    poolNote: "78 张米兰金箔古牌全副",
  },
  minchiate: {
    eyebrowLabel: "敏基亚特 · 97 张佛罗伦萨凯旋牌",
    ritualNoun: "敏基亚特牌",
    headline: "融合十二星座、四元素与美德凯旋，展开宏阔占问",
    lineageTag: "97张扩充全副（含41张凯旋大牌）· 护箔过手洗 · 无逆位",
    lineageBadges: ["97张含41凯旋", "十二星座大牌", "过手洗牌"],
    shuffleStyle: "overhand",
    cutStyle: "three_pile",
    quickSpreadIds: ["single", "three", "three_sit", "horseshoe", "celtic"],
    quickPrompts: RENAISSANCE_PROMPTS,
    poolNote: "97 张佛罗伦萨全副（含 41 张凯旋大牌）",
  },
};

const SHUFFLE_COPY: Record<
  RitualShuffleStyle,
  { title: string; activeTitle: string; subtitle: string; actionLabel: string }
> = {
  riffle: {
    title: "牌堆已交错洗匀，可继续搓洗或前往切牌",
    activeTitle: "正在交错搓洗牌堆，请保持专注…",
    subtitle: "轻触或长按牌堆可按你的直觉叠加搓洗次数，待心念沉淀后切牌。",
    actionLabel: "再搓洗一次",
  },
  brassage: {
    title: "桌面旋洗已归拢成叠，可再旋洗或左手切牌",
    activeTitle: "正在牌布上顺逆旋洗牌面，涤清旧绪…",
    subtitle: "沿袭法式与沙龙古法，轻触或长按牌堆让牌面在桌布上舒展旋揉后再收束归叠。",
    actionLabel: "再旋洗一轮",
  },
  overhand: {
    title: "过手洗牌已完成，可再轻理一轮或前往切牌",
    activeTitle: "正在护箔过手轻理牌叠，沉心静候…",
    subtitle: "沿袭文艺复兴古典手势，轻触或长按牌堆以柔和分束过手洗匀整副牌。",
    actionLabel: "再过手一轮",
  },
};

const THREE_PILES_STANDARD: readonly RitualCutPileSpec[] = [
  { id: 1, label: "左叠", sub: "第一堆" },
  { id: 2, label: "中叠", sub: "第二堆" },
  { id: 3, label: "右叠", sub: "第三堆" },
];

const THREE_PILES_LEFT_HAND: readonly RitualCutPileSpec[] = [
  { id: 1, label: "左叠 · 过往", sub: "左手第一切" },
  { id: 2, label: "中叠 · 当下", sub: "左手第二切" },
  { id: 3, label: "右叠 · 趋向", sub: "左手第三切" },
];

/** Golden Dawn / Book T Tetragrammaton piles ordered right-to-left (Hebrew reading direction). */
const FOUR_PILES_YHVH: readonly RitualCutPileSpec[] = [
  { id: 4, label: "Heh末 · 土", sub: "钱币 · 物质结果", hebrew: "ה" },
  { id: 3, label: "Vav · 风", sub: "宝剑 · 思维考验", hebrew: "ו" },
  { id: 2, label: "Heh · 水", sub: "圣杯 · 情感关系", hebrew: "ה" },
  { id: 1, label: "Yod · 火", sub: "权杖 · 意志事业", hebrew: "י" },
];

export function getDeckLineageBadges(deckId: string): readonly string[] {
  return DECK_LINEAGE_SPECS[deckId]?.lineageBadges ?? ["古典牌系"];
}

export function getTarotRitualProfile(
  deck: SourceDeck,
  spreadId: string,
  settings?: Partial<StarqueSettings>,
): TarotRitualProfile {
  const spec = DECK_LINEAGE_SPECS[deck.id] ?? DECK_LINEAGE_SPECS.rws;
  const spread = STARQUE_SPREADS[spreadId];
  const spreadCount = Math.max(1, spread?.count || 3);

  const isOOK = spreadId === "opening_of_key" && deck.caps.ook === true;
  const isFirstRev = spreadId === "first_reversal";
  const isGrandTableau = spreadId === "grand_tableau";
  const isCausal7 = spreadId === "causal7";

  const dealArchetype: RitualDealArchetype = isOOK
    ? "opening_of_key"
    : isFirstRev
      ? "first_reversal"
      : isGrandTableau
        ? "grand_tableau"
        : spreadCount > 10
          ? "large_sequential"
          : "fan";

  const includeBlank = Boolean(deck.caps.blank && settings?.includeBlank && !isCausal7);
  const poolSize = isCausal7 ? 22 : deck.count + (includeBlank ? 1 : 0);
  const fanCardCount = Math.min(24, poolSize);
  const poolBadge = isCausal7
    ? "牌池 22 张纯大阿卡纳 · 图钥「圣杯七」居中"
    : includeBlank
      ? `牌池 ${poolSize} 张（含第 79 张空白牌）`
      : spec.poolNote
        ? `牌池：${spec.poolNote}`
        : `牌池 ${poolSize} 张完整牌库`;

  const shuffleMeta = SHUFFLE_COPY[spec.shuffleStyle];
  const cutStyle: RitualCutStyle = isOOK ? "yhvh_four" : spec.cutStyle;
  const cutPiles =
    cutStyle === "yhvh_four"
      ? FOUR_PILES_YHVH
      : cutStyle === "left_hand_three"
        ? THREE_PILES_LEFT_HAND
        : THREE_PILES_STANDARD;

  const cutTitle =
    cutStyle === "yhvh_four"
      ? "YHVH 四界切牌 · 依次点选合拢四元素牌叠"
      : cutStyle === "left_hand_three"
        ? "左手三叠切牌 · 请凭心意定序合拢"
        : "三叠切牌 · 请凭直觉点选合拢顺序";

  const cutSubtitle =
    cutStyle === "yhvh_four"
      ? "依金色黎明古法自右向左排布 Yod（火）· Heh（水）· Vav（风）· Heh末（土）四界，点选顺序将锁定开钥推演起点。"
      : cutStyle === "left_hand_three"
        ? "沿袭传统左手近心切牌礼仪，依次点选三叠以锁定牌序。"
        : "依次轻点下方三叠牌，你选择的叠合顺序将锁定牌堆的最终排布。";

  const cutQuickLabel =
    cutStyle === "yhvh_four"
      ? "依 YHVH 圣名序合拢"
      : cutStyle === "left_hand_three"
        ? "左手顺势一刀切"
        : "顺手一刀切开";

  const quickSpreadIds = spec.quickSpreadIds.filter(
    (id) => deck.caps.spreads.includes(id) && Boolean(STARQUE_SPREADS[id]),
  );

  const quickPrompts = spec.quickPrompts.map((item) => ({
    ...item,
    preferredSpread: deck.caps.spreads.includes(item.preferredSpread)
      ? item.preferredSpread
      : quickSpreadIds[0] || deck.caps.spreads[0] || "single",
  }));

  const reversalsActive = Boolean(deck.caps.reversals && settings?.reversals);
  const usesFingers3Step = Boolean(
    reversalsActive && settings?.reversalGen === "fingers3" && !isOOK,
  );

  return {
    deckId: deck.id,
    eyebrowLabel: spec.eyebrowLabel,
    ritualNoun: spec.ritualNoun,
    headline: spec.headline,
    lineageTag: spec.lineageTag,
    lineageBadges: spec.lineageBadges,
    shuffleStyle: spec.shuffleStyle,
    shuffleTitle: shuffleMeta.title,
    shuffleActiveTitle: shuffleMeta.activeTitle,
    shuffleSubtitle: shuffleMeta.subtitle,
    shuffleActionLabel: shuffleMeta.actionLabel,
    cutStyle,
    cutTitle,
    cutSubtitle,
    cutQuickLabel,
    cutPiles,
    dealArchetype,
    poolSize,
    poolBadge,
    fanCardCount,
    quickSpreadIds,
    quickPrompts,
    supportsSignificator: Boolean(deck.caps.significator),
    requiresSignificator: isOOK,
    isEtteillaDual: Boolean(deck.caps.etteillaDual),
    requiresReversals: isFirstRev && Boolean(deck.caps.reversals),
    usesFingers3Step,
  };
}
