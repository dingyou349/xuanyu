import { Solar } from "lunar-javascript";
import { buildHuangliDay } from "../platform/calendar/huangliDay.js";
import { computeProfileAstroPreview } from "../profile/profileAstroPreview";
import { isSampleProfile, type UserProfile } from "../profile/profileManager";

export interface DailyGuidanceCard {
  id: string;
  badge: string;
  title: string;
  verse: string;
  plainAdvice: string;
  followUpPrompt: string;
}

export interface NatalEssenceTag {
  label: string;
  detail: string;
}

export interface PersonalDailyRhythm {
  dateStr: string;
  monthDayLabel: string;
  lunarLabel: string;
  ganzhiDay: string;
  isPersonalized: boolean;
  dayMasterStem: string;
  tenGodLabel: string;
  themeTag: string;
  oneLineSummary: string;
  actionTip: string;
  cautionTip: string;
  currentShichenLabel: string;
  currentShichenTone: "顺" | "平" | "缓";
  goldenWindowLabel: string;
  yiText: string;
  jiText: string;
  voiceSummaryText: string;
  dailyCard: DailyGuidanceCard;
  askDayPrompt: string;
}

const STEMS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"] as const;
const SHICHEN_SLOTS = [
  { zhi: "子", span: "23:00–01:00", startHour: 23 },
  { zhi: "丑", span: "01:00–03:00", startHour: 1 },
  { zhi: "寅", span: "03:00–05:00", startHour: 3 },
  { zhi: "卯", span: "05:00–07:00", startHour: 5 },
  { zhi: "辰", span: "07:00–09:00", startHour: 7 },
  { zhi: "巳", span: "09:00–11:00", startHour: 9 },
  { zhi: "午", span: "11:00–13:00", startHour: 11 },
  { zhi: "未", span: "13:00–15:00", startHour: 13 },
  { zhi: "申", span: "15:00–17:00", startHour: 15 },
  { zhi: "酉", span: "17:00–19:00", startHour: 17 },
  { zhi: "戌", span: "19:00–21:00", startHour: 19 },
  { zhi: "亥", span: "21:00–23:00", startHour: 21 },
] as const;

interface TenGodRhythmCopy {
  tenGod: string;
  themeTag: string;
  action: string;
  caution: string;
}

const TEN_GOD_MATRIX: Record<string, TenGodRhythmCopy> = {
  比肩: {
    tenGod: "比肩",
    themeTag: "专注自主 · 适合独立推进",
    action: "把拖延已久的关键事务一口气推完，自己掌舵效率最高。",
    caution: "团队意见不一致时先听完再表态，少在细节上争输赢。",
  },
  劫财: {
    tenGod: "劫财",
    themeTag: "人际活络 · 适合破冰联动",
    action: "适合约见伙伴、交换信息、拓展人脉，借力比单打独斗轻松。",
    caution: "控制冲动消费与随口承诺，涉及预算与分工先留书面记录。",
  },
  食神: {
    tenGod: "食神",
    themeTag: "松弛灵动 · 适合创作与享受",
    action: "灵感和表达状态在线，适合写方案、做设计、约顿好饭慢慢聊。",
    caution: "别把节奏放得太散，挑 1 件最想完成的小事落袋为安。",
  },
  伤官: {
    tenGod: "伤官",
    themeTag: "破局锋芒 · 适合改旧立新",
    action: "很适合打破卡壳思路、优化流程、提出更有锐度的新方案。",
    caution: "沟通时给对方留台阶，情绪上来先停三秒再发消息。",
  },
  偏财: {
    tenGod: "偏财",
    themeTag: "机缘流动 · 适合抓窗口机会",
    action: "留意跨界消息、副业线索或久未联系的朋友，容易撞见好机会。",
    caution: "大额投入先做小步验证，别被热闹气氛推着做决定。",
  },
  正财: {
    tenGod: "正财",
    themeTag: "踏实进账 · 适合收尾落定",
    action: "适合核对账目、推进签约、整理工作清单，每一步都有扎实回报。",
    caution: "别因琐碎事务耗光耐心，把时间留给产出最明确的 2 件事。",
  },
  七杀: {
    tenGod: "七杀",
    themeTag: "攻坚提速 · 适合啃硬骨头",
    action: "决断力与行动力强，适合直面难点、定下期限快速突破。",
    caution: "避免给自己加码过多，紧绷时起身走 5 分钟再继续。",
  },
  正官: {
    tenGod: "正官",
    themeTag: "秩序清晰 · 适合定规与汇报",
    action: "适合对外沟通、汇报进度、敲定规则，专业度容易被看见。",
    caution: "不必事事追求满分，先交出一版清晰可用的结果。",
  },
  偏印: {
    tenGod: "偏印",
    themeTag: "静思洞察 · 适合复盘与独处",
    action: "直觉敏锐，适合深度阅读、研究新技能、看清隐蔽问题。",
    caution: "少在脑海里反复内耗，有疑问直接核对事实最省力。",
  },
  正印: {
    tenGod: "正印",
    themeTag: "温润蓄力 · 适合学习与求助",
    action: "贵人运与承接力好，适合请教前辈、系统充电、整理资料。",
    caution: "想法清晰后记得迈出第一步，别只停在准备阶段。",
  },
};

