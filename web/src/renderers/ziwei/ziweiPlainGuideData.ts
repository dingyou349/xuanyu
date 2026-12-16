/** 小白高频生活议题宫位速查（6 项） */
export const HIGH_FREQ_PLAIN_PALACES: {
  id: string;
  topic: string;
  shortTitle: string;
  palaceNames: string[];
}[] = [
  { id: "life", topic: "性格", shortTitle: "命宫", palaceNames: ["命宫"] },
  { id: "career", topic: "事业", shortTitle: "官禄", palaceNames: ["官禄宫", "事业宫"] },
  { id: "wealth", topic: "财富", shortTitle: "财帛", palaceNames: ["财帛宫"] },
  { id: "love", topic: "感情", shortTitle: "夫妻", palaceNames: ["夫妻宫"] },
  { id: "mind", topic: "心态", shortTitle: "福德", palaceNames: ["福德宫"] },
  { id: "travel", topic: "外出", shortTitle: "迁移", palaceNames: ["迁移宫"] },
];

/** 1 分钟看懂紫微术语小词典（6 条） */
export const ZIWEI_MINI_GLOSSARY: { term: string; short: string; detail: string }[] = [
  {
    term: "十四主星",
    short: "性格与做事底色",
    detail: "紫微、天机、太阳等 14 颗主星像十二宫里的主角，决定你在该领域的核心风格与天赋路径。",
  },
  {
    term: "庙旺平陷",
    short: "星曜发挥顺畅度",
    detail: "「庙/旺」像主角在主场如鱼得水、易显优势；「平/陷」表示更需要后天历练或借外力配合，并非绝对好坏。",
  },
  {
    term: "生年四化",
    short: "禄权科忌四大重心",
    detail: "化禄主机会顺流，化权主掌控突破，化科主口碑贵人，化忌主执念功课——看清它们落在哪四宫，就抓住全盘脉络。",
  },
  {
    term: "三方四正",
    short: "一宫联动看全局",
    detail: "看任何一宫不能孤立看，需把本宫、对宫及左右三合宫连起来（盘面高亮连线），代表外在助力与牵动关系。",
  },
  {
    term: "身宫与大限",
    short: "后天重心与十年节奏",
    detail: "身宫代表约 30 岁后的后天精力落点；大限是每十年切换一次的人生主舞台，流年则是具体某一年的聚焦议题。",
  },
  {
    term: "空宫借星",
    short: "无主星则借对宫",
    detail: "若某宫没有十四主星（空宫），说明该领域弹性大、易受环境影响，实务上会借正对面「对宫」主星力量来综合参看。",
  },
];

/** 十二宫白话人事语义词典（面向零基础用户） */
export const PALACE_PLAIN_GUIDE: Record<
  string,
  { domain: string; focus: string; questionHint: string }
