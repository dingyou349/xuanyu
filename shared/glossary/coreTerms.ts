export type CoreTermCategory =
  | "bazi"
  | "ziwei"
  | "astro"
  | "qimen"
  | "liuyao"
  | "qizheng"
  | "general";

export interface CoreTermEntry {
  id: string;
  term: string;
  aliases: readonly string[];
  category: CoreTermCategory;
  categoryLabel: string;
  plainSummary: string;
  example?: string;
}

export const CORE_TERMS: readonly CoreTermEntry[] = [
  {
    id: "shishen",
    term: "十神",
    aliases: ["比肩", "劫财", "食神", "伤官", "正财", "偏财", "正官", "七杀", "正印", "偏印", "藏干十神"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "以日主五行为中心，按阴阳生克关系把其余干支分为十种社会角色：印主庇护学习、官杀主规则压力、财主资源产出、食伤主表达才华、比劫主同辈竞争。",
    example: "日主为甲木，见到壬水（阳生阴同为偏印）偏向直觉与研究，见到辛金（阴克阳为正官）偏向约束与履职。",
  },
  {
    id: "rizhu",
    term: "日主",
    aliases: ["日干", "日元", "命主五行"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "出生当日的天干，代表命盘中的「我」。整张八字盘的强弱、喜忌与十神关系，都是以日主作为参照原点推算出来的。",
    example: "日柱为「甲子」时，日主是甲木（阳木），其余年月时三柱均围绕甲木来定十神。",
  },
  {
    id: "yongshen",
    term: "用神",
    aliases: ["喜用神", "忌神", "主宾喜忌", "扶抑用神", "调候用神"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "最能平衡整张八字气候与力量分布的关键五行。身偏弱喜生扶、身偏旺喜克泄、过寒需暖局、过燥需润泽，顺应此五行的人事物往往更易助力。",
    example: "冬生火弱之命局多取木火调候扶抑，大运或流年逢木火时常感到施展空间变大。",
  },
  {
    id: "xingchonghehai",
    term: "刑冲合害",
    aliases: ["干支合冲", "六冲", "三合", "六合", "三刑", "六害", "相破"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "四柱与岁运干支之间的互动关系。「合」主联结牵绊与合作，「冲」主变动碰撞与迁移，「刑害破」主磨合损耗与细节拉扯。",
    example: "日支与流年地支相冲（如子午冲），该年常对应居住、岗位或亲密关系的明显调整。",
  },
  {
    id: "shensha",
    term: "神煞",
    aliases: ["天乙贵人", "桃花", "驿马", "华盖", "文昌", "空亡"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "传统星命学中按干支组合查得的辅助符号标签，用来补充性格气质、贵人机遇、变动奔波或艺术倾向等细节，宜配合格局与五行生克综合看，不单独定吉凶。",
    example: "命带「驿马」常见出差走动、跨城发展；「天乙贵人」多指遇事易获长辈或制度助力。",
  },
  {
    id: "dayun-liunian",
    term: "大运流年",
    aliases: ["大运", "流年", "行运", "小运", "起运", "运限"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "大运是每十年切换一次的人生阶段气候，流年是每一年具体的天气变化；本命盘是底盘与体质，行运则说明不同时期激活了盘中哪一部分。",
    example: "同样是财星出现，身强走财运多主业务变现，身弱走财运则更需留意资金与体力负荷。",
  },
  {
    id: "sanfangsizheng",
    term: "三方四正",
    aliases: ["三合宫", "对宫", "迁移宫", "官禄宫", "财帛宫", "三方格局"],
    category: "ziwei",
    categoryLabel: "紫微",
    plainSummary:
      "看紫微某一个宫位时，不能只看本宫，还要同时结合它的对宫以及相隔四位的两个三合宫；四者共同决定该宫的资源、外部环境与行动模式。",
    example: "看「命宫」时，会一并纳入对宫「迁移宫」与三合宫「财帛宫」「官禄宫」，合称命宫三方四正。",
  },
  {
    id: "sihua",
    term: "四化禄权科忌",
    aliases: ["四化", "生年四化", "飞星四化", "化禄", "化权", "化科", "化忌"],
    category: "ziwei",
    categoryLabel: "紫微",
    plainSummary:
      "依天干驱动主星产生的四种能量转化：「化禄」主机会与顺遂，「化权」主掌控与执行，「化科」主声望与文书修养，「化忌」主执念、卡点与须收敛补课之处。",
    example: "化忌落入哪一宫，通常代表人在该领域最在意、容易反复琢磨或需要投入更多耐心的课题。",
  },
  {
    id: "minggong-shengong",
    term: "命宫身宫",
    aliases: ["命宫", "身宫", "来因宫", "命身同宫"],
    category: "ziwei",
    categoryLabel: "紫微",
    plainSummary:
      "命宫反映先天性格底色与思考方式；身宫代表后天行动重心与中年之后愈发显著的生活落点，常寄居在命、财、迁、官、福或夫妻宫之一。",
    example: "身宫落在「官禄宫」的人，往往越成长越把个人价值投射在事业成就与专业积累上。",
  },
  {
    id: "shier-changsheng",
    term: "十二长生",
    aliases: ["长生十二神", "长生", "帝旺", "墓库", "绝地"],
    category: "ziwei",
    categoryLabel: "紫微",
    plainSummary:
      "用生命从孕育、出生、鼎盛到收藏、萌芽的十二个阶段（长生、沐浴、冠带、临官、帝旺、衰、病、死、墓、绝、胎、养），描述五行或宫位能量的起落节奏。",
    example: "「帝旺」象征能量饱满外放，「墓」主收敛积蓄，「胎/养」代表酝酿与准备阶段。",
  },
  {
    id: "ascendant",
    term: "上升点",
    aliases: ["ASC", "上升星座", "Ascendant", "东升点"],
    category: "astro",
    categoryLabel: "占星",
    plainSummary:
      "出生时刻东方地平线与黄道交界处的度数，是星盘第 1 宫的起点。它决定人初次应对世界的姿态、气质外显与整张盘的宫位划分（对出生时间与地点极敏感）。",
    example: "同样太阳星座的人，若上升点不同，给人的第一印象与人生重心宫位会截然不同。",
  },
  {
    id: "houses",
    term: "宫位",
    aliases: ["十二宫", "宫位制", "宫主星", "分宫制", "普拉西度", "整宫制"],
    category: "astro",
    categoryLabel: "占星",
    plainSummary:
      "把天球周圈划分为 12 个生活场景领域：如 1 宫自我、2 宫财务、4 宫家庭、7 宫伴侣、10 宫事业声望。行星代表「什么心理驱动」，宫位说明「在哪里发生」。",
    example: "金星落在第 10 宫，往往意味着审美、人际魅力或合作关系容易直接反映在职场与公众形象中。",
  },
  {
    id: "aspects",
    term: "相位",
    aliases: ["合相", "三分相", "四分相", "对分相", "六分相", "相位关系"],
    category: "astro",
    categoryLabel: "占星",
    plainSummary:
      "两颗星体在黄道上形成的特定夹角（如 0° 合相、60° 六合、90° 四分、120° 三合、180° 对冲）。和谐角代表顺畅协作，紧张角代表内在张力与突破动力。",
    example: "日火 90° 四分相常带来强烈行动力与急性子，经觉察后可转化为高效率的执行冲劲。",
  },
  {
    id: "orb",
    term: "容许度",
    aliases: ["相位容许度", "出相位", "入相位", "Orb"],
    category: "astro",
    categoryLabel: "占星",
    plainSummary:
      "判断两颗星体是否构成相位的角度误差范围。容许度越小（如 1° 以内），能量联动越集中明显；越接近容许度边缘，影响越柔和。",
    example: "太阳与月亮夹角为 119.2°，与 120° 三分相仅差 0.8°，属于非常紧密且清晰的三分相。",
  },
  {
    id: "solar-arc",
    term: "太阳弧",
    aliases: ["太阳弧推运", "法达", "太阳返照", "小限法", "星运推运"],
    category: "astro",
    categoryLabel: "占星",
    plainSummary:
      "一种经典占星推运方法：以出生后每日太阳行进约 1° 对应人生一年的速度，将整张本命星盘所有星体同步推进，观察推进星体与本命盘形成的新相位。",
    example: "太阳弧推进约 30°（约 30 岁）时，太阳弧某星恰好合相本命中天，常对应事业身份的重要节点。",
  },
  {
    id: "fuyin-fanyin",
    term: "伏吟反吟",
    aliases: ["伏吟", "反吟", "九星伏吟", "八门伏吟"],
    category: "qimen",
    categoryLabel: "奇门",
    plainSummary:
      "「伏吟」指星、门或干支停留在原本位，主迟滞、反复或宜静守整理；「反吟」指落入正对冲的宫位，主变动迅速、来回反复或形势反转。",
    example: "问推进旧事遇伏吟，宜先梳理内部流程而非急于强推；遇反吟则需准备应变预案。",
  },
  {
    id: "shiying",
    term: "用神世应",
    aliases: ["世爻", "应爻", "世应", "六亲", "动爻"],
    category: "liuyao",
    categoryLabel: "六爻",
    plainSummary:
      "六爻占断中，「世爻」代表求测者自身状态，「应爻」代表对方、目标或外部环境，「用神」则是所问具体事项（如求财看妻财、求职看官鬼）的核心爻位。",
    example: "世应相生多表示双方配合顺畅；若用神受克而无救，则提示该事项推进阻力较大。",
  },
  {
    id: "zhengyu",
    term: "政余曜",
    aliases: ["七政四余", "七政", "四余", "罗计孛气", "命度", "命主"],
    category: "qizheng",
    categoryLabel: "七政",
    plainSummary:
      "中国传统星学将日、月与金木水火土五星合称「七政」，将紫气、月孛、罗睺、计都四颗虚星合称「四余」；结合廿八宿「命度」与宫主星「命主」同参格局。",
    example: "七政四余重「躔度」与「生克」，看命度主星得令与否，判断星曜对命宫的辅弼或克制。",
  },
  {
    id: "true-solar-time",
    term: "真太阳时",
    aliases: ["真太阳", "平太阳时", "时差校正", "经度校正"],
    category: "general",
    categoryLabel: "历算",
    plainSummary:
      "根据当地真实经度与均时差校正后的太阳视时间。八字、紫微、奇门、六壬等中式干支排盘常据此校正时辰；西洋占星、印度占星等天文星历则直接按标准平太阳时与经纬度起算。",
    example: "乌鲁木齐（约 87.6°E）相对东八区基准 120°E 约偏晚两小时以上，排中式四柱时用真太阳时可避免时辰错位。",
  },
  {
    id: "late-zi",
    term: "晚子时",
    aliases: ["早晚子时", "夜子时", "日界点", "子时双盘"],
    category: "general",
    categoryLabel: "历算",
    plainSummary:
      "夜间 23:00 至 24:00 的时段。各流派对此时是否立刻换算为次日日柱存在「当日晚子」与「次日早子」两种口径，故部分盘面提供双盘对照核验。",
    example: "23:20 出生时，若采用晚子换日与不换日两种算法，日柱与紫微命局可能呈现两种结构。",
  },
  {
    id: "ganzhi",
    term: "干支",
    aliases: ["天干地支", "六十甲子", "四柱", "藏干"],
    category: "bazi",
    categoryLabel: "八字",
    plainSummary:
      "十天干（甲至癸）与十二地支（子至亥）依次配对组成的六十甲子周期，用来纪年、纪月、纪日、纪时；地支内部还蕴含「藏干」，体现隐性五行力量。",
    example: "地支「寅」内藏甲木、丙火、戊土，表面看是木，实际同时携带火与土的伏脉。",
  },
  {
    id: "mansions",
    term: "廿八宿",
    aliases: ["二十八宿", "宿度", "过宫", "命度"],
    category: "qizheng",
    categoryLabel: "七政",
    plainSummary:
      "中国古代沿黄道与赤道划分的二十八个恒星宿区（角亢氐房心尾箕等）。七政四余不仅看十二地支宫，还看星体精确落入哪一星宿及多少度。",
    example: "若命宫立于酉宫，进一步看太阳或命度落入毕宿或胃宿几度，以细辨星情。",
  },
  {
    id: "qizheng-ming-shen",
    term: "命宫身宫",
    aliases: ["七政命宫", "七政身宫", "太阴身宫", "命身"],
    category: "qizheng",
    categoryLabel: "七政",
    plainSummary:
      "七政四余以太阳过宫加生时定「命宫」，以太阴（月亮）所躔或对应法立「身宫」。命宫主先天格局与一生立命之所，身宫主气血秉性、行止落点与后天际遇。",
    example: "命宫看命主星与命度主星得令与否，身宫看太阴及身主星是否受吉星生扶或忌星克制。",
  },
  {
    id: "qizheng-daxian",
    term: "大限流年",
    aliases: ["七政大限", "洞微大限", "行限", "限度", "倒限"],
    category: "qizheng",
    categoryLabel: "七政",
    plainSummary:
      "七政四余（洞微大限）依十二宫固有年数逐宫行限（命宫起限、各宫年数不等，不同于八字紫微十年一换），再配合小限、流年太岁与行度星曜互动看岁运起伏。",
    example: "行限入某宫某宿时，重点观察该宫主、宿度主与流年太岁、化曜之间的恩用难仇生克。",
  },
  {
    id: "ziwei-daxian",
    term: "大限流年",
    aliases: ["紫微大限", "大限", "小限", "流年四化", "运限"],
    category: "ziwei",
    categoryLabel: "紫微",
    plainSummary:
      "紫微斗数依五行局数（水二、木三、金四、土五、火六）起「大限」，每十年顺逆移转一宫，作为阶段主运；「流年」按当年地支落宫并叠看大限与流年四化引动。",
    example: "某十年大限踏入官禄宫且大限天干化禄入本命财帛宫，常主该阶段事业资源打开、收入结构升级。",
  },
];

function normalizeKey(input: string): string {
  return input.trim().replace(/^[?？]+/, "").trim().toLowerCase();
}

export function lookupCoreTerm(termOrIdOrAlias: string, domain?: CoreTermCategory): CoreTermEntry | undefined {
  const key = normalizeKey(termOrIdOrAlias);
  if (!key) return undefined;

  const findExact = (list: readonly CoreTermEntry[]) =>
    list.find(
      (entry) =>
        entry.id.toLowerCase() === key ||
        entry.term.toLowerCase() === key ||
        entry.aliases.some((alias) => alias.toLowerCase() === key),
    );
  const findPartial = (list: readonly CoreTermEntry[]) =>
    list.find(
      (entry) =>
        entry.term.toLowerCase().includes(key) ||
        entry.aliases.some((alias) => alias.toLowerCase().includes(key)),
    );

  if (domain) {
    const domainList = CORE_TERMS.filter((entry) => entry.category === domain);
    const generalList = CORE_TERMS.filter((entry) => entry.category === "general");
    return findExact(domainList) ?? findExact(generalList) ?? findPartial(domainList) ?? findPartial(generalList);
  }

  return findExact(CORE_TERMS) ?? findPartial(CORE_TERMS);
}

export function searchCoreTerms(query: string, limit = 12): CoreTermEntry[] {
  const key = normalizeKey(query);
  if (!key) {
    return CORE_TERMS.slice(0, limit);
  }

  const scored: Array<{ entry: CoreTermEntry; score: number }> = [];
  for (const entry of CORE_TERMS) {
    const termLower = entry.term.toLowerCase();
    const idLower = entry.id.toLowerCase();
    const catLower = entry.categoryLabel.toLowerCase();
    const summaryLower = entry.plainSummary.toLowerCase();
    const aliasesLower = entry.aliases.map((a) => a.toLowerCase());

    let score = 0;
    if (termLower === key || idLower === key) score = 120;
    else if (aliasesLower.some((a) => a === key)) score = 110;
    else if (termLower.startsWith(key)) score = 95;
    else if (aliasesLower.some((a) => a.startsWith(key))) score = 85;
    else if (termLower.includes(key)) score = 75;
    else if (aliasesLower.some((a) => a.includes(key))) score = 65;
    else if (catLower.includes(key)) score = 45;
    else if (summaryLower.includes(key)) score = 30;
    else if (entry.example?.toLowerCase().includes(key)) score = 20;

    if (score > 0) {
      scored.push({ entry, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.entry);
}
