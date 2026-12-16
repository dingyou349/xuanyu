/**
 * Structured plain-language interpretive dictionaries for BaZi beginners.
 * Strictly translates real computed chart facts (day stem, ten-gods, wuxing, geju, active luck/year)
 * without ever synthesizing or overriding natal calculations.
 */

export interface DayMasterProfile {
  stem: string;
  element: "木" | "火" | "土" | "金" | "水";
  elementKey: "wood" | "fire" | "earth" | "metal" | "water";
  polarity: "阳" | "阴";
  imagery: string;
  tagline: string;
  traits: string;
  strengths: string;
  reminder: string;
}

const DAY_MASTER_PROFILES: Record<string, DayMasterProfile> = {
  甲: {
    stem: "甲",
    element: "木",
    elementKey: "wood",
    polarity: "阳",
    imagery: "参天乔木",
    tagline: "正直担当 · 向上生长",
    traits: "如苍松巨木般重原则、有主见，做事追求光明磊落与长期成长，天生带有开疆拓土的担当感。",
    strengths: "执行力强、抗压能扛事、讲义气重承诺，适合做核心统筹或长期主义深耕。",
    reminder: "遇事切忌过度固执硬扛，适时借势与变通会让步伐更稳健。",
  },
  乙: {
    stem: "乙",
    element: "木",
    elementKey: "wood",
    polarity: "阴",
    imagery: "花草藤萝",
    tagline: "柔韧灵秀 · 善借势能",
    traits: "如春藤兰草般细腻敏感、适应力极强，外表温和有礼，内心却有着极强的生命韧性与审美直觉。",
    strengths: "共情沟通力佳、擅长协调资源与润物细无声地破局，在创意、协调与专业深耕上表现亮眼。",
    reminder: "避免因顾虑他人感受而摇摆犹豫，明确主心骨更能聚力成事。",
  },
  丙: {
    stem: "丙",
    element: "火",
    elementKey: "fire",
    polarity: "阳",
    imagery: "炽烈骄阳",
    tagline: "光明磊落 · 感染力强",
    traits: "如正午烈日般坦荡热情、自带舞台气场，待人慷慨大方，乐于照亮和带动身边的人。",
    strengths: "行动力快、视野开阔、表达极具感染力，适合引领团队、表达传播与前沿拓展。",
    reminder: "保持节奏留白，避免情绪上头或透支精力，慢半拍沉淀更显格局。",
  },
  丁: {
    stem: "丁",
    element: "火",
    elementKey: "fire",
    polarity: "阴",
    imagery: "灯烛星火",
    tagline: "外柔内热 · 洞察深远",
    traits: "如暗夜明灯般安静专注、思虑周密，外表温和克制，内心燃烧着极强的求知欲与执着精神。",
    strengths: "观察入微、直觉敏锐、擅长在关键节点点石成金，适合专业研究、策略规划与文化艺术。",
    reminder: "留心过度内耗或对细节过分敏感，把热情聚焦在最核心的一两件事上。",
  },
  戊: {
    stem: "戊",
    element: "土",
    elementKey: "earth",
    polarity: "阳",
    imagery: "巍峨高山",
    tagline: "沉稳厚重 · 言出必行",
    traits: "如城墙高山般稳重可靠、包容心强，做事讲求章法与信誉，往往是团队与家庭中最踏实的定海神针。",
    strengths: "抗风险能力强、重积累讲信用、擅长搭建稳固平台与资源沉淀。",
    reminder: "在快速变化的环境里多保持好奇与灵活，避免反应偏慢错失新风口。",
  },
  己: {
    stem: "己",
    element: "土",
    elementKey: "earth",
    polarity: "阴",
    imagery: "沃野田园",
    tagline: "细腻务实 · 滋养万物",
    traits: "如良田沃土般温和谦逊、条理清晰，擅长把复杂凌乱的事务打理得井井有条，重情义且极有耐心。",
    strengths: "落地能力极强、善于收纳整合细节与培育他人，适合运营管理、财务策划与精细专业。",
    reminder: "减少自我设限与过度思虑，该争取舞台时要大方亮出实力。",
  },
  庚: {
    stem: "庚",
    element: "金",
    elementKey: "metal",
    polarity: "阳",
    imagery: "剑戟顽金",
    tagline: "果决刚毅 · 破旧立新",
    traits: "如利剑矿石般干脆利落、是非分明，重义气讲效率，面对挑战越挫越勇，敢于打破僵局。",
    strengths: "决断力与变革力出众、不拖泥带水，适合攻坚克难、商业开拓、工程技术与管理决策。",
    reminder: "锋芒之外多一分柔软与倾听，刚柔并济能赢得更长远的助力。",
  },
  辛: {
    stem: "辛",
    element: "金",
    elementKey: "metal",
    polarity: "阴",
    imagery: "珠玉首饰",
    tagline: "清雅敏锐 · 追求极致",
    traits: "如精琢美玉般品位高雅、自尊心强、直觉精准，对品质与细节有着天然的高标准。",
    strengths: "审美、洞察与精算能力突出，擅长把普通事务打磨出高溢价，适合金融、设计、咨询与精品领域。",
    reminder: "允许世界和自己有一点不完美，少一些暗自较劲，心境会更舒展。",
  },
  壬: {
    stem: "壬",
    element: "水",
    elementKey: "water",
    polarity: "阳",
    imagery: "江河湖海",
    tagline: "大气奔放 · 谋略通达",
    traits: "如奔涌江河般思维活跃、胸怀宽广，不拘小节，擅长顺势而为并在变化中寻找大机会。",
    strengths: "学习迁移极快、人脉流动广、具大局观与商业嗅觉，适合跨界整合、贸易传播与战略谋划。",
    reminder: "给奔腾的想法装上堤岸——建立阶段性聚焦目标，方能汇流成海。",
  },
  癸: {
    stem: "癸",
    element: "水",
    elementKey: "water",
    polarity: "阴",
    imagery: "雨露清泉",
    tagline: "温润通透 · 巧思绵长",
    traits: "如春雨清露般聪慧灵动、善解人意，外表静水深流，实则洞察人心、构思精巧且耐力惊人。",
    strengths: "领悟力与策划力出众、能润物无声地化解矛盾，适合咨询、教育、研发、创意与深度服务。",
    reminder: "减少多思多虑与情绪内收，把敏锐直觉转化为清晰行动会事半功倍。",
  },
};

