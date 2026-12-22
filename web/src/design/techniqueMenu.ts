import type { IconName } from "./icons";
import { matchesUserQuery } from "../locale/scriptMode.js";

export type MenuGroup = "命" | "卜" | "工具" | "内容与管理";

export const QUANTIFIED_VIEWS = [
  { id: "midpoints", label: "行星中点", searchAliases: "行星中点表 planetary midpoint" },
  { id: "dial90", label: "90°中点盘", searchAliases: "90度中点盘 90度盘 90°盘 90 degree dial 90-degree dial" },
  { id: "ephemeris", label: "图形星历", searchAliases: "图示星历 图解星历 graphic ephemeris" },
  { id: "sixhouses", label: "六宫框", searchAliases: "六宫框架 six house frames" },
] as const;

export type QuantifiedView = (typeof QUANTIFIED_VIEWS)[number]["id"];

export function quantifiedViewFor(menu?: string, subtab?: string, view?: string): QuantifiedView | undefined {
  if (menu !== "auxchart" || subtab !== "germanytech") return undefined;
  return QUANTIFIED_VIEWS.find(item => item.id === view)?.id;
}

export interface TechniqueSubtab {
  id: string;
  label: string;
  /** Optional semantic group header shown in multi-technique rails & mobile pickers. */
  subGroup?: string;
  /** Concise 1-line beginner purpose guide for this sub-technique. */
  plainGuide?: string;
  /** Searchable alternate names for an existing sub-technique. */
  searchAliases?: string;
  /** Explain where a matching alias leads, especially for nested tools. */
  searchHint?: string;
  views?: typeof QUANTIFIED_VIEWS;
  /** Canonical calculation kind handled by the Rust engine. */
  kind?: string;
  /** Renderer variant inside the canonical panel (e.g. one of the six relative modes). */
  variant?: string;
  /** Non-chart page, used by tabs that open dedicated screens. */
  page?: string;
}

export function matchesTechniqueSubtab(tab: TechniqueSubtab, query: string): boolean {
  const needle = query.trim().normalize("NFKC");
  return !!needle && matchesUserQuery(`${tab.label} ${tab.searchAliases ?? ""}`, needle);
}

export function matchingTechniqueViews(tab: TechniqueSubtab, query: string) {
  return tab.views?.filter(view => matchesTechniqueSubtab(view, query)) ?? [];
}

export function techniqueSubtabSearchLabel(tab: TechniqueSubtab, query: string): string {
  const needle = query.trim().normalize("NFKC");
  return needle && tab.searchHint && matchesUserQuery(tab.searchAliases ?? "", needle)
    ? `${tab.label}（${tab.searchHint}）` : tab.label;
}

export const TECHNIQUE_MENU_IDS = [
  "astrochart",
  "direction",
  "bazi",
  "ziwei",
  "guolao",
  "indiachart",
  "auxchart",
  "relativechart",
  "shusuan",
  "mingother",
  "sanshiunited",
  "liureng",
  "dunjia",
  "guazhan",
  "taiyi",
  "jieqichart",
  "fengshui",
  "tarot",
  "cnyibu",
  "aianalysis",
  "planetarium",
  "calendar",
  "cntradition",
  "xuanshi",
  "dianji",
  "verify",
  "astrochart3D",
  "astrodata",
  "zeri",
] as const;

export type TechniqueMenuId = (typeof TECHNIQUE_MENU_IDS)[number];

export interface TechniqueMenuItem {
  id: TechniqueMenuId;
  label: string;
  group: MenuGroup;
  icon: IconName;
  /** Canonical calculation kind handled by the Rust engine. */
  kind?: string;
  /** Non-chart page for entries that open a dedicated screen. */
  page?: string;
  subtabs?: TechniqueSubtab[];
  keywords?: string;
  /** 卡片副标题（无子页时的说明）；缺省按「直接起盘 / N 个子页」推断。 */
  entryHint?: string;
  /**
   * 操作手册键覆盖。缺省按引擎 kind 取手册；当一个模块**复用了别的模块的 kind**
   * 却要有自己的手册时（星运借 `astrology` 取本命盘，但手册是推运那一套），在这里显式指定。
   */
  helpKey?: string;
}

