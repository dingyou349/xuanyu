import type { ModuleDefinition } from "./types";

/**
 * 领域/子簇的**展示层**分组。
 *
 * 契约（E5 收敛，见 docs/parity/2026-10-23-e5-subtabs-help-ia.md）：
 *   - kinds 只用于「按簇列出技法」的视图与计数，不产生任何导航动作；
 *   - 导航与排盘的唯一入口是 design/techniqueMenu.ts 的 27 条菜单（经
 *     design/workbench.ts 解析成 kind），移动端 kind 直选页最终也调用同一个
 *     App.tsx 的 autoStartTechnique，不存在第二套跳转；
 *   - 因此本表不需要与 TECHNIQUE_METADATA 逐字同步（当前 3 条 auxiliary-* 只在
 *     metadata 侧登记，属已知的视图漂移，测试按白名单锁定）。
 */
export interface SubCluster {
  id: string;
  name: string;
  icon: string;
  description: string;
  /** 视图分组用的 kind 列表；不是入口清单，点击仍走 27 条菜单解析。 */
  kinds: string[];
}

export interface RealmDefinition {
  id: "fate" | "shusuan" | "oracle" | "cosmos";
  name: string;
  shortName: string;
  english: string;
  badge: string;
  clusters: SubCluster[];
}

export const METAPHYSICAL_REALMS: RealmDefinition[] = [
  {
    id: "fate",
    name: "命 · 天命与推运",
    shortName: "命理推运",
    english: "Destiny & Cycles",
    badge: "命",
    clusters: [
      {
        id: "natal",
        name: "古典与现代本命",
        icon: "☸",
        description: "西方本命、四柱八字、紫微斗数、七政四余与印度吠陀",
        kinds: ["astrology", "bazi", "ziwei", "qizhengkin", "india"],
      },
      {
        id: "predictive",
        name: "天星推运链",
        icon: "⏳",
        description: "太阳弧、次限进展、小限岁运、日月返照、行星弧与黄道释放",
        kinds: [
          "solararc",
          "secondary",
          "profection",
          "solarreturn",
          "lunarreturn",
          "planetaryarc",
          "zodiacalrelease",
        ],
      },
      {
        id: "relationship",
        name: "双人关系合盘",
        icon: "⚭",
        description: "双星盘相位比较盘与时空中点组合盘",
        kinds: ["synastry", "composite"],
      },
      {
        id: "quant",
        name: "量化与高阶占星",
        icon: "⌖",
        description: "德国汉堡量化90°转盘与虚星、谐波泛音、龙首交点与重置盘",
        kinds: ["germany", "harmonic", "draconic", "relocation", "analysis"],
      },
    ],
  },
  {
    id: "shusuan",
    name: "数 · 皇极与数算",
    shortName: "数算",
    english: "Imperial Numbers",
    badge: "数",
    clusters: [
      {
        id: "shusuan-core",
        name: "九大门派条文推演",
        icon: "数",
        description: "邵子神数、铁板神数、鬼谷分定经、南北极神数、蠢子数、邵子参评数、河洛理数、神数正传",
        kinds: [
          "shaozi",
          "tieban",
          "fendjing",
          "beiji",
          "nanji",
          "chunzi",
          "canping",
          "heluo",
          "zhengchuan",
          "shusuan",
        ],
      },
    ],
  },
  {
    id: "oracle",
    name: "卜 · 三式与易卜",
    shortName: "三式易卜",
    english: "Divination & Horary",
    badge: "卜",
    clusters: [
      {
        id: "sanshi",
        name: "上古三式绝学",
        icon: "☵",
        description: "奇门遁甲九宫局法、太乙十六宫神数、六壬神将与金口诀",
        kinds: ["qimen", "taiyi", "liureng-gods", "jinkou", "sanshi", "xiaoliuren", "feigong"],
      },
      {
        id: "iching",
        name: "周易六爻与古筮",
        icon: "☷",
        description: "六爻纳甲装卦（待迁移）、五兆占象、皇极经世、扬雄太玄、荆诀与神易数",
        kinds: [
          "guazhan",
          "wuzhao",
          "wangji",
          "taixuan",
          "jingjue",
          "shenyishu",
          "xianqin",
          "cetian-yiyu",
          "lingqijing",
          "tongshefa",
          "xiaochengtu",
          "guice",
          "yizhangjing",
          "suzhan",
        ],
      },
      {
        id: "western-oracles",
        name: "西方象征与堪舆",
        icon: "❖",
        description: "西洋地占术16图形、神秘学塔罗牌阵与二十四山风水罗盘",
        kinds: ["geomancy", "tarot", "fengshui"],
      },
    ],
  },
  {
    id: "cosmos",
    name: "象 · 时空与工具",
    shortName: "时空历象",
    english: "Cosmos & Ephemeris",
    badge: "象",
    clusters: [
      {
        id: "celestial-3d",
        name: "三维天球空间",
        icon: "✦",
        description: "真实三维行星运行轨道与地心/日心天球星图",
        kinds: ["chart3d", "planetarium"],
      },
      {
        id: "almanac",
        name: "时宪历法与真日",
        icon: "▦",
        description: "农历节气真太阳时校正与月历视网格",
        kinds: ["nongli", "calendar", "fenzhi", "zeri"],
      },
      {
        id: "archives",
        name: "先贤案例库",
        icon: "卷",
        description: "先贤名人示例命例直推；权威档案见「数据库」菜单 59,199 人离线名人库",
        kinds: [],
      },
      {
        id: "ai-intelligence",
        name: "天机智鉴 AI",
        icon: "✦",
        description: "多大模型深度解盘、前置事实预览与断语解析",
        kinds: [],
      },
    ],
  },
];