export interface TenGodSimpleMeaning {
  name: string;
  short: string;
  role: string;
  luckHint: string;
}

const TEN_GOD_SIMPLE_MEANINGS: Record<string, TenGodSimpleMeaning> = {
  比肩: {
    name: "比肩",
    short: "比",
    role: "自我主见、同辈助力与独立意识",
    luckHint: "强调自主掌控与同辈合作，适合独立发力或结伴共创，也需注意财务分配清晰。",
  },
  劫财: {
    name: "劫财",
    short: "劫",
    role: "行动力、竞争魄力与人脉社交",
    luckHint: "社交活跃、干劲十足，利拓展人脉与团队冲刺，大额投资与借贷需留有安全垫。",
  },
  食神: {
    name: "食神",
    short: "食",
    role: "才华表达、松弛享受与温和生财",
    luckHint: "灵感丰沛、心态舒展，适合深耕作品、内容输出与以专业口碑稳步变现。",
  },
  伤官: {
    name: "伤官",
    short: "伤",
    role: "突破创新、锋芒表达与技能变现",
    luckHint: "求变欲强、点子频出，利破局创新与展示专长，沟通时多留分寸避免口舌摩擦。",
  },
  正财: {
    name: "正财",
    short: "财",
    role: "稳健收益、务实积累与责任感",
    luckHint: "主业耕耘与稳健现金流走强，踏实推进长期项目容易看到实实在在的回报。",
  },
  偏财: {
    name: "偏财",
    short: "才",
    role: "商机敏锐、资源变现与跨界财路",
    luckHint: "机会窗口增多、财路更活，利副业开拓与资源撮合，但切忌盲目冒进。",
  },
  正官: {
    name: "正官",
    short: "官",
    role: "秩序声誉、职级晋升与责任担当",
    luckHint: "适合在规范平台中争取晋升、考证评职称或树立公信力，纪律感带来回报。",
  },
  七杀: {
    name: "七杀",
    short: "杀",
    role: "破局魄力、高压历练与权威突破",
    luckHint: "挑战与机遇并存的跃迁期，把外部压力转为攻坚目标，扛过去往往迈上新台阶。",
  },
  正印: {
    name: "正印",
    short: "印",
    role: "贵人庇护、学识沉淀与内心安稳",
    luckHint: "贵人运与学习吸收力增强，适合进修沉淀、调整身心、稳固后盾与长线布局。",
  },
  偏印: {
    name: "偏印",
    short: "枭",
    role: "冷门洞察、独立思考与深度钻研",
    luckHint: "直觉敏锐、偏爱小众深度领域，适合专研技术或转型蓄力，防过度独处内耗。",
  },
  日元: {
    name: "日元",
    short: "日主",
    role: "命盘核心坐标，代表最本质的自我",
    luckHint: "一切十神生克与岁运起伏皆围绕日元展开。",
  },
};

