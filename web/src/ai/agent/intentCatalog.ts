import type { AgentPlanResponse, RecommendedTechnique } from "./types";

export const ELECTION_PATTERNS = [
  /择日|择吉|选日子|选个日子|哪天好|哪天适合|好日子|黄道吉日|吉日|吉时|搬家|乔迁|入宅|签约|签合同|开业|开张|开市|动土|破土|领证|嫁娶|订婚|结婚日期|动工|安床|黄历|老黄历|通书/,
];

export const EXPLICIT_DIVINATION_PATTERNS = [
  /奇门|遁甲|六爻|周易起卦|大六壬|六壬|太乙神数|金口诀|小六壬|起一卦|起卦|占一卦|算一卦|卜一卦|起课|占卜|摇卦/,
];

export const DIVINATION_PATTERNS = [
  /奇门|遁甲|六爻|周易起卦|大六壬|六壬|太乙神数|金口诀|小六壬|占一卦|起一卦|算一卦|卜一卦|起卦|起课|占卜|摇卦|占事|占问|找东西|失物|往哪找|寻物|寻人|走失|能成吗|成不成|能不能成|会不会成功|吉凶如何|打官司|诉讼/,
];

export const CLASSICAL_STUDY_PATTERNS = [
  /《[^》]+》/,
  /滴天髓|渊海子平|三命通会|千里命稿|子平真诠|穷通宝鉴|紫微斗数全书|梅花易数|御定奇门|黄帝内经|怎么理解|什么意思|是什么意思|何解|原理是什么|口诀怎么看|口诀|典籍|古籍|原典|神煞是什么|空亡是什么|四化是什么|原理/,
];

export const PERSONAL_FORTUNE_PATTERNS = [
  /我的|我今年|我明年|我去年|帮我看看|给我看看|看我|我和|自身|我适合|我近期/,
];

export const COMPREHENSIVE_PATTERNS = [
  /全面看|全面分析|全面解读|全面评估|全面了解|整体命盘|全景|综合分析|综合评估|综合看看|综合命盘|性格天赋|一生格局|本命总览|看看命盘|总体运势|全盘/,
];

export const ANNUAL_LUCK_PATTERNS = [
  /流年|流月|大运|大限|岁运|今年|明年|去年|本年|下半年|上半年|近期运势|最近运势|运势|运程|本命年|犯太岁|太岁|小限|返照|太阳返照|转机|20[2-3][0-9]/,
];

export const RELATIONSHIP_PATTERNS = [
  /感情|桃花|姻缘|缘分|恋爱|恋情|婚姻|婚恋|合盘|合婚|比较盘|组合盘|配对|正缘|伴侣|对象|另一半|配偶|前任|暧昧|复合|脱单|夫妻|女友|男友|老公|老婆|爱人|暗恋|婚期/,
];

export const PARTNER_EXPLICIT_PATTERNS = [
  /合盘|合婚|比较盘|组合盘|配对|伴侣|对象|另一半|配偶|前任|暧昧|复合|女友|男友|老公|老婆|爱人|对方|两个人|我们俩|彼此|Ta|TA|他|她/,
];

export const CAREER_WEALTH_PATTERNS = [
  /事业|工作|跳槽|辞职|离职|转行|转型|升职|加薪|求职|职业|行业|创业|副业|财运|赚钱|求财|偏财|正财|财富|投资|理财|合伙|发财|考公|考研|仕途|职场|业务|官禄|财帛/,
];

export const ELECTION_TECHNIQUES: RecommendedTechnique[] = [
  { key: "huangli", label: "老黄历日课", reason: "扫描未来窗口每日建除、宜忌与冲煞避讳", priority: 1 },
  { key: "tongshu", label: "通书择日", reason: "核对传统董公与三元通书吉神凶煞", priority: 2 },
  { key: "election", label: "天星择日", reason: "筛选月亮与主星状态更稳妥的吉时窗口", priority: 2 },
];

export const DIVINATION_VARIANTS: Record<"qimen" | "liuyao" | "liureng", Omit<AgentPlanResponse, "source">> = {
  liuyao: {
    intent: "divination",
    intentLabel: "即时起课占事",
    serviceMode: "instant_divination",
    recommendedTechniques: [
      { key: "liuyao", label: "周易六爻", reason: "取世应、动变与六亲用神直断事态走势", priority: 1 },
      { key: "qimen", label: "奇门遁甲", reason: "辅助参照时家奇门宫位格局与方位", priority: 2 },
    ],
    needsSelfBirth: false,
    needsPartnerBirth: false,
    needsInstantCase: true,
    primaryStageKind: "guazhan",
    followupHints: [
      "用神旺衰与关键动爻分别提示了什么？",
      "大约在什么日期前后会有明确结果？",
    ],
  },
  liureng: {
    intent: "divination",
    intentLabel: "即时起课占事",
    serviceMode: "instant_divination",
    recommendedTechniques: [
      { key: "liureng", label: "大六壬", reason: "凭天地盘、四课三传与天将理清来龙去脉", priority: 1 },
      { key: "qimen", label: "奇门遁甲", reason: "交叉参照奇门八门格局与空间吉凶", priority: 2 },
    ],
    needsSelfBirth: false,
    needsPartnerBirth: false,
    needsInstantCase: true,
    primaryStageKind: "liureng-gods",
    followupHints: [
      "初传、中传、末传分别代表什么阶段变化？",
      "贵人与日干关系对合作双方有何提示？",
    ],
  },
  qimen: {
    intent: "divination",
    intentLabel: "即时起课占事",
    serviceMode: "instant_divination",
    recommendedTechniques: [
      { key: "qimen", label: "奇门遁甲", reason: "以九宫八门九星直断当下事体成败与方位", priority: 1 },
      { key: "liuyao", label: "周易六爻", reason: "取世应动爻与用神旺衰交叉印证吉凶", priority: 2 },
      { key: "liureng", label: "大六壬", reason: "以四课三传梳理事件推进脉络与应期", priority: 3 },
    ],
    needsSelfBirth: false,
    needsPartnerBirth: false,
    needsInstantCase: true,
    primaryStageKind: "qimen",
    followupHints: [
      "这件事最可能的应期与推进节点是什么时候？",
      "如果想促成结果，方位与沟通策略该注意什么？",
    ],
  },
};