> = {
  命宫: {
    domain: "核心性格与人生底色",
    focus: "反映你的行事风格、天赋潜能、抗压方式与第一印象，是全盘枢纽。",
    questionHint: "适合看个人定位、核心优势与性格盲区",
  },
  兄弟宫: {
    domain: "平辈人际与现金流周转",
    focus: "除手足缘分外，现代也主亲密好友、合作伙伴关系及日常流动资金。",
    questionHint: "适合看合伙默契、同辈助力与资金缓冲",
  },
  夫妻宫: {
    domain: "情感关系与亲密互动",
    focus: "体现你对伴侣的期待、恋爱相处模式、婚姻稳定度及合作契约缘。",
    questionHint: "适合看择偶偏好、感情磨合与长期关系",
  },
  子女宫: {
    domain: "创作产出、团队下属与亲子",
    focus: "主子女缘分、晚辈/下属管理、个人作品产出及投资副业的活力。",
    questionHint: "适合看带队能力、副业创意与亲子互动",
  },
  财帛宫: {
    domain: "赚钱方式与消费理财观",
    focus: "看你的主业变现能力、资金周转风格及风险偏好（偏向进财渠道）。",
    questionHint: "适合看生财路径、理财节奏与开销习惯",
  },
  疾厄宫: {
    domain: "身心体质与潜意识压力",
    focus: "反映精力恢复能力、容易疲劳的部位，以及高压环境下的情绪反应。",
    questionHint: "适合看作息保养、情绪减压与耐力管理",
  },
  迁移宫: {
    domain: "外出发展、社交格局与机遇",
    focus: "代表你在陌生环境、异地发展、公众形象及外出奔波时的贵人运。",
    questionHint: "适合看异地求职、出差迁移与外部口碑",
  },
  交友宫: {
    domain: "圈层人脉与客户大众缘",
    focus: "又称仆役宫，现代对应客户群体、同事社交圈、粉丝与外部资源网络。",
    questionHint: "适合看拓展人脉、团队协作与避坑识人",
  },
  奴仆宫: {
    domain: "圈层人脉与客户大众缘",
    focus: "对应客户群体、同事社交圈、粉丝与外部资源网络。",
    questionHint: "适合看拓展人脉、团队协作与避坑识人",
  },
  官禄宫: {
    domain: "事业舞台、职业路径与成就",
    focus: "又称事业宫，呈现你的工作状态、专业壁垒、晋升节奏与擅长赛道。",
    questionHint: "适合看行业选择、升迁时机与创业可行性",
  },
  事业宫: {
    domain: "事业舞台、职业路径与成就",
    focus: "呈现你的工作状态、专业壁垒、晋升节奏与擅长赛道。",
    questionHint: "适合看行业选择、升迁时机与创业可行性",
  },
  田宅宫: {
    domain: "家庭根基、资产沉淀与居所",
    focus: "主不动产、家庭氛围、财富真正能存下来的「财库」以及工作环境。",
    questionHint: "适合看置业安家、长期蓄财与家庭支持",
  },
  福德宫: {
    domain: "精神世界、幸福感与来财源头",
    focus: "代表内心松弛度、兴趣审美、情绪底盘，也是财帛宫对宫（心态定格局）。",
    questionHint: "适合看内在自洽、抗焦虑能力与精神滋养",
  },
  父母宫: {
    domain: "长辈贵人、权威上司与文书契约",
    focus: "主与父母、导师、上司的互动关系，也涉及考学、资质证照与契约合规。",
    questionHint: "适合看向上管理、贵人提携与考证签约",
  },
};

/** 十四主星白话关键词 */
export const MAIN_STAR_ARCHETYPE: Record<string, { keyword: string; plain: string }> = {
  紫微: { keyword: "统筹领导", plain: "自带主见与大局观，重体面、善整合资源，适合掌舵或成为团队核心。" },
  天机: { keyword: "策划变通", plain: "思维敏捷、点子多、善分析拆解，适合咨询、研发与策略型赛道，忌思虑过重。" },
  太阳: { keyword: "热忱担当", plain: "坦荡外放、乐于照拂他人，擅长表达与公众事务，注意劳逸结合别过度操心。" },
  武曲: { keyword: "务实执行", plain: "目标感强、讲效率、重结果与财务纪律，抗压耐打，但沟通上宜多添柔润。" },
  天同: { keyword: "温和享福", plain: "脾气好、有同理心与生活情趣，遇事懂得缓冲，给足清晰目标后爆发力更稳。" },
  廉贞: { keyword: "审美锋芒", plain: "感受力敏锐、讲原则、公关与审美俱佳，爱憎分明，擅长在复杂人际中开局。" },
  天府: { keyword: "稳健守成", plain: "包容大气、重安全感与资产沉淀，擅长统筹守业与风险控制，自带稳重气场。" },
  太阴: { keyword: "细腻蓄势", plain: "内敛温柔、审美与理财直觉佳，做事讲究质感与长远规划，适合深耕细作。" },
  贪狼: { keyword: "多才社交", plain: "好奇心旺、人脉活络、学习跨界快，富有表现欲与商业嗅觉，聚焦主线更出彩。" },
  巨门: { keyword: "洞察思辨", plain: "观察入微、口才与研究力突出，擅长发现漏洞和讲清逻辑，善用表达即是优势。" },
  天相: { keyword: "协调稳重", plain: "讲公平、重形象、善居中协调与把控细节，是最可靠的幕僚与执行管理者。" },
  天梁: { keyword: "庇荫清正", plain: "成熟稳重、有原则与侠义心，遇难常能逢凶化吉，擅长顾问、教育与风控。" },
  七杀: { keyword: "果敢破局", plain: "行动力凌厉、不惧硬仗、独立担当，适合开荒攻坚与变革，学会留白更持久。" },
  破军: { keyword: "革新开创", plain: "敢破敢立、厌倦墨守成规，天生适合从 0 到 1 创新转型，大破之后需重收尾。" },
};