export const ELEMENT_LIFESTYLE_GUIDES: Record<
  string,
  {
    element: string;
    key: "wood" | "fire" | "earth" | "metal" | "water";
    colors: string;
    direction: string;
    fields: string;
    habit: string;
  }
> = {
  木: {
    element: "木",
    key: "wood",
    colors: "青绿、松柏绿、浅碧色",
    direction: "东方 / 东南",
    fields: "教育出版、设计文创、植物健康、成长型规划",
    habit: "亲近自然绿植、规律晨起与阅读成长，保持舒展与长期主义。",
  },
  火: {
    element: "火",
    key: "fire",
    colors: "朱红、暖橙、绛紫色",
    direction: "南方",
    fields: "互联网传媒、文化传播、餐饮照明、品牌表达",
    habit: "多晒太阳与有氧运动，主动表达连接，借明朗热情驱散迟疑。",
  },
  土: {
    element: "土",
    key: "earth",
    colors: "赭黄、米杏、大地咖",
    direction: "本地中心 / 西南 / 东北",
    fields: "实业沉淀、建筑地产、咨询托管、稳健资产配置",
    habit: "建立稳定作息与清晰复盘习惯，用秩序感与耐心厚积薄发。",
  },
  金: {
    element: "金",
    key: "metal",
    colors: "暖金、月白、浅银灰",
    direction: "西方 / 西北",
    fields: "金融法务、精密工程、硬件科技、组织治理",
    habit: "善做减法与断舍离，重要决策果断立规矩、提升执行边界。",
  },
  水: {
    element: "水",
    key: "water",
    colors: "靛青、海蓝、玄墨色",
    direction: "北方",
    fields: "商贸物流、算法信息、策划咨询、跨界连接",
    habit: "多留独处思考与水边放松时间，以灵活变通化解僵局。",
  },
};

export const GEJU_PLAIN_SUMMARY: Record<string, string> = {
  正官格: "自带秩序感与公信力，重规则、守信用，易在正统平台或管理体系中脱颖而出。",
  七杀格: "魄力与危机应变力出众，越是高难度局面越能激发潜能，适合攻坚与带队破局。",
  正印格: "温和厚道、学习与贵人缘佳，适合以学识、口碑与长期专业壁垒立身。",
  偏印格: "思维独到、悟性极高，擅长从非主流或高壁垒专业中另辟蹊径。",
  正财格: "务实重诺、理财与落地能力稳健，靠持续经营与信誉积累扎实成果。",
  偏财格: "商业敏感度与人际活络度俱佳，善于整合外部资源、把握跨界机遇。",
  食神格: "温润有才气、重生活质感，适合以专业作品、温和影响力实现稳步生财。",
  伤官格: "聪明犀利、突破力极强，不甘平庸，适合用创意、技艺与鲜明个人IP破圈。",
  建禄格: "独立自主、动手实干能力强，不依赖他人，靠自身打拼打开局面。",
  月刃格: "气势刚强、抗压与拼劲十足，目标明确且敢于在竞争中杀出重围。",
  羊刃格: "气势刚强、抗压与拼劲十足，目标明确且敢于在竞争中杀出重围。",
};

export const PILLAR_PALACE_PLAIN: Record<string, string> = {
  年柱: "祖荫根基与早年成长底色（0–16岁）",
  月柱: "父母师长、事业主轴与青年打拼（17–32岁）",
  日柱: "核心自我（日干）与伴侣/内在本质（日支，33–48岁）",
  时柱: "子息晚景、最终归宿与事业成果（49岁后）",
  大运: "当前十年人生主节奏与大环境风向",
  流年: "当前公历年的具体际遇与引动事件",
  流月: "当前节气月的阶段节奏",
  流日: "当日微观气场",
  流时: "当前时辰细微变化",
};