export const NATAL_COMPREHENSIVE_TECHNIQUES: RecommendedTechnique[] = [
  { key: "natal", label: "西洋占星", reason: "对照本命太阳月亮上升与行星相位", priority: 1 },
  { key: "bazi", label: "四柱八字", reason: "定五行强弱、十神结构与格局气象", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "细看命身十二宫主星庙旺与四化", priority: 1 },
  { key: "qizheng", label: "七政四余", reason: "参看命宫宿度、七政星曜与恩用仇难", priority: 2 },
  { key: "vedic", label: "印度占星", reason: "结合恒星黄道、月亮星宿与达夏运限", priority: 2 },
  { key: "dayun", label: "大运流年", reason: "串联十年大运节奏与当前运限", priority: 3 },
];

export const ANNUAL_LUCK_TECHNIQUES: RecommendedTechnique[] = [
  { key: "bazi", label: "四柱八字", reason: "定事业财官格局与日主喜忌", priority: 1 },
  { key: "dayun", label: "大运流年", reason: "看本年岁运干支冲合与引动节点", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "核对命宫、官禄宫与夫妻宫三方四正星曜", priority: 2 },
  { key: "sihua", label: "生年与流年四化", reason: "定位化禄化忌落宫与年度转折", priority: 2 },
  { key: "profection", label: "古典小限法", reason: "交叉验证年度主星与激活领域", priority: 3 },
  { key: "solarreturn", label: "太阳返照", reason: "查看生日起一整年的年度运势盘", priority: 3 },
];

export const CAREER_WEALTH_TECHNIQUES: RecommendedTechnique[] = [
  { key: "bazi", label: "四柱八字", reason: "辨别正财偏财、食伤生财与官杀气象", priority: 1 },
  { key: "dayun", label: "大运流年", reason: "判断近期跳槽、创业或晋升的运限窗口", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "核对官禄宫与财帛宫三方四正星曜", priority: 2 },
  { key: "natal", label: "西洋占星", reason: "查看二宫、十宫主星与木星土星配置", priority: 2 },
  { key: "aspects", label: "相位格局", reason: "评估职场合作与资金流动的行星张力", priority: 3 },
];

export const RELATIONSHIP_PAIR_TECHNIQUES: RecommendedTechnique[] = [
  { key: "relative", label: "双人合盘", reason: "叠加双方比较盘与组合盘核对感情契合度", priority: 1 },
  { key: "bazi", label: "四柱八字", reason: "核对双方日柱干支合化与五行互补", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "互看夫妻宫、福德宫四化飞入引动", priority: 2 },
  { key: "sihua", label: "生年与流年四化", reason: "识别双方互动中的化禄助力与化忌磨合", priority: 2 },
  { key: "aspects", label: "相位格局", reason: "解析比较盘日月金火的相位吸引与张力", priority: 3 },
];

export const RELATIONSHIP_SINGLE_TECHNIQUES: RecommendedTechnique[] = [
  { key: "bazi", label: "四柱八字", reason: "观察配偶星强弱、日支夫妻宫与桃花引动", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "聚焦夫妻宫主星与红鸾天喜星曜组合", priority: 1 },
  { key: "sihua", label: "生年与流年四化", reason: "看流年四化对夫妻宫与交友宫的牵引", priority: 2 },
  { key: "aspects", label: "相位格局", reason: "核对金星月亮与七宫主星相位", priority: 2 },
  { key: "natal", label: "西洋占星", reason: "补充本命亲密关系模式与七宫状态", priority: 3 },
];

export const RELATIONSHIP_MISSING_PARTNER_TECHNIQUES: RecommendedTechnique[] = [
  { key: "bazi", label: "四柱八字", reason: "先看你的配偶宫与感情运势基础", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "核对夫妻宫星曜与感情互动倾向", priority: 1 },
  { key: "sihua", label: "生年与流年四化", reason: "定位当前感情运的化禄与化忌焦点", priority: 2 },
  { key: "aspects", label: "相位格局", reason: "查看金星月亮与七宫的星象互动", priority: 2 },
  { key: "natal", label: "西洋占星", reason: "补充本命亲密关系风格", priority: 3 },
];

export const GENERAL_GUIDANCE_SELF_TECHNIQUES: RecommendedTechnique[] = [
  { key: "natal", label: "西洋占星", reason: "对照本命太阳月亮上升与行星配置", priority: 1 },
  { key: "bazi", label: "四柱八字", reason: "快速建立格局与喜忌基准", priority: 1 },
  { key: "ziwei", label: "紫微斗数", reason: "对照十二宫星曜与近期运限", priority: 2 },
  { key: "qizheng", label: "七政四余", reason: "补充古典星命宿度与恩用仇难视角", priority: 2 },
  { key: "vedic", label: "印度占星", reason: "补充恒星上升、月亮星宿与大运参考", priority: 3 },
];
