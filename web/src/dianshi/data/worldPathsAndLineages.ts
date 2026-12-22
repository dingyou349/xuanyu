/**
 * 面向普通读者的五大进阶读书路线 + 五维合参与三式技法源流演进谱系。
 */
import type { DianShiReadingPath, TechniqueLineage } from "./worldTimelineData";

export const DIANSHI_READING_PATHS: readonly DianShiReadingPath[] = [
  {
    id: "path-bazi",
    title: "四柱八字 · 从入门到精研 4 部曲",
    subtitle: "先立格局骨架，再悟寒暖调候，最后通览全局气势与古今百科",
    tradition: "bazi",
    audience: "适合想系统看懂八字排盘的新手与进阶读者",
    estimatedTime: "4 阶段 · 循序精读",
    techniqueKind: "bazi",
    steps: [
      {
        canonId: "canon-yuanhai-ziping",
        stageLabel: "第 1 步 · 立基",
        whyRead: "认识日主、十神、月令提纲与基础歌赋，建立四柱全景图。",
      },
      {
        canonId: "canon-ziping-zhenquan",
        stageLabel: "第 2 步 · 定格",
        whyRead: "掌握最干净严谨的月令格局成败与顺用/逆用逻辑，摆脱杂乱神煞。",
      },
      {
        canonId: "canon-qiongtong-baojian",
        stageLabel: "第 3 步 · 调候",
        whyRead: "对照自身日主与出生月份，体会寒暖燥湿对命局层次的关键影响。",
      },
      {
        canonId: "canon-ditiansui",
        stageLabel: "第 4 步 · 通神",
        whyRead: "以 500 余实案跳出僵化格局，把握全局五行气势与动态中和。",
      },
    ],
  },
  {
    id: "path-western",
    title: "西洋占星 · 两千年古典到心理 4 部曲",
    subtitle: "贯通希腊化原理、古典实操、文艺复兴卜卦与现代荣格心理视角",
    tradition: "western",
    audience: "适合想摆脱碎片星座运势、建立正统占星思维的读者",
    estimatedTime: "4 阶段 · 古今对读",
    techniqueKind: "astrology",
    steps: [
      {
        canonId: "canon-tetrabiblos",
        stageLabel: "第 1 步 · 原理",
        whyRead: "看懂回归黄道、行星四性与庙旺体系为何如此设计。",
      },
      {
        canonId: "canon-anthologies",
        stageLabel: "第 2 步 · 推运",
        whyRead: "掌握小限法、黄道释放与福点等古典时间主星实战心法。",
      },
      {
        canonId: "canon-christian-astrology",
        stageLabel: "第 3 步 · 断事",
        whyRead: "学习莉莉精准清晰的卜卦占星（Horary）事件判断准则。",
      },
      {
        canonId: "canon-astrology-personality",
        stageLabel: "第 4 步 · 觉察",
        whyRead: "融合现代人本与深度心理学，把星盘化作自我成长的镜子。",
      },
    ],
  },
  {
    id: "path-silkroad-qizheng",
    title: "丝路星命 · 七政四余东西合流 4 部曲",
    subtitle: "沿着丝绸之路，亲眼见证中华星官如何吸收印度/波斯天学化出七政四余",
    tradition: "qizheng",
    audience: "适合对天文实星、东西方文明交流史与七政四余感兴趣的读者",
    estimatedTime: "4 阶段 · 文明溯源",
    techniqueKind: "qizhengkin",
    steps: [
      {
        canonId: "canon-ganshi-xingjing",
        stageLabel: "第 1 步 · 本土星官",
        whyRead: "认识二十八宿与中华观象授时的原始星空坐标。",
      },
      {
        canonId: "canon-kaiyuan-zhanjing",
        stageLabel: "第 2 步 · 盛唐合流",
        whyRead: "从印度裔太史监编纂的官书与《九执历》看见中印天学交汇。",
      },
      {
        canonId: "canon-suyao-jing",
        stageLabel: "第 3 步 · 宿曜东传",
        whyRead: "理解黄道十二宫与七曜星期如何借丝路佛经落地长安。",
      },
      {
        canonId: "canon-guolao-xingzong",
        stageLabel: "第 4 步 · 七政大成",
        whyRead: "进入《张果星宗》十一曜化曜与宿度实盘断法。",
      },
    ],
  },
  {
    id: "path-ziwei-vedic",
    title: "紫微 × 印度占星 · 东西方星曜宫位对照",
    subtitle: "把中华虚星紫微斗数与印度恒星吠陀占星并置对读，体会殊途同归的宫位智慧",
    tradition: "ziwei",
    audience: "适合熟悉紫微或印占，想横向打通五维合参视角的研习者",
    estimatedTime: "3 阶段 · 跨文明互参",
    techniqueKind: "ziwei",
    steps: [
      {
        canonId: "canon-ziwei-quanshu",
        stageLabel: "东 · 紫微虚星",
        whyRead: "掌握十四主星画像、三方四正联动与四化引动机制。",
      },
      {
        canonId: "canon-bphs",
        stageLabel: "印 · 吠陀根经",
        whyRead: "认识恒星黄道、九曜相位、D9 分盘与 120 年大运节律。",
      },
      {
        canonId: "canon-brihat-jataka",
        stageLabel: "合 · 格局精粹",
        whyRead: "对比印占瑜伽格局与紫微星系格局的相似与互补之处。",
      },
    ],
  },
  {
    id: "path-shushu",
    title: "占卜三式与堪舆 · 实战入门精选",
    subtitle: "覆盖日常起卦、时空决策、环境堪舆与通书择吉四大实用门类",
    tradition: "shushu",
    audience: "适合对六爻、奇门、大六壬、风水与择日感兴趣的实用派读者",
    estimatedTime: "4 阶段 · 实用精选",
    techniqueKind: "liuyao",
    steps: [
      {
        canonId: "canon-zengshan-buyi",
        stageLabel: "六爻 · 断事入门",
        whyRead: "去芜存菁的纳甲六爻实战教材，最容易上手验证。",
      },
      {
        canonId: "canon-qimen-tongzong",
        stageLabel: "奇门 · 时空筹策",
        whyRead: "理解九宫八门九星动态时空建模，把握方位与时机。",
      },
      {
        canonId: "canon-zangshu",
        stageLabel: "堪舆 · 藏风得水",
        whyRead: "短小精悍的风水祖经，看懂中国传统山水与人居哲学。",
      },
      {
        canonId: "canon-xieji-bianfang",
        stageLabel: "择吉 · 理性通书",
        whyRead: "清官修择吉总典，彻底辨明老黄历神煞与宜忌来源。",
      },
    ],
  },
];