export interface LifeThemeTopic {
  id: string;
  title: string;
  subtitle: string;
  promptBuilder: (ctx: {
    dayMasterText: string;
    verdict: string;
    xiText: string;
    jiText: string;
    luckText: string;
    yearText: string;
    pillarsText: string;
  }) => string;
}

export const BAZI_LIFE_TOPICS: LifeThemeTopic[] = [
  {
    id: "personality",
    title: "性格底色与天赋",
    subtitle: "我的核心优势与盲区是什么？",
    promptBuilder: (c) =>
      `请用通俗清晰且专业的方式解读我的八字原局（${c.pillarsText}，${c.dayMasterText}，${c.verdict}）：我最核心的性格底色、隐藏天赋是什么？平时容易踩哪些性格盲区？`,
  },
  {
    id: "career",
    title: "事业方向与财运",
    subtitle: "适合什么行业赛道与赚钱方式？",
    promptBuilder: (c) =>
      `请结合我的八字原局（${c.pillarsText}，${c.dayMasterText}，${c.verdict}，喜用参考：${c.xiText}）分析事业与财富格局：我更适合体制/大平台还是自由创业？哪些行业方向与求财方式最契合我的命局？`,
  },
  {
    id: "relationship",
    title: "感情婚姻与伴侣",
    subtitle: "日支夫妻宫与亲密关系特质",
    promptBuilder: (c) =>
      `请结合我的八字日柱与夫妻宫（${c.pillarsText}，${c.dayMasterText}）分析感情与伴侣特质：我容易被什么样的伴侣吸引？长期相处中最需要注意哪些沟通与磨合点？`,
  },
  {
    id: "current_year",
    title: "今年运势与策略",
    subtitle: "当下大运与流年如何发力避坑？",
    promptBuilder: (c) =>
      `请结合我的八字原局（${c.pillarsText}，${c.verdict}，喜用：${c.xiText}，忌：${c.jiText}）重点拆解当前「${c.luckText}」叠加「${c.yearText}」：这一年事业、财运、人际各有哪些机会窗口？应该积极进攻还是稳守蓄力？`,
  },
  {
    id: "benefactor",
    title: "贵人助力与破局",
    subtitle: "谁是我的贵人？如何借势？",
    promptBuilder: (c) =>
      `请结合我的八字十神、喜用神（${c.xiText}）与原局神煞（${c.pillarsText}），告诉我生命中最容易在哪些场景遇到贵人助力？遇到卡点时最有效的破局路径是什么？`,
  },
  {
    id: "health",
    title: "五行平衡与调候",
    subtitle: "寒暖燥湿、精力节奏与养生提示",
    promptBuilder: (c) =>
      `请结合我的八字五行力量分布与寒暖调候（${c.pillarsText}，${c.dayMasterText}，${c.verdict}，喜用：${c.xiText}），给出日常作息、情绪调节与身心养护的务实建议。`,
  },
];

export function resolveDayMasterProfile(stem?: string): DayMasterProfile | null {
  if (!stem) return null;
  return DAY_MASTER_PROFILES[stem] ?? null;
}

export function resolveTenGodSimple(raw?: string): TenGodSimpleMeaning | null {
  if (!raw) return null;
  const fullMap: Record<string, string> = {
    比: "比肩",
    劫: "劫财",
    食: "食神",
    伤: "伤官",
    财: "正财",
    才: "偏财",
    官: "正官",
    杀: "七杀",
    印: "正印",
    枭: "偏印",
  };
  const key = fullMap[raw] || raw;
  return TEN_GOD_SIMPLE_MEANINGS[key] ?? null;
}

/** Extract clean five-element names (木/火/土/金/水) from any school's xi/ji arrays. */
export function extractElementsFromTokens(tokens: string[]): string[] {
  const out: string[] = [];
  const stemToEl: Record<string, string> = {
    甲: "木", 乙: "木", 丙: "火", 丁: "火", 戊: "土", 己: "土", 庚: "金", 辛: "金", 壬: "水", 癸: "水",
    木: "木", 火: "火", 土: "土", 金: "金", 水: "水",
  };
  for (const tok of tokens || []) {
    if (!tok) continue;
    for (const ch of String(tok)) {
      const el = stemToEl[ch];
      if (el && !out.includes(el)) out.push(el);
    }
  }
  return out;
}