/**
 * 本项目 29 主菜单（命 10 / 卜 9 / 工具 10；原版另有「内容与管理」3 项，已从本项目移除）。
 *
 * Keep this list in parity with the original navigation: every entry points
 * either at a canonical calculation kind or at a routed page. `icon` is
 * intentionally typed as `IconName` so a typo fails the typecheck instead of
 * silently rendering an empty icon.
 */
const DECLARED_MENU: TechniqueMenuItem[] = [
  { id: "astrochart", label: "占星", group: "命", icon: "natalWheel", kind: "astrology" },
  /**
   * 星运是**独立顶层模块**（与参考端 `navigationPages` 的 `direction` 同位）：
   * 它复用本命盘的引擎 kind（`astrology`）来取得基准盘，但**不是**占星的子页 ——
   * 没有 subtabs、不进占星的结果页、也不共用占星的标题/面包屑。
   * 参考端同理：两者是并列 TabPane，共享 `astro.chartObj`，星运另有自己的 28 个技法子页。
   */
  { id: "direction", label: "星运", group: "命", icon: "orbitClock", kind: "astrology", entryHint: "专业推运台", helpKey: "direction" },
  { id: "bazi", label: "八字", group: "命", icon: "pillars", kind: "bazi" },
  { id: "ziwei", label: "紫微", group: "命", icon: "ziweiStar", kind: "ziwei" },
  { id: "guolao", label: "七政", group: "命", icon: "sevenLuminary", kind: "qizhengkin" },
  { id: "indiachart", label: "印占", group: "命", icon: "vedicDiamond", kind: "india" },
  {
    id: "auxchart",
    label: "辅盘",
    group: "命",
    icon: "grid",
    kind: "germany",
    subtabs: [
      { id: "germanytech", label: "量化盘", subGroup: "量化中点", plainGuide: "汉堡学派中点树、90°转盘、图形星历与六宫框，用精准几何捕捉硬相位与虚星共振", kind: "germany", variant: "quant", searchAliases: `德国占星 汉堡占星 汉堡学派 汉堡盘 中点盘 ${QUANTIFIED_VIEWS[1].label} ${QUANTIFIED_VIEWS[1].searchAliases}`, searchHint: "含90°中点盘", views: QUANTIFIED_VIEWS },
      { id: "hellenastro", label: "十三分盘", subGroup: "星盘分度", plainGuide: "按出生刻实算月日行速比细分每座，放大本命细微配置与隐性同频", kind: "germany", variant: "thirteen" },
      { id: "dwadasamsa", label: "十二分盘", subGroup: "星盘分度", plainGuide: "每座均分 12 段（2°30′），希腊化十二分度与印占 D12 同口径，察潜层底色与父母祖业", kind: "germany", variant: "twelve" },
      { id: "locastro", label: "占星地图", subGroup: "地理定位", plainGuide: "把本命行星角化线与水平纬度带投射到世界地图，快速筛选适合发展或定居的区域", kind: "germany", variant: "acg", searchAliases: "星体地图 ACG astrocartography" },
      { id: "relocation", label: "重置盘", subGroup: "地理定位", plainGuide: "保留出生瞬间、只换目标城市重算四轴与十二宫，看迁居后哪些人生领域被放大", kind: "germany", variant: "relocation" },
      { id: "harmonic", label: "调波盘", subGroup: "谐波交点", plainGuide: "将黄经乘以谐波数 H（如 H5 才华、H7 灵感、H9 内在圆满），让隐藏分数相位直接合相显形", kind: "germany", variant: "harmonics", searchAliases: "泛音盘 谐波盘 harmonic", searchHint: "泛音 / 谐波" },
      { id: "draconic", label: "龙盘", subGroup: "谐波交点", plainGuide: "以月亮北交点归零为白羊 0° 重排星盘，透视内在动机、灵魂底色与宿命共振", kind: "germany", variant: "draconic" },
      { id: "otherbu", label: "骰子", subGroup: "事件占择", plainGuide: "随机抽取「行星 · 星座 · 宫位」三要素，配合当下天象盘进行快问快答式占断", kind: "germany", variant: "dice" },
      { id: "horary", label: "卜卦盘", subGroup: "事件占择", plainGuide: "针对一件具体问题按提问时刻起盘，经判前考量、征象接纳与完成法直断成败应期", kind: "germany", variant: "horary", searchAliases: "horary" },
      { id: "election", label: "择日盘", subGroup: "事件占择", plainGuide: "按用事类别避开红线与月亮受克，比较候选时刻评分并挑选最佳起事窗口", kind: "germany", variant: "electional" },
      { id: "mundane", label: "世俗盘", subGroup: "事件占择", plainGuide: "以四季入境、日月食与大合相周期观照区域时势、宏观气候与时代节律", kind: "germany", variant: "mundane" },
      { id: "babylon", label: "巴比伦", subGroup: "古法变换", plainGuide: "美索不达米亚恒星黄道（毕宿锚）八种楔文天象与微黄道古法体系", kind: "germany", variant: "babylonian", searchAliases: "美索不达米亚 楔文 微黄道 泥板 babylonian" },
      { id: "transformchart", label: "变换盘", subGroup: "古法变换", plainGuide: "以倒置、日升、映点、旬/九分、换中心与人格/受孕盘等 33 种几何规则重看本命", kind: "germany", variant: "transformchart", searchAliases: "人格盘 受孕盘 反转盘 垂直黄道盘 坐标类比 transform" },
      { id: "zodiacsystems", label: "黄道制", subGroup: "古法变换", plainGuide: "同一批真实星位并排对照不等分黄道、十三/十四星座、天文 88 星座与银河黄道", kind: "germany", variant: "zodiacsystems", searchAliases: "十三星座 十四星座 不等分黄道 银河黄道 zodiac" },
    ],
  },
  {
    id: "relativechart",
    label: "合盘",
    group: "命",
    icon: "synastryRings",
    kind: "synastry",
    subtabs: [
      { id: "Comp", label: "比较盘", subGroup: "双人合盘", plainGuide: "把两人本命星盘内外叠合，直看彼此吸引力、沟通节奏与磨合重点", kind: "synastry", variant: "synastry", searchAliases: "synastry" },
      { id: "Composite", label: "组合盘", subGroup: "双人合盘", plainGuide: "取两人同名行星中点合成一张关系盘，看这段关系本身的主题与走向", kind: "synastry", variant: "composite", searchAliases: "composite 中点合成 中点合盘" },
      { id: "Synastry", label: "影响盘", subGroup: "双人合盘", plainGuide: "对比双方行星互落对方宫位的影响权重，看谁在生活哪个领域牵动对方", kind: "synastry", variant: "davison" },
      { id: "TimeSpace", label: "时空中点盘", subGroup: "双人合盘", plainGuide: "取两人出生时间与地点的真实时空中心起盘，观照关系的现实底色", kind: "synastry", variant: "midpoint", searchAliases: "davison 戴维森 时空中点" },
      { id: "Marks", label: "马克斯盘", subGroup: "专项量化", plainGuide: "以组合盘与个人本命再取中点，透视某一方在这段关系里的内在主观感受", kind: "synastry", variant: "marks", searchAliases: "marks" },
      { id: "Score", label: "关系量化", subGroup: "专项量化", plainGuide: "按古典与现代相位权重多维评分，快速量化默契度、张力与长远稳定度", kind: "synastry", variant: "scoring" },
      { id: "Ashtakoota", label: "八重合", subGroup: "专项量化", plainGuide: "古印占三十六分八重月宿合婚体系，从性情、子嗣到身心契合逐项打分", kind: "synastry", variant: "ashtakoota", searchAliases: "ashtakoota" },
    ],
  },
  {
    id: "shusuan",
    label: "数算",
    group: "命",
    icon: "abacus",
    kind: "shusuan",
    subtabs: [
      { id: "shaozi", label: "邵子神数", subGroup: "神数主力", plainGuide: "以先天易数配父母六亲演算后天卦与断语条文，侧重六亲核验与大势", kind: "shaozi" },
      { id: "tieban", label: "铁板神数", subGroup: "神数主力", plainGuide: "干支配数与考刻定数相参，检索精细化四位条文代码论六亲与流年", kind: "tieban" },
      { id: "fendjing", label: "鬼谷分定经", subGroup: "诗赋定格", plainGuide: "由年时两干定格局诗赋，观一生宏观气象、起伏节奏与晚景归宿", kind: "fendjing", searchAliases: "鬼谷 分定经" },
      { id: "beiji", label: "北极神数", subGroup: "诸家神数", plainGuide: "北极数理体系起盘查验命数条文与岁运吉凶", kind: "beiji" },
      { id: "nanji", label: "南极神数", subGroup: "诸家神数", plainGuide: "南极数理体系配命局基准推演终身与流年条文", kind: "nanji" },
      { id: "chunzi", label: "蠢子数", subGroup: "诸家神数", plainGuide: "民间古传蠢子数理推命，直取对应条文断性情与六亲", kind: "chunzi" },
      { id: "canping", label: "邵子参评数", subGroup: "诸家神数", plainGuide: "邵子参评流派数理模型，交叉参校命理条文与应期", kind: "canping" },
      { id: "heluo", label: "河洛理数", subGroup: "易理正传", plainGuide: "将四柱八字转为先天/后天六十四卦与元堂爻，以纯粹易理推演大运流年", kind: "heluo" },
      { id: "zhengchuan", label: "神数正传", subGroup: "易理正传", plainGuide: "汇集大定、铁板、邵子、六亲、新易五脉正传数法同屏核参", kind: "zhengchuan", searchAliases: "大定神数 秘数 十二辟卦 太玄玉景" },
    ],
  },
  {
    id: "mingother",
    label: "其他",
    group: "命",
    icon: "sparkle",
    kind: "cetian-yiyu",
    subtabs: [
      { id: "cetian", label: "策天飞星", subGroup: "传统古术", plainGuide: "古法十八飞星与移语本排宫体系，观飞星庙旺与十二宫吉凶联动", kind: "cetian-yiyu", searchAliases: "策天飞星·移语本 移语本" },
      { id: "xianqin", label: "演禽", subGroup: "传统古术", plainGuide: "以二十八宿禽兽化象配值日吞啖制化，形象直断性情与彼我强弱", kind: "xianqin", searchAliases: "万化仙禽 仙禽" },
      { id: "yizhangjing", label: "一掌经", subGroup: "传统古术", plainGuide: "达摩一掌经以年月日时落十二宫与六道星曜，速览人生四阶段基调", kind: "yizhangjing", searchAliases: "掌经 十二星 六道 yizhangjing" },
      { id: "dongya", label: "东亚", subGroup: "东亚域外", plainGuide: "汇聚藏历藏占、蒙古星算、日本算命学、九星气学、洛书与易卦星盘", kind: "dongya", searchAliases: "东亚诸术 藏历 藏占 八卦 九宫 蒙古 算命学 九星气学 洛书 易卦星盘 dongya" },
      { id: "zhufang", label: "诸方", subGroup: "东亚域外", plainGuide: "涵盖玛雅历、十三月亮历、人类图设计与灵名字母等跨文化命理模型", kind: "zhufang", searchAliases: "诸方杂术 玛雅历 十三月亮历 人类图 灵名 zhufang" },
    ],
  },
  { id: "sanshiunited", label: "三式", group: "卜", icon: "trinityPlate", kind: "sanshi" },
  { id: "liureng", label: "六壬", group: "卜", icon: "liurenPlate", kind: "liureng-gods" },
  { id: "dunjia", label: "遁甲", group: "卜", icon: "qimenGrid", kind: "qimen" },
  { id: "guazhan", label: "六爻", group: "卜", icon: "hexagram", kind: "guazhan" },
  { id: "taiyi", label: "太乙", group: "卜", icon: "taiyiRing", kind: "taiyi" },
  { id: "jieqichart", label: "分至", group: "卜", icon: "solsticeDial", kind: "fenzhi" },
  { id: "fengshui", label: "风水", group: "卜", icon: "compass", kind: "fengshui" },
  { id: "tarot", label: "塔罗", group: "卜", icon: "tarotCard", kind: "tarot", entryHint: "参数可选雷诺曼" },
  {
    id: "cnyibu",
    label: "其他",
    group: "卜",
    icon: "sparkle",
    kind: "jinkou",
    subtabs: [
      // Follow the displayed tab order of the reference workbench.
      { id: "suzhan", label: "宿盘", subGroup: "星宿六壬", plainGuide: "以二十八宿值日与演宿法察当日气场、人事吉凶与应象", kind: "suzhan", searchAliases: "宿占" },
      { id: "jinkou", label: "金口诀", subGroup: "星宿六壬", plainGuide: "大六壬精简升华之四位课体（人元/贵神/将神/地分），凭五动三动直断来意成败", kind: "jinkou" },
      { id: "tongshefa", label: "统摄法", subGroup: "星宿六壬", plainGuide: "象数统摄占法，依时空起局统筹卦象与应事要点", kind: "tongshefa" },
      { id: "huangji", label: "皇极经世", subGroup: "古法象数", plainGuide: "邵雍元会运世宏大历算体系，查核值年/值世卦象观大势周期", kind: "wangji", searchAliases: "元会运世" },
      { id: "wuzhao", label: "五兆", subGroup: "古法象数", plainGuide: "古传龟卜演化的五兆占法，依五行兆象断进退休咎", kind: "wuzhao" },
      { id: "taixuan", label: "太玄", subGroup: "古法象数", plainGuide: "西汉扬雄三进制《太玄经》八十一首与九赞，刻画事物九阶段盈虚演化", kind: "taixuan" },
      { id: "guice", label: "皇极轨策", subGroup: "古法象数", plainGuide: "结合轨策数、梅花体用与十二辟卦推演事体变化与应期", kind: "guice", searchAliases: "策数 轨数 万物数 周易数 梅花易数 体用 互卦 三要十应 元会运世" },
      { id: "xiaoliuren", label: "小六壬", subGroup: "速断小式", plainGuide: "三数掌诀速断（大安/留连/速喜/赤口/小吉/空亡），极简直看当下吉凶与走势", kind: "xiaoliuren", searchAliases: "掌诀 大安 留连 速喜 赤口 小吉 空亡" },
      { id: "xiaochengtu", label: "小成图", subGroup: "速断小式", plainGuide: "霍斐然九宫四象（阖辟往来）占法，不涉繁复五行，直以洛书宫象断事", kind: "xiaochengtu", searchAliases: "小成圖 股市卦" },
      { id: "feigong", label: "飞宫小奇门", subGroup: "速断小式", plainGuide: "精炼飞宫奇门速断局，快速锁定方位、门星与克应吉凶", kind: "feigong", searchAliases: "小奇门 飞宫" },
      { id: "jingjue", label: "荆诀", subGroup: "秘传数占", plainGuide: "古法荆诀占断体系，凭起课象数察微知著", kind: "jingjue" },
      { id: "shenyishu", label: "神易数", subGroup: "秘传数占", plainGuide: "以数起易、推演体用与断语的古传神易数占法", kind: "shenyishu" },
      { id: "geomancy", label: "地占", subGroup: "域外棋卜", plainGuide: "西方古典 16 卦盾牌图：四母起势、左右证人明局、法官定裁、调和者给解方", kind: "geomancy", searchAliases: "天文地占 护盾盘 判官 调和者 16图形 盾牌盘 四片盘 Hakata 异或表盘 Sikidy" },
      { id: "lingqi", label: "灵棋经", subGroup: "域外棋卜", plainGuide: "十二枚上中下三才棋子掷出 125 卦，对照古经卦辞直断吉凶得失", kind: "lingqijing", searchAliases: "靈棋 十二棋 灵棋卜 掷棋 棋卦 东方朔" },
    ],
  },
  { id: "aianalysis", label: "AI分析", group: "工具", icon: "ai", page: "ai" },
  { id: "planetarium", label: "天文馆", group: "工具", icon: "planetariumDome", page: "/lidian/planetarium" },
  {
    id: "calendar", label: "黄历", group: "工具", icon: "calendar", kind: "calendar",
    subtabs: [
      { id: "nongli", label: "农历", subGroup: "历法基础", plainGuide: "干支历、节气交节、月相与传统岁时节日一览", kind: "calendar", variant: "nongli" },
      { id: "huangli", label: "老黄历", subGroup: "日常宜忌", plainGuide: "每日宜忌、建除十二神、冲煞与十二时辰吉凶速览", kind: "calendar", variant: "huangli", searchAliases: "宜忌" },
      { id: "tongshu", label: "通书择日", subGroup: "专业日课", plainGuide: "董公、奇门叠数、三元玄空、三垣列宿等五派传统通书择吉", kind: "calendar", variant: "tongshu" },
      { id: "rizi", label: "日子馆", subGroup: "专业日课", plainGuide: "结合个人八字/用事条件的个性化好日子筛选馆", kind: "calendar", variant: "rizi", searchAliases: "个性化择日" },
    ],
  },
  {
    id: "cntradition",
    label: "辅助",
    group: "工具",
    icon: "scrollTools",
    kind: "auxiliary-gong12",
    subtabs: [
      { id: "guasym", label: "八卦类象", subGroup: "象数词典", plainGuide: "八卦人物、身体、器物、方位与生活万象速学速查", kind: "auxiliary-guasym", searchAliases: "卦象" },
      { id: "cuangong12", label: "十二串宫", subGroup: "象数词典", plainGuide: "太岁十二神串宫压运排布与吉凶象意查表", kind: "auxiliary-gong12", searchAliases: "十二宫" },
      { id: "pithy", label: "八字规则", subGroup: "命理口诀", plainGuide: "子平常用格局、刑冲合害与实战断语规则速查", kind: "auxiliary-pithy", searchAliases: "规则速查" },
    ],
  },
  { id: "xuanshi", label: "玄学史", group: "工具", icon: "scrollTools", page: "/xuanshi" },
  { id: "dianji", label: "典籍", group: "工具", icon: "book", page: "/dianji", entryHint: "186种古籍全文检索", helpKey: "dianji" },
  { id: "verify", label: "验证", group: "工具", icon: "success", page: "/lidian/verify", entryHint: "统计命题与事盘回访", helpKey: "verify" },
  { id: "astrochart3D", label: "3D星盘", group: "工具", icon: "celestialSphere", kind: "chart3d" },
  { id: "astrodata", label: "数据库", group: "工具", icon: "database", page: "/lidian/astrodata" },
  {
    id: "zeri",
    label: "择日",
    group: "工具",
    icon: "auspiciousDay",
    kind: "zeri",
    subtabs: [
      { id: "tianxing", label: "天星择日", subGroup: "常用择日", plainGuide: "按行星落座、相位与逻辑门扫描天象吉时窗口", kind: "zeri", searchAliases: "电子择日 征象搜索 选时 时间区间 逻辑门 征象 择时 选日子" },
      { id: "qimenzeri", label: "奇门择日", subGroup: "常用择日", plainGuide: "筛选奇门吉门、吉格与用神旺相的办事吉时", kind: "zeri" },
      { id: "huanglizeri", label: "黄历择日", subGroup: "常用择日", plainGuide: "按婚嫁、搬家、开业等传统用事批量筛查宜日", kind: "zeri" },
      { id: "bazizeri", label: "八字择日", subGroup: "常用择日", plainGuide: "组合四柱干支、喜用神与避冲条件挑选良辰", kind: "zeri" },
      { id: "taiyizeri", label: "太乙择日", subGroup: "三式星命", plainGuide: "以太乙主客算与无凶格条件扫描宏大吉期", kind: "zeri" },
      { id: "ziweizeri", label: "紫微择日", subGroup: "三式星命", plainGuide: "结合紫微吉星庙旺与四化引动筛查有利时辰", kind: "zeri" },
      { id: "liurengzeri", label: "六壬择日", subGroup: "三式星命", plainGuide: "按大六壬吉课、贵人顺行与三传清纯选时", kind: "zeri" },
      { id: "sanshizeri", label: "三式择日", subGroup: "三式星命", plainGuide: "奇门、太乙、六壬三式交集共振择时", kind: "zeri" },
      { id: "qizhengzeri", label: "七政择日", subGroup: "古典天星", plainGuide: "按七政四余恩用难仇与宿度吉象挑选时辰", kind: "zeri" },
      { id: "indiazeri", label: "印度择日", subGroup: "古典天星", plainGuide: "依印占星宿（Nakshatra）、五历（Panchang）与吉时择优", kind: "zeri" },
    ],
  },
];