const DAY_MASTER_ESSENCE: Record<string, NatalEssenceTag> = {
  甲: { label: "甲木底色 · 向上生长", detail: "重原则、有主见，认准方向后会一步步长成大树" },
  乙: { label: "乙木底色 · 柔韧通达", detail: "共情力与适应力强，擅长在变化里找到巧妙路径" },
  丙: { label: "丙火底色 · 明朗热忱", detail: "坦荡有感染力，习惯用直觉与热情带动局面" },
  丁: { label: "丁火底色 · 细腻专注", detail: "内心敏锐有微光，擅长在细节处默默把事做深" },
  戊: { label: "戊土底色 · 稳重厚实", detail: "守信用、抗压稳，是身边人最容易托付的角色" },
  己: { label: "己土底色 · 包容务实", detail: "懂得照顾局面与细节，润物细无声地把事落地" },
  庚: { label: "庚金底色 · 果断明快", detail: "边界清晰、行动干脆，遇事更看重效率与结果" },
  辛: { label: "辛金底色 · 审美挑剔", detail: "重视质感与分寸，内心精致且自带独特标准" },
  壬: { label: "壬水底色 · 格局灵动", detail: "思维开阔、点子多，喜欢在流动与探索中成长" },
  癸: { label: "癸水底色 · 清澈敏锐", detail: "观察入微、直觉准，总能提前察觉情绪与风向" },
};

const DAILY_GUIDANCE_CARDS: readonly Omit<DailyGuidanceCard, "id">[] = [
  {
    badge: "易象 · 泰",
    title: "天地交泰 · 顺流借势",
    verse: "上下相通，小往大来。",
    plainAdvice: "今天沟通阻力小，把一直想谈的合作或心里话趁早说开。",
    followUpPrompt: "今天我抽到「天地交泰」签，结合我的盘面，最适合先推进哪件事？",
  },
  {
    badge: "塔罗 · 星星",
    title: "星光回暖 · 轻装前行",
    verse: "风波过后，微光自明。",
    plainAdvice: "先放下对完美的执念，按你最舒服的节奏把眼前这一步走好。",
    followUpPrompt: "今日指引牌是「星星」，结合我的近期运势，哪些焦虑其实可以放下了？",
  },
  {
    badge: "易象 · 渐",
    title: "鸿渐于陆 · 循序成事",
    verse: "不疾而速，积跬步以至千里。",
    plainAdvice: "别急着一口气看到终点，今天完成 20% 关键进展就算大胜。",
    followUpPrompt: "今天抽到「风山渐」，我手头的事应该怎样拆成小步推进更稳妥？",
  },
  {
    badge: "塔罗 · 魔术师",
    title: "万象在手 · 主动开局",
    verse: "所需筹码皆已在案。",
    plainAdvice: "你手里已经具备开启的资源，欠缺的只是发出去的第一条消息。",
    followUpPrompt: "今日抽到「魔术师」，结合我的命盘，今天主动发起什么行动回报最大？",
  },
  {
    badge: "易象 · 谦",
    title: "地山谦光 · 藏锋得助",
    verse: "满招损，谦受益，实干最安。",
    plainAdvice: "把姿态放低半寸、把功课做足三分，反而更容易赢得认可。",
    followUpPrompt: "今日指引是「地山谦」，近期在人际与职场上我该如何把握分寸？",
  },
  {
    badge: "塔罗 · 节制",
    title: "水火既济 · 调频平衡",
    verse: "一急一缓，自有妙度。",
    plainAdvice: "工作与休息要留呼吸缝，遇到冲突先找中间折中方案。",
    followUpPrompt: "今日指引牌是「节制」，帮我看看目前生活和工作失衡的地方在哪？",
  },
  {
    badge: "易象 · 升",
    title: "地中生木 · 悄然拔节",
    verse: "柔以时升，见大人吉。",
    plainAdvice: "适合向前辈或专业人士请教，一句点拨能省掉一周弯路。",
    followUpPrompt: "今日抽到「地风升」，最近有哪些向贵人借力或向上突破的契机？",
  },
  {
    badge: "塔罗 · 太阳",
    title: "晴日当空 · 坦率发光",
    verse: "明朗所至，疑云自散。",
    plainAdvice: "不必藏着掖着，大大方方展示你的成果和真实想法就好。",
    followUpPrompt: "今日指引是「太阳」，结合我当下运势，最近最值得高调推进的是什么？",
  },
  {
    badge: "易象 · 复",
    title: "一阳来复 · 休整重启",
    verse: "七日来复，动静有常。",
    plainAdvice: "允许自己慢半拍，把精力收回来养神，明天更有后劲。",
    followUpPrompt: "今日抽到「地雷复」，帮我看看近期适合先蓄力休整还是马上加速？",
  },
  {
    badge: "塔罗 · 隐者",
    title: "提灯内观 · 厘清真意",
    verse: "喧嚣之外，方闻己心。",
    plainAdvice: "今天别被别人节奏带跑，留出 20 分钟独处把优先级排清。",
    followUpPrompt: "今日指引是「隐者」，帮我梳理一下我现在最该聚焦的核心目标是什么？",
  },
  {
    badge: "易象 · 鼎",
    title: "取新革故 · 稳器成局",
    verse: "凝命守正，推陈出新。",
    plainAdvice: "适合断舍离旧习惯或旧待办，把位置腾给真正重要的目标。",
    followUpPrompt: "今日抽到「火风鼎」，结合我的本命与流年，现在有哪些旧模式值得换新？",
  },
  {
    badge: "塔罗 · 命运之轮",
    title: "风口轻转 · 顺势接招",
    verse: "变中有机，随缘应时。",
    plainAdvice: "计划若有临时微调不必烦躁，顺手接住变化往往有意外收获。",
    followUpPrompt: "今日抽到「命运之轮」，近期我的运势转折窗口大概在什么时候？",
  },
];