export const TECHNIQUE_METADATA: Record<
  string,
  {
    name: string;
    subTitle: string;
    tag: string;
    icon: string;
    realm: "fate" | "shusuan" | "oracle" | "cosmos";
    clusterId: string;
    keywords: string;
  }
> = {
  astrology: {
    name: "占星星盘",
    subTitle: "西方本命 · 32星曜黄道坐标",
    tag: "古典/现代本命",
    icon: "☸",
    realm: "fate",
    clusterId: "natal",
    keywords: "占星 西洋占星 本命盘 希腊占星 古典占星 界推运 12分度 主宰链 阿拉伯点",
  },
  bazi: {
    name: "四柱八字",
    subTitle: "子平盲派 · 九十年大运流年",
    tag: "东方命理干支",
    icon: "☯",
    realm: "fate",
    clusterId: "natal",
    keywords: "八字 四柱 子平 盲派 滴天髓 穷通宝鉴 大运 流年 干支 神煞",
  },
  ziwei: {
    name: "紫微斗数",
    subTitle: "十二宫神 · 飞星四化三方四正",
    tag: "帝王斗数命盘",
    icon: "✦",
    realm: "fate",
    clusterId: "natal",
    keywords: "紫微 紫微斗数 十二宫 飞星 大限 小限 流年 四化 命宫 身宫",
  },
  qizhengkin: {
    name: "七政四余",
    subTitle: "果老星宗 · 二十八宿天象仪",
    tag: "天朝古典天星",
    icon: "✧",
    realm: "fate",
    clusterId: "natal",
    keywords: "七政四余 果老星宗 二十八宿 宿度 日月五星 罗睺 计都 紫炁 月孛",
  },
  india: {
    name: "印度吠陀占星",
    subTitle: "Jyotish · 历法五要素与分盘",
    tag: "印度正统吠陀",
    icon: "۞",
    realm: "fate",
    clusterId: "natal",
    keywords: "印度占星 吠陀 Vedic Panchanga Nakshatra D9 D10 Dasha 瑜伽",
  },
  solararc: {
    name: "太阳弧推运",
    subTitle: "Solar Arc · 太阳日进弧推进",
    tag: "量化天星推运",
    icon: "☉",
    realm: "fate",
    clusterId: "predictive",
    keywords: "太阳弧 推运 太阳日进弧 推进点 弧度 准年推运",
  },
  secondary: {
    name: "次限与进展",
    subTitle: "Secondary Progressions · 一日一年",
    tag: "天象岁运推进",
    icon: "⏳",
    realm: "fate",
    clusterId: "predictive",
    keywords: "次限 二次推运 进展 次限返照 行星弧 目标时刻 年龄天数",
  },
  profection: {
    name: "小限岁运",
    subTitle: "Annual Profections · 移宫定主",
    tag: "希腊古典岁运",
    icon: "⟳",
    realm: "fate",
    clusterId: "predictive",
    keywords: "小限 小限法 希腊化 岁运 阿拉伯点 小限主星 岁限移宫",
  },
  solarreturn: {
    name: "太阳返照盘",
    subTitle: "Solar Return · 精确回归年运",
    tag: "周年天象重聚",
    icon: "☼",
    realm: "fate",
    clusterId: "predictive",
    keywords: "太阳返照 太阳回归 年运盘 返照盘 太阳精确归位",
  },
  lunarreturn: {
    name: "月亮返照盘",
    subTitle: "Lunar Return · 月度周天运势",
    tag: "月相周期月运",
    icon: "☽",
    realm: "fate",
    clusterId: "predictive",
    keywords: "月亮返照 月亮回归 月运盘 28天周期返照",
  },
  planetaryarc: {
    name: "行星弧推运",
    subTitle: "Planetary Arc · 指定星体弧推进",
    tag: "专属行星弧轨",
    icon: "♄",
    realm: "fate",
    clusterId: "predictive",
    keywords: "行星弧 水星弧 金星弧 火星弧 木星弧 土星弧",
  },
  zodiacalrelease: {
    name: "黄道释放",
    subTitle: "Zodiacal Release · 三层时间峰期",
    tag: "希腊化巅峰期",
    icon: "◎",
    realm: "fate",
    clusterId: "predictive",
    keywords: "黄道释放 ZR Zodiacal Release 精神点 福德点 时间层级 换座",
  },
  synastry: {
    name: "比较盘",
    subTitle: "Synastry · 双人星盘相位互叠",
    tag: "双人关系对照",
    icon: "⚭",
    realm: "fate",
    clusterId: "relationship",
    keywords: "比较盘 合盘 双人盘 关系盘 双盘相位 行星互溶 接纳",
  },
  composite: {
    name: "组合盘",
    subTitle: "Composite Chart · 中点合成星图",
    tag: "时空中点合体",
    icon: "⚯",
    realm: "fate",
    clusterId: "relationship",
    keywords: "组合盘 关系量化 时空中点 中点盘 中点合成",
  },
  germany: {
    name: "德国汉堡量化",
    subTitle: "Uranian Dial · 90°天盘与8虚星",
    tag: "汉堡学派量化",
    icon: "⌖",
    realm: "fate",
    clusterId: "quant",
    keywords: "德国占星 汉堡学派 90度盘 虚星 TNP 中点盘 乌拉尼亚 艾伯丁",
  },
  harmonic: {
    name: "谐波盘",
    subTitle: "Harmonic Charts · 泛音微波分析",
    tag: "高阶泛音谐振",
    icon: "∿",
    realm: "fate",
    clusterId: "quant",
    keywords: "谐波盘 调波盘 谐波分析 泛音盘 9谐波 7谐波",
  },
  draconic: {
    name: "龙首盘",
    subTitle: "Draconic Chart · 北交点基准重投",
    tag: "宿命因果龙盘",
    icon: "☊",
    realm: "fate",
    clusterId: "quant",
    keywords: "龙首盘 真实交点 北交盘 灵魂盘 宿命盘 月交点",
  },
  relocation: {
    name: "重定位盘",
    subTitle: "Relocation · 地理经纬地平重构",
    tag: "空间地理重设",
    icon: "⌖",
    realm: "fate",
    clusterId: "quant",
    keywords: "重置盘 重定位盘 重置星图 空间迁移 ACG 地理占星",
  },
  analysis: {
    name: "占星综合分析",
    subTitle: "Comprehensive Astro · 格局尊贵",
    tag: "全盘尊贵研判",
    icon: "⚖",
    realm: "fate",
    clusterId: "quant",
    keywords: "综合分析 格局 分布 尊贵主星 偶然尊贵 主题主星 气质",
  },
  shaozi: {
    name: "邵子神数",
    subTitle: "皇极数算 · 秘数前后推衍",
    tag: "皇极先天秘数",
    icon: "𝍖",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "邵子数 邵子神数 皇极铁板 皇极数算 秘数",
  },
  tieban: {
    name: "铁板神数",
    subTitle: "四柱考刻 · 乾坤两集条文推命",
    tag: "铁版考刻分定",
    icon: "⚿",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "铁板神数 铁版神数 考刻分 乾集 坤集 算命条文",
  },
  fendjing: {
    name: "鬼谷分定经",
    subTitle: "两头钳箝 · 天干地支命格诗",
    tag: "鬼谷两头定数",
    icon: "卷",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "鬼谷分定经 鬼谷子 两头钳 两头箝 命格诗 分定命格",
  },
  beiji: {
    name: "北极神数",
    subTitle: "北极定数 · 四柱起数行运交接",
    tag: "北极数理秘典",
    icon: "✶",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "北极神数 北极数 算命 行运交接",
  },
  nanji: {
    name: "南极神数",
    subTitle: "南极神数 · 数理条文推衍吉凶",
    tag: "南极星数流传",
    icon: "✸",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "南极神数 南极数 算命 条文吉凶",
  },
  chunzi: {
    name: "蠢子数",
    subTitle: "蠢子神数 · 易数干支化生定数",
    tag: "民间古法神数",
    icon: "𝍖",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "蠢子数 蠢子神数 易数干支化生",
  },
  canping: {
    name: "邵子参评数",
    subTitle: "参评命数 · 部别日宫行运推衍",
    tag: "皇极参评秘要",
    icon: "评",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "邵子参评数 参评数 皇极参评 部别 日宫",
  },
  heluo: {
    name: "河洛理数",
    subTitle: "河洛数理 · 先天后天卦元会运世",
    tag: "河图洛书理数",
    icon: "洛",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "河洛理数 河洛数 天地数 先天卦 后天卦",
  },
  zhengchuan: {
    name: "神数正传",
    subTitle: "神数正传 · 秘诀流派真经起数",
    tag: "正统神数真传",
    icon: "传",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "神数正传 正传秘诀 邵子正传 铁板正传",
  },
  shusuan: {
    name: "数算",
    subTitle: "九大门派条文推演 · 邵子/铁板/鬼谷等",
    tag: "数算工作台",
    icon: "数",
    realm: "shusuan",
    clusterId: "shusuan-core",
    keywords: "数算 邵子 铁板 鬼谷 北极 南极 蠢子 参评 河洛 正传",
  },
  qimen: {
    name: "奇门遁甲",
    subTitle: "九宫格局 · 时家年家/转盘飞盘",
    tag: "帝王第一神术",
    icon: "☵",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "奇门遁甲 奇门 遁甲 洛书九宫 八神 九星 八门 天盘 地盘 飞盘 转盘",
  },
  taiyi: {
    name: "太乙神数",
    subTitle: "十六神宫 · 主算客算胜负量化",
    tag: "推天运大统宗",
    icon: "۞",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "太乙神数 太乙 岁计 月计 日计 时计 主算 客算 定计 十六宫",
  },
  "liureng-gods": {
    name: "六壬神将基础",
    subTitle: "天地双轨罗盘 · 十二天将巡行",
    tag: "六壬神煞基准",
    icon: "壬",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "六壬神将 大六壬 天盘地盘 贵神 螣蛇 朱雀 六合 勾陈 青龙",
  },
  jinkou: {
    name: "大六壬金口诀",
    subTitle: "四位天阶 · 人元贵神将神地分",
    tag: "六壬精粹神验",
    icon: "口",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "金口诀 大六壬金口诀 四位 人元 贵神 将神 地分 天地神将盘",
  },
  guazhan: {
    name: "六爻易经",
    subTitle: "纳甲筮法 · 原版源码引擎（时间/摇卦/蓍草/数字/自定义）",
    tag: "真实装卦与断诀",
    icon: "☷",
    realm: "oracle",
    clusterId: "iching",
    keywords: "六爻 六爻易经 纳甲 卜卦 摇卦 装卦 世应 动爻 六亲 六神",
  },
  wuzhao: {
    name: "五兆占象",
    subTitle: "五兆位置 · 易象流转古易卜测",
    tag: "上古五兆秘卜",
    icon: "◈",
    realm: "oracle",
    clusterId: "iching",
    keywords: "五兆 五兆位置 易经 古易卜 易象流转",
  },
  wangji: {
    name: "皇极经世",
    subTitle: "邵雍经世 · 元会运世历史全览",
    tag: "天地历史历象",
    icon: "世",
    realm: "oracle",
    clusterId: "iching",
    keywords: "皇极经世 邵雍 元会运世 皇极 卦象 历史纪年 经世书",
  },
  taixuan: {
    name: "扬雄太玄",
    subTitle: "太玄经 · 八十一首方州部家",
    tag: "汉代玄学大经",
    icon: "☯",
    realm: "oracle",
    clusterId: "iching",
    keywords: "太玄经 扬雄 太玄 方州部家 八十一首",
  },
  jingjue: {
    name: "荆诀数理",
    subTitle: "楚帛汉竹 · 荆州占易道遗秘",
    tag: "荆楚绝学秘数",
    icon: "竹",
    realm: "oracle",
    clusterId: "iching",
    keywords: "荆诀 楚帛书 荆州占 秘典",
  },
  shenyishu: {
    name: "邵雍神易数",
    subTitle: "四季生克 · 出生季节梅花神易",
    tag: "梅花神易心法",
    icon: "✿",
    realm: "oracle",
    clusterId: "iching",
    keywords: "神易数 邵雍 梅花神易 四季生克 神易",
  },
  "cetian-yiyu": {
    name: "策天飞星·移语本",
    subTitle: "十一类原书安星、飞星、神煞、变曜与限断源级运算",
    tag: "原生局部算法已源真值验收，整盘仍未完工",
    icon: "✧",
    realm: "oracle",
    clusterId: "iching",
    keywords: "策天飞星 移语本 杂曜安星 断诀 大限 变曜 会照 纳音",
  },
  xianqin: {
    name: "万化仙禽",
    subTitle: "禽星演宿 · 宫位卡片禽宿法则",
    tag: "演禽翻禽星宿",
    icon: "✧",
    realm: "oracle",
    clusterId: "iching",
    keywords: "万化仙禽 演禽 禽星 仙禽 禽宿",
  },
  lingqijing: {
    name: "灵棋经",
    subTitle: "十二棋式 · 上中下三爻十二式盘",
    tag: "东方古法棋卜",
    icon: "⚂",
    realm: "oracle",
    clusterId: "iching",
    keywords: "灵棋经 灵棋 东方朔 棋子 卜筮 卦辞 颜幼明 何承天",
  },
  tongshefa: {
    name: "统摄法",
    subTitle: "统摄盘 · 太阴太阳少阴少阳四象起局",
    tag: "八卦统摄推演",
    icon: "☯",
    realm: "oracle",
    clusterId: "iching",
    keywords: "统摄法 统摄盘 太阴 太阳 少阳 少阴 世应 五行 五友 大局 占观三十二法",
  },
  xiaochengtu: {
    name: "小成图",
    subTitle: "洛书九宫 · 正推旁推与四象阖辟往来",
    tag: "九宫布卦推演",
    icon: "☲",
    realm: "oracle",
    clusterId: "iching",
    keywords: "小成图 小成圖 洛书九宫 正推 旁推 推道 数占 应期 四象 阖辟往来 大衍 摇钱 股价 K线 用宫",
  },
  xiaoliuren: {
    name: "小六壬",
    subTitle: "六宫与道门九宫",
    tag: "六壬占时",
    icon: "☵",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "小六壬 三传 六宫 九宫 值年卦",
  },
  feigong: {
    name: "飞宫小奇门",
    subTitle: "十二神星与十天干八门",
    tag: "奇门起局",
    icon: "☷",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "飞宫小奇门 飞宫 奇门 十二神星 八门",
  },
  guice: {
    name: "皇极轨策",
    subTitle: "十二起例与策轨演数",
    tag: "古法易卜",
    icon: "☷",
    realm: "oracle",
    clusterId: "iching",
    keywords: "皇极轨策 轨策 策轨 演数 大定 三要十应",
  },
  suzhan: {
    name: "宿占",
    subTitle: "二十八宿宿界 · 入宿度与宫宿",
    tag: "宿曜演禽盘",
    icon: "宿",
    realm: "oracle",
    clusterId: "iching",
    keywords: "宿占 宿盘 二十八宿 宿界 入宿度 果老 演禽 分至宿盘",
  },
  zeri: {
    name: "择日",
    subTitle: "十家择日工作台 · 条件构造与扫描",
    tag: "择吉择日",
    icon: "择",
    realm: "cosmos",
    clusterId: "almanac",
    keywords: "择日 择吉 天星 奇门择日 黄历择日 八字择日 太乙择日 紫微择日 六壬择日 三式择日 七政择日 印占择日 条件扫描",
  },
  sanshi: {
    name: "三式合一",
    subTitle: "奇门·太乙·六壬三式联参",
    tag: "帝王术数三式同参",
    icon: "☵",
    realm: "oracle",
    clusterId: "sanshi",
    keywords: "三式合一 奇门 太乙 六壬 合参 三式",
  },
  yizhangjing: {
    name: "一掌经",
    subTitle: "十二宫星 · 小限流年 · 六道品级",
    tag: "一掌十二星",
    icon: "掌",
    realm: "oracle",
    clusterId: "iching",
    keywords: "一掌经 掌经 十二星 六道 小限 流年运势 品级 神煞 诗文 达摩 命·其他",
  },
  geomancy: {
    name: "西洋地占术",
    subTitle: "Geomancy · 16图形点阵盾牌盘",
    tag: "欧洲大地神谕",
    icon: "❖",
    realm: "oracle",
    clusterId: "western-oracles",
    keywords: "地占术 泥土占卜 16图形 盾牌盘 判官 调和者 东方朔 塔罗地占",
  },
  tarot: {
    name: "神秘学塔罗",
    subTitle: "Tarot Spread · 三牌时流全景牌阵",
    tag: "西方原型神启",
    icon: "✦",
    realm: "oracle",
    clusterId: "western-oracles",
    keywords: "塔罗 塔罗牌 tarot 韦特 马赛 托特 牌阵 正逆位",
  },
  fengshui: {
    name: "二十四山风水",
    subTitle: "综合罗盘 · 天池指南后天八卦分金",
    tag: "地理堪舆罗盘",
    icon: "盘",
    realm: "oracle",
    clusterId: "western-oracles",
    keywords: "风水 罗盘 二十四山 天池 八卦 一百二十分金 玄空飞星 穿山透地",
  },
  chart3d: {
    name: "三维空间星图",
    subTitle: "Space Chart · 天体三维空间轨道",
    tag: "日心/地心天球",
    icon: "✦",
    realm: "cosmos",
    clusterId: "celestial-3d",
    keywords: "3D星盘 三维天球 立体星空 空间黄道 天文轨道 3D",
  },
  planetarium: {
    name: "3D真实天文馆",
    subTitle: "Planetarium · 88星座与三垣二十八宿数字天球",
    tag: "真实立体天象仪",
    icon: "🪐",
    realm: "cosmos",
    clusterId: "celestial-3d",
    keywords: "天文馆 数字天球 88星座 三垣二十八宿 恒星 亮星 视运动 地平高度 视网膜天球 3D",
  },
  nongli: {
    name: "农历与节气",
    subTitle: "Almanac · 四柱节气真太阳时校准",
    tag: "时宪历日真时",
    icon: "☼",
    realm: "cosmos",
    clusterId: "almanac",
    keywords: "农历 节气 真太阳时 节气差 平太阳时 地方时 四柱",
  },
  calendar: {
    name: "月历与空间",
    subTitle: "Monthly Grid · 月度干支历视网格",
    tag: "干支节气月历",
    icon: "▦",
    realm: "cosmos",
    clusterId: "almanac",
    keywords: "黄历 月历 农历 节气 干支 宜忌 建除十二神 冲煞",
  },
  fenzhi: {
    name: "分至与节气",
    subTitle: "四季分至 · 二十四节气天象盘",
    tag: "二十四节气天象",
    icon: "⏳",
    realm: "cosmos",
    clusterId: "almanac",
    keywords: "分至 节气 二十四节气 四季分至 春分 夏至 秋分 冬至 节气星盘 宿盘 3D盘",
  },
  // ── 原版「辅助」三件（CnTraditionMain 的 3 个 TabPane）──
  // 原版是一个独立的「辅助」菜单，内容是纯速查资料库（不排盘、不算命）。本仓境界只有
  // 命/数/卜/象四类，故按**内容**归位，而不是笼统塞进某一类：
  //   · 八卦类象＝卦象取象（断卦/梅花时翻查）→ 卜（周易六爻与古筮）
  //   · 十二串宫＝神煞串宫（以干或支为基点把十二神煞安到十二支）→ 命（本命与流年神煞查用）
  //   · 八字规则＝八字断语速查（三字诀/四字诀/纳音断运…）→ 命
  // 缺这三条时 getRealmForModule 会兜底成 fate/natal，导致「八卦类象」被错排进「命」境界，
  // 且技法卡无副标题/关键词（帮助弹窗标题也退化成 kind 原文）。
  "auxiliary-guasym": {
    name: "八卦类象",
    subTitle: "上下卦取象 · 八种卦型类象速查",
    tag: "易象速查",
    icon: "☰",
    realm: "oracle",
    clusterId: "iching",
    keywords: "辅助 八卦类象 取象 上下卦 互卦 旁通卦 覆卦 卦型 类象 梅花易数 断卦",
  },
  "auxiliary-gong12": {
    name: "十二串宫",
    subTitle: "神煞串宫 · 十二支逐位安星与断语",
    tag: "神煞速查",
    icon: "串",
    realm: "fate",
    clusterId: "natal",
    keywords: "辅助 十二串宫 串宫星 神煞 太岁 丧门 白虎 病符 命宫 金镖门 苏国圣",
  },
  "auxiliary-pithy": {
    name: "八字规则",
    subTitle: "断语速查 · 三字诀四字诀与纳音断运",
    tag: "八字速查",
    icon: "诀",
    realm: "fate",
    clusterId: "natal",
    keywords: "辅助 八字规则 断语 口诀 三字诀 四字诀 纳音 五行颠倒 从格 柱 干支",
  },
};