/**
 * 一级入口的搜索词。能直达子页的别称由相应的子页声明。
 */
const MENU_KEYWORDS: Record<string, string> = {
  "astrochart": "占星 星盘 星盤 本命盘 natal chart 西洋占星 astrology astro 占星地图 ACG 星体地图 希腊星术 古典占星 寿命 界推运 12分度 主宰链 阿拉伯点 容许度",
  "direction": "星运 推运 次限 三限 主限 progressions 流年 大运 direction 主限法 太阳弧 波斯向运 法达星限 十年大运 黄道星释 行星弧 小限法 流年法 太阳返照 月亮返照 三分主星 Balbillus 赤纬推运 恒星推运 二次推运 行星年龄 129年系统 数字相位 月相推运 多重回归 关键点 回归轴 年龄推进点 星历",
  "bazi": "八字 四柱 子平 命理 bazi four pillars 生辰 排盘 命盘 盲派 滴天髓 大运 流年",
  "ziwei": "紫微 斗数 紫微斗数 ziwei 星曜 命盘 十二宫 飞星 大限 小限 流年 四化 命宫",
  "guolao": "七政 四余 七政四余 果老 星曜 宿度 qizheng guolao 政余 五星 果老星宗 二十八宿",
  "indiachart": [
    "印占 印度占星 吠陀 宿曜 Vedic jyotish india 分宫制 岁差 ayanamsa 月宿 nakshatra 北印 南印 东印 印度盘 分盘 vargas 十六分盘 D9 D10 D60 Vimshottari Yogini",
    "Ashtottari 大运 dasha KP 副星 Shadbala 沙宾力 Yoga 瑜伽 Gulika 上升 Lagna Muhurta Tajika Argala Gochara Prasna 副星虚点",
  ].join(" "),
  "auxchart": "辅盘 辅助盘",
  "relativechart": "合盘 关系盘",
  "shusuan": "数算 条文 起数",
  "mingother": "其他 命理",
  "sanshiunited": "三式 太乙奇门六壬 三式合一 六壬 奇门 太乙",
  "liureng": "六壬 大六壬 六壬神课 liuren 天地盘 四课 三传 九宗门 神煞 七政",
  "dunjia": "奇门 遁甲 奇门遁甲 qimen 时家奇门 年家奇门 刻家奇门 金函玉镜 法奇门",
  "guazhan": "六爻 卦占 周易 guazhan 纳甲 装卦 卜卦 摇卦",
  "taiyi": "太乙 太乙神数 taiyi 十六宫 主客定算",
  "jieqichart": "分至 节气 二分二至 jieqi 四季盘 二十四节气 节气盘",
  "fengshui": [
    "风水 堪舆 fengshui 阳宅 阴宅 罗盘 纳气盘 八卦阳宅 理气 八宅 大游年 东西四宅 门主灶 玄空 玄空飞星 兼向 替卦 三合 十二长生 水法 立向 黄泉 拨砂 穿山 透地 分金 金锁玉关 过路阴阳 乾坤国宝 龙门八局 紫白 紫白飞星 辅星水法 翻卦",
    "净阴净阳 纳甲 玄空大卦 六十四卦 卦运 形势 峦头 龙穴砂水向 择日 造命 太岁 三煞 岁破 坐向 元运 玄空六法 谈养吾 零正 雌雄 金龙 挨星 城门 命理派 以命配宅 罗经 三针 正针 中针 缝针 天池 圆图 补龙 相主 定穴 倒杖 五黄分运 兼向度界",
    "大玄空 单盘挨星 正神 零神 父母星 合局 反局 拨水入零堂 水破令星 上山下水 水龙 平洋 平洋龙 坐水骑龙 挟龙倚水 向水攀龙 息道 漏道 干水 支水 湖荡 曲水朝堂 化煞 改造化煞 形煞 气煞 枪煞 天堑煞 反弓煞 尖射煞 孤阳煞 孤阴煞 辐射煞 廉贞煞",
    "补偏救弊 镇物 石敢当 葫芦 六帝钱 黄黑煞 斗牛煞 交剑煞 紫黄毒药 阴神满地 令星煞 阳宅判断 峦头断 外六事 内六事 峤星 客星 飞太岁 选宅 室内凶局 用事 紫白择日 斗首 元辰 武财 廉子 贪狼 破鬼",
  ].join(" "),
  "tarot": "塔罗 牌阵 tarot 抽牌 78 张 雷诺曼 Lenormand 韦特 RWS 马赛 托特 Thoth 埃及塔罗 扑克占卜 大牌 小牌 权杖 圣杯 宝剑 星币 凯尔特十字 日课 逆位 宫廷牌 定局 计时",
  "cnyibu": "其他 易卜 大定神数 邵子",
  "aianalysis": "AI 分析 智能解读 analysis 解读 报告 挂载 大模型 问策",
  "planetarium": "天文馆 星空 天球 planetarium 星官 星座 三维 观星 星图 babylon",
  "calendar": "黄历 calendar 择吉 节气",
  "cntradition": "辅助 工具 断语 速查",
  "xuanshi": "玄学史 历史 时间线 xuanshi 史料 朝代 星象 天象 列传 地图 关系 二十四史 野载 正史 omen 玄史 中国玄学史 玄学史略",
  "dianji": "典籍 古籍 书库 经书 典藏 dianji classics 渊海子平 三命通会 滴天髓 影印 全文检索 Kanripo 维基文库",
  "verify": "验证 命题验证 统计 检验 verify Fisher 二项检验 预注册 依据 事盘回访 应验率",
  "astrochart3D": "3d 星盘 三维 天球 chart 立体 球面 星空 相位 映点 接纳 互容 围攻 夹宫 希腊点",
  "astrodata": "数据库 数据 典籍 astrodata 星表 资料 名人 命例 名人星盘 星盘库 案例库 出生数据 Rodden AstroDatabank 名人库 celebrity 星盘目录",
  "zeri": "择日 择吉 zeri",
};

/**
 * 29 主菜单（含独立观象/典籍/验证/数据库入口）。
 *
 * `keywords` 由 `MENU_KEYWORDS` 注入；其余字段保持字面量声明，便于与参考实现
 * 逐条比对 id / label / group / subtabs 顺序。
 */
export const TECHNIQUE_MENU: TechniqueMenuItem[] = DECLARED_MENU.map((item) => ({
  ...item,
  keywords: MENU_KEYWORDS[item.id] ?? "",
}));

export const MENU_GROUP_META: Record<MenuGroup, { tagline: string; icon: IconName }> = {
  "命": { tagline: "命理推演", icon: "natalWheel" },
  "卜": { tagline: "象数占卜", icon: "hexagram" },
  "工具": { tagline: "观象典籍", icon: "planetariumDome" },
  "内容与管理": { tagline: "内容典藏", icon: "book" },
};

export function menuGroups(): MenuGroup[] {
  return [...new Set(TECHNIQUE_MENU.map((item) => item.group))];
}