function computeTenGod(dayStem: string, targetStem: string): string {
  const dm = STEMS.indexOf(dayStem as (typeof STEMS)[number]);
  const tg = STEMS.indexOf(targetStem as (typeof STEMS)[number]);
  if (dm < 0 || tg < 0) return "";
  const dmElem = Math.floor(dm / 2);
  const tgElem = Math.floor(tg / 2);
  const samePolarity = dm % 2 === tg % 2;
  const diff = (tgElem - dmElem + 5) % 5;
  if (diff === 0) return samePolarity ? "比肩" : "劫财";
  if (diff === 1) return samePolarity ? "食神" : "伤官";
  if (diff === 2) return samePolarity ? "偏财" : "正财";
  if (diff === 3) return samePolarity ? "七杀" : "正官";
  return samePolarity ? "偏印" : "正印";
}

function stableHash(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function currentShichenIndex(hour: number): number {
  if (hour === 23 || hour === 0) return 0;
  return Math.floor((hour + 1) / 2);
}

export function formatLocalDateStr(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function drawDailyGuidanceCard(
  profile: UserProfile | null,
  dateStr: string = formatLocalDateStr(),
  drawOffset = 0,
): DailyGuidanceCard {
  const seed = `${dateStr}::${profile?.id || "guest"}::${profile?.date || "sample"}::${drawOffset}`;
  const idx = stableHash(seed) % DAILY_GUIDANCE_CARDS.length;
  const raw = DAILY_GUIDANCE_CARDS[idx];
  return { id: `${dateStr}-${idx}-${drawOffset}`, ...raw };
}

export function buildNatalEssenceTags(profile: UserProfile | null): NatalEssenceTag[] {
  if (!profile || !profile.date) return [];
  const preview = computeProfileAstroPreview({
    date: profile.date,
    time: profile.time || "12:00:00",
    longitude: profile.longitude ?? 120,
    zone: profile.zone || "+08:00",
    isDst: profile.isDst,
  });
  if (!preview) return [];
  const tags: NatalEssenceTag[] = [];
  const dayStem = preview.baziPillars[2]?.slice(0, 1) || "";
  if (dayStem && DAY_MASTER_ESSENCE[dayStem]) {
    tags.push(DAY_MASTER_ESSENCE[dayStem]);
  }
  if (preview.zodiac) {
    tags.push({
      label: `太阳${preview.zodiac}`,
      detail: `日柱 ${preview.baziPillars[2]} · 年柱 ${preview.baziPillars[0]}`,
    });
  }
  if (preview.shengxiao) {
    tags.push({
      label: `生肖属${preview.shengxiao}`,
      detail: `${preview.lunarText}`,
    });
  }
  return tags.slice(0, 3);
}

export function computePersonalDailyRhythm(
  profile: UserProfile | null,
  now: Date = new Date(),
  drawOffset = 0,
): PersonalDailyRhythm {
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  const dateStr = formatLocalDateStr(now);
  const monthDayLabel = `${m}月${d}日`;

  let lunarLabel = "";
  let ganzhiDay = "";
  let todayDayStem = "";
  let yiText = "整理计划、温和推进";
  let jiText = "仓促决定、情绪硬碰";

  try {
    const solar = Solar.fromYmd(y, m, d);
    const lunar = solar.getLunar();
    lunarLabel = `农历${lunar.getMonthInChinese()}月${lunar.getDayInChinese()}`;
    const dayGz = lunar.getDayInGanZhi();
    ganzhiDay = `${lunar.getYearInGanZhi()}年 ${lunar.getMonthInGanZhi()}月 ${dayGz}日`;
    todayDayStem = dayGz.slice(0, 1);

    const hl = buildHuangliDay(y, m, d);
    if (hl?.yi?.length) yiText = hl.yi.slice(0, 4).join("、");
    if (hl?.ji?.length) jiText = hl.ji.slice(0, 3).join("、");
  } catch {
    /* keep safe fallback strings */
  }

  const hasRealProfile = Boolean(profile && profile.date && !isSampleProfile(profile));
  let dayMasterStem = "";
  let tenGodLabel = "";
  if (hasRealProfile && profile) {
    const preview = computeProfileAstroPreview({
      date: profile.date,
      time: profile.time || "12:00:00",
      longitude: profile.longitude ?? 120,
      zone: profile.zone || "+08:00",
      isDst: profile.isDst,
    });
    dayMasterStem = preview?.baziPillars[2]?.slice(0, 1) || "";
    if (dayMasterStem && todayDayStem) {
      tenGodLabel = computeTenGod(dayMasterStem, todayDayStem);
    }
  }

  const tenGodCopy = tenGodLabel ? TEN_GOD_MATRIX[tenGodLabel] : undefined;
  const isPersonalized = Boolean(hasRealProfile && tenGodCopy);

  const curIdx = currentShichenIndex(now.getHours());
  const curSlot = SHICHEN_SLOTS[curIdx];
  const dayHash = stableHash(`${dateStr}::${dayMasterStem || "general"}`);
  const auspiciousIdx = (dayHash % 6) * 2 + 1; // deterministic daytime/evening window
  const goldenSlot = SHICHEN_SLOTS[auspiciousIdx % SHICHEN_SLOTS.length];
  const toneSeed = (dayHash + curIdx) % 3;
  const currentShichenTone: "顺" | "平" | "缓" = toneSeed === 0 ? "顺" : toneSeed === 1 ? "平" : "缓";

  const themeTag = tenGodCopy ? tenGodCopy.themeTag : "岁时平和 · 顺势小步推进";
  const actionTip = tenGodCopy
    ? tenGodCopy.action
    : `今日宜${yiText}；先把最重要的一件事落地，再处理零碎消息。`;
  const cautionTip = tenGodCopy
    ? tenGodCopy.caution
    : `今日忌${jiText}；遇分歧缓半拍，把直觉落回事实核对。`;
  const oneLineSummary = isPersonalized
    ? `${dayMasterStem}日主逢今日${tenGodLabel}：${actionTip}`
    : `${lunarLabel || dateStr} · ${actionTip}`;

  const dailyCard = drawDailyGuidanceCard(profile, dateStr, drawOffset);
  const voiceSummaryText = `今日个人节律，${monthDayLabel}，${lunarLabel}。主题是${themeTag}。${actionTip} 留白提醒：${cautionTip} 黄金时段参考${goldenSlot.zhi}时（${goldenSlot.span}）。祝你今天思路清明，从容顺遂。`;
  const askDayPrompt = isPersonalized
    ? `结合我今天的「${tenGodLabel}」流日（${ganzhiDay}）与本命盘，拆解今天最值得推进的一件事和避坑点`
    : `结合今天 ${lunarLabel}（${ganzhiDay}）的日课节律，给我一份白话行动建议`;

  return {
    dateStr,
    monthDayLabel,
    lunarLabel,
    ganzhiDay,
    isPersonalized,
    dayMasterStem,
    tenGodLabel,
    themeTag,
    oneLineSummary,
    actionTip,
    cautionTip,
    currentShichenLabel: `${curSlot.zhi}时（${curSlot.span}）`,
    currentShichenTone,
    goldenWindowLabel: `${goldenSlot.zhi}时（${goldenSlot.span}）`,
    yiText,
    jiText,
    voiceSummaryText,
    dailyCard,
    askDayPrompt,
  };
}