export const TECHNIQUE_LINEAGES: readonly TechniqueLineage[] = [
  {
    id: "lineage-astrology",
    name: "西洋占星",
    tradition: "western",
    techniqueKind: "astrology",
    chartMenu: "astrochart",
    originTag: "两河 → 希腊化 → 阿拉伯 → 现代",
    oneLiner: "以回归黄道十二宫与实测行星相位为核心，兼备古典时间主星推运与现代深度心理剖析。",
    nodes: [
      { era: "约前 5 世纪", label: "巴比伦十二宫", detail: "黄道十二等分与最早出生星盘泥板" },
      { era: "2 世纪", label: "托勒密《四书》& 瓦伦斯", detail: "回归黄道、庙旺、小限与黄道释放定型", canonId: "canon-tetrabiblos", worldMasterId: "master-ptolemy" },
      { era: "9 世纪", label: "巴格达阿拉伯黄金时代", detail: "阿布·马沙尔融汇木土大合与阿拉伯点", canonId: "canon-great-introduction", worldMasterId: "master-abumashar" },
      { era: "17 世纪", label: "威廉·莉莉卜卦大成", detail: "文艺复兴卜卦占星与主限法巅峰", canonId: "canon-christian-astrology", worldMasterId: "master-lilly" },
      { era: "20 世纪至今", label: "心理占星 × 古典复兴", detail: "鲁伊尔/格林心理转向与后见计划原典重译", canonId: "canon-astrology-personality", worldMasterId: "master-schmidt" },
    ],
  },
  {
    id: "lineage-bazi",
    name: "四柱八字",
    tradition: "bazi",
    techniqueKind: "bazi",
    chartMenu: "bazi",
    originTag: "干支历法 → 唐代三柱 → 宋明清子平",
    oneLiner: "将出生年月日时化作八个干支符号，以日主为核心观五行流通、月令格局与寒暖调候。",
    nodes: [
      { era: "唐代", label: "李虚中三柱禄命", detail: "以年月日干支纳音开启个人命理先声", canonId: "canon-li-xuzhong", xuanshiFigureSlug: "fig-li-xuzhong" },
      { era: "北宋", label: "徐子平《渊海子平》", detail: "加时柱成四柱，改以日主十神为核心", canonId: "canon-yuanhai-ziping", xuanshiFigureSlug: "fig-xu-ziping" },
      { era: "明代", label: "万民英《三命通会》", detail: "囊括古法纳音与子平格局的百科总汇", canonId: "canon-sanming-tonghui", xuanshiFigureSlug: "fig-万民英" },
      { era: "清代", label: "《真诠》《穷通》《滴天髓》", detail: "格局、调候、气势三足鼎立达到巅峰", canonId: "canon-ditiansui", xuanshiFigureSlug: "fig-liu-bowen" },
    ],
  },
  {
    id: "lineage-ziwei",
    name: "紫微斗数",
    tradition: "ziwei",
    techniqueKind: "ziwei",
    chartMenu: "ziwei",
    originTag: "星官信仰 → 十八飞星 → 明代斗数",
    oneLiner: "脱离天文实星而纯以生辰起盘，用十四主星与禄权科忌四化勾勒极细腻的人事十二宫。",
    nodes: [
      { era: "先秦两汉", label: "紫微垣星官信仰", detail: "北极帝星与北斗南斗主司人间禄命文化底色", canonId: "canon-ganshi-xingjing" },
      { era: "宋元", label: "陈抟传说与十八飞星", detail: "道家星象与禄命宫度逐步脱离实星观测", xuanshiFigureSlug: "fig-chen-tuan" },
      { era: "明代", label: "《紫微斗数全书》定型", detail: "十四主星、三方四正与四化飞星系统成书", canonId: "canon-ziwei-quanshu" },
      { era: "近现代", label: "三合、飞星与钦天四化", detail: "形成注重星情组合与飞宫触发的多流派互参" },
    ],
  },
  {
    id: "lineage-qizheng",
    name: "七政四余",
    tradition: "qizheng",
    techniqueKind: "qizhengkin",
    chartMenu: "guolao",
    originTag: "中华二十八宿 × 丝路印度波斯星学",
    oneLiner: "丝绸之路文明融合的活化石：实测日月五星加罗计孛气四余，落入十二宫与二十八宿度精断。",
    nodes: [
      { era: "战国", label: "《甘石星经》星官宿度", detail: "奠定二十八宿坐度与五星观象坐标", canonId: "canon-ganshi-xingjing" },
      { era: "盛唐", label: "《开元占经》与《宿曜经》", detail: "印度九曜、黄道十二宫经丝路汇入长安", canonId: "canon-suyao-jing", worldMasterId: "master-gautama" },
      { era: "唐末宋元", label: "琴堂五星与十一曜成型", detail: "本土增补紫气、月孛，与干支化曜深度融合", xuanshiFigureSlug: "fig-yixing" },
      { era: "明代", label: "《张果星宗》&《星学大成》", detail: "恩用仇难、洞微大限与星命格局彻底定型", canonId: "canon-guolao-xingzong", xuanshiFigureSlug: "fig-zhangguo" },
    ],
  },
  {
    id: "lineage-vedic",
    name: "印度占星",
    tradition: "vedic",
    techniqueKind: "vedic",
    chartMenu: "vedic",
    originTag: "吠陀月宿 × 希腊黄道 → 经典 Jyotish",
    oneLiner: "采用恒星黄道岁差校正，以二十七宿月亮坐标、十六分盘与 120 年大运著称的「光明之学」。",
    nodes: [
      { era: "前 1400–500", label: "《吠陀支星占》月宿体系", detail: "为祭祀授时确立二十七宿（Nakshatra）周期" },
      { era: "2–3 世纪", label: "《耶婆那星占》印希交汇", detail: "引入希腊黄道十二宫与本命星盘概念", canonId: "canon-yavanajataka" },
      { era: "6 世纪", label: "伐罗诃密希罗《大占星书》", detail: "笈多盛世完成经典星占格局凝练", canonId: "canon-brihat-jataka", worldMasterId: "master-varahamihira" },
      { era: "7–8 世纪", label: "《帕拉沙拉小时经（BPHS）》", detail: "确立 16 分盘、Shadbala 与维姆肖塔里大运", canonId: "canon-bphs", worldMasterId: "master-parashara" },
    ],
  },
  {
    id: "lineage-shushu",
    name: "六爻 · 三式 · 堪舆",
    tradition: "shushu",
    techniqueKind: "liuyao",
    chartMenu: "liuyao",
    originTag: "周易象数 → 汉代式盘纳甲 → 明清实战",
    oneLiner: "针对即时起卦问事、时空方位谋划与人居环境布局的中华实战术数总脉。",
    nodes: [
      { era: "西汉", label: "京房《京氏易传》与式盘", detail: "八宫纳甲世应问世，六壬/太乙式盘考古已见雏形", canonId: "canon-jingshi-yizhuan", xuanshiFigureSlug: "fig-jing-fang" },
      { era: "东晋", label: "郭璞《葬书》立风水之名", detail: "提出乘生气、藏风得水，开启堪舆总脉", canonId: "canon-zangshu", xuanshiFigureSlug: "fig-guopu" },
      { era: "北宋", label: "邵雍《皇极经世》与景祐三式", detail: "象数哲学与官修奇门/六壬/太乙齐头并进", canonId: "canon-huangji-jingshi", xuanshiFigureSlug: "fig-shao-yong" },
      { era: "明清", label: "《增删卜易》《奇门》《协纪》", detail: "去芜存菁形成现代实战六爻、三式与通书标准", canonId: "canon-zengshan-buyi" },
    ],
  },
];