export function getRealmForModule(kind: string): "fate" | "shusuan" | "oracle" | "cosmos" {
  return TECHNIQUE_METADATA[kind]?.realm ?? "fate";
}

export function getClusterForModule(kind: string): string {
  return TECHNIQUE_METADATA[kind]?.clusterId ?? "natal";
}

// Retained for backward-compatibility if imported
export const HOT_TECHNIQUES = new Set<string>();

export {
  getTechniqueIconGradient,
  getTechniqueThemedStyle,
  TechniqueGlyph,
} from "./components/TechniqueGlyph";

export function getTechniqueShortName(label: string, kind: string): string {
  if (kind === "shusuan") return "数算";
  if (kind === "sanshi") return "三式";
  if (kind === "zeri") return "择日";
  if (kind === "shaozi" || kind === "shaoshi") return "邵子";
  if (kind === "tieban") return "铁板";
  if (kind === "fendjing") return "鬼谷";
  if (kind === "beiji") return "北极";
  if (kind === "nanji") return "南极";
  if (kind === "chunzi") return "蠢子";
  if (kind === "canping") return "参评";
  if (kind === "heluo") return "河洛";
  if (kind === "zhengchuan") return "正传";
  if (kind === "astrology") return "星盘";
  if (kind === "bazi") return "八字";
  if (kind === "ziwei") return "紫微";
  if (kind === "qimen") return "奇门";
  if (kind === "guazhan") return "六爻";
  if (kind === "tarot") return "塔罗";
  if (kind === "fengshui") return "风水";
  if (kind === "taiyi") return "太乙";
  if (kind === "jinkou") return "金口诀";
  if (kind === "huangji") return "皇极经世";
  if (kind === "lingqijing") return "灵棋经";
  if (kind === "fenzhi") return "节气分至";
  if (kind === "nongli") return "时宪历法";
  if (kind === "planetarium") return "天文馆";
  return label.replace(/星盘|神数|易数|神算|二十四山|神秘学/g, "").slice(0, 4) || label.slice(0, 4);
}