/** 生年四化白话释义 */
export const SIHUA_PLAIN_DESC: Record<string, { title: string; tone: string; hint: string }> = {
  禄: {
    title: "化禄 · 机会与顺流",
    tone: "顺遂增益",
    hint: "自带资源、好感与机会入口，投入此处往往事半功倍。",
  },
  权: {
    title: "化权 · 掌控与突破",
    tone: "主动发力",
    hint: "意志强、有话语权与行动力，适合在此领域主动争先。",
  },
  科: {
    title: "化科 · 贵人与口碑",
    tone: "化解助力",
    hint: "利学习考试、名声传播与贵人解围，遇波折也能温和缓冲。",
  },
  忌: {
    title: "化忌 · 执念与功课",
    tone: "重点修炼",
    hint: "最在意、最易反复琢磨的焦点，守好边界、慢下来反而能炼成真本事。",
  },
};

export interface PlainAskTopic {
  id: string;
  title: string;
  tag: string;
  desc: string;
  prompt: (ctx: { palaceName: string; ganzi: string; luckSummary: string }) => string;
}

export const ZIWEI_PLAIN_ASK_TOPICS: PlainAskTopic[] = [
  {
    id: "career",
    title: "事业定位与晋升路径",
    tag: "官禄 × 命宫",
    desc: "结合命宫、官禄宫与四化，分析最适合你的职业形态、核心壁垒与突破方向。",
    prompt: ({ luckSummary }) =>
      `请用清晰晓畅的语言，结合我的紫微命盘（命宫、官禄宫、三方四正及生年四化${luckSummary}），分析我最适合的事业方向、核心竞争优势、职场贵人方式以及近期行动建议。`,
  },
  {
    id: "wealth",
    title: "财富格局与存钱秘诀",
    tag: "财帛 × 田宅",
    desc: "拆解主业生财方式、理财风格以及田宅财库的守财建议。",
    prompt: ({ luckSummary }) =>
      `请结合我的紫微财帛宫、田宅宫、福德宫及禄忌落宫${luckSummary}，清晰讲明我的赚钱优势、容易破耗的盲点，以及更稳妥的储蓄和财富增长策略。`,
  },
  {
    id: "relationship",
    title: "感情婚姻与亲密相处",
    tag: "夫妻 × 福德",
    desc: "看清伴侣特质偏好、亲密关系里的默契点与沟通磨合建议。",
    prompt: ({ luckSummary }) =>
      `请结合我的紫微夫妻宫、福德宫及命宫三方${luckSummary}，用温和客观的语言解析我的感情相处模式、理想伴侣特质以及维系长期关系的实用建议。`,
  },
  {
    id: "annual",
    title: "今年运势机会与避坑",
    tag: "大限 × 流年",
    desc: "梳理当前大限与流年的重点领域，明确该抓的机会与该稳住的节奏。",
    prompt: ({ luckSummary }) =>
      `请结合我当前的大限与流年叠宫四化${luckSummary}，帮我梳理今年最值得发力的 2 个机会点，以及最需要注意避坑或保守处理的 2 个方面。`,
  },
  {
    id: "palace_focus",
    title: "深度解读当前选中宫位",
    tag: "聚焦本宫",
    desc: "针对你此刻在盘面上点选的宫位与三方四正，给出一份完整拆解。",
    prompt: ({ palaceName, ganzi, luckSummary }) =>
      `我现在在紫微盘面上聚焦【${palaceName}（${ganzi}）】${luckSummary}，请结合该宫星曜庙旺、三方四正会照与宫干四化，为我做一份深入浅出的详细解读。`,
  },
  {
    id: "wellbeing",
    title: "身心调节与内在滋养",
    tag: "疾厄 × 福德",
    desc: "识别高压下的情绪与体质信号，找到最适合你的充电与平衡方式。",
    prompt: () =>
      `请结合我的紫微疾厄宫与福德宫星曜组合，清晰分析我的压力来源、身心容易耗损的信号，以及最适合我的日常减压和精神滋养方式。`,
  },
];
