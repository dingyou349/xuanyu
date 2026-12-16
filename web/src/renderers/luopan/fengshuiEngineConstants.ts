/**
 * 风水 · 户型纳气画布与二十派罗盘理气工作台的文字常量与设置持久化。
 * 逐字保留原版 FengShuiMain.js 常量口径（金标比对见 parity 测试 meta.uiConstants）。
 */

export const LIQI_SCHOOLS = [
  "bazhai", "xuankong", "sanhe", "jinsuo", "qiankun", "zibai", "fuxing", "jingyin", "dagua", "xingshi", "zeri",
  "liufa", "mingli", "luopan", "daxuankong", "shuilong", "huasha", "zhaiduan",
];

export const MODE_OPTIONS = [
  { value: "naqi", label: "纳气盘法" },
  { value: "bagua", label: "八卦阳宅法" },
];

export const SCHOOL_GROUPS = [
  {
    label: "户型图阳宅（标注）",
    items: [
      { value: "naqi", label: "纳气盘法" },
      { value: "bagua", label: "八卦阳宅法" },
    ],
  },
  {
    label: "理气起盘（罗盘）",
    items: [
      { value: "bazhai", label: "八宅 · 大游年" },
      { value: "xuankong", label: "玄空飞星" },
      { value: "sanhe", label: "三合 · 十二长生水法" },
      { value: "jinsuo", label: "金锁玉关" },
      { value: "qiankun", label: "乾坤国宝" },
      { value: "zibai", label: "紫白飞星" },
      { value: "liufa", label: "玄空六法 · 谈养吾" },
      { value: "daxuankong", label: "大玄空 · 单盘挨星" },
    ],
  },
  {
    label: "罗盘 · 命理",
    items: [
      { value: "luopan", label: "综合罗经 · 三针分层" },
      { value: "mingli", label: "命理派 · 以命配宅" },
    ],
  },
  {
    label: "水法 · 翻卦",
    items: [
      { value: "shuilong", label: "水龙 · 平洋水法" },
      { value: "fuxing", label: "辅星水法 · 翻卦九星" },
      { value: "jingyin", label: "净阴净阳 · 纳甲水法" },
    ],
  },
  {
    label: "改造 · 化煞 · 宅断",
    items: [
      { value: "huasha", label: "改造化煞 · 形煞/气煞" },
      { value: "zhaiduan", label: "阳宅判断 · 三方合参" },
    ],
  },
  {
    label: "易卦 · 形势 · 择日",
    items: [
      { value: "dagua", label: "玄空大卦 · 六十四卦" },
      { value: "xingshi", label: "形势 · 龙穴砂水向" },
      { value: "zeri", label: "择日 · 年神/造命" },
    ],
  },
];

export const FILTERS = [
  { key: "all", label: "全部" },
  { key: "ok", label: "位置合适" },
  { key: "wind-bad", label: "气位冲突" },
  { key: "water-bad", label: "水位冲突" },
  { key: "unknown", label: "未定位" },
];

export const TIPS = [
  "楼门朝向以卫星地图为准，门内朝门外，记录真北角度。",
  "家门方向在户型图上画出，令两箭头平行后再判定。",
  "房屋主体以矩形为准，扩大范围导致空缺大于实体时不再扩大。",
  "盘心放在太极点，八方颜色与数字即可判断气位与水位。",
];

export const BAGUA_TIPS = [
  "先框选房屋（盘心＝整层正中／太极点），再填一个「正北方向」度数即可起盘。",
  "点左栏角色或格局，再到户型图上点对应位置，自动判卦，无需填表。",
  "成員以「在家中的名分」为准：有子女＝父/母，未婚长子女＝长子/长女，依兄姐婚况顺延。",
  "卦象、应期、升降、四类象吉凶都会自动在右侧「卦象」面板生成。",
];

export const MEMBER_RULE = "成員以在家中的「名分」定卦（传统八卦阳宅法）：① 有子女→父(乾)/母(坤)（含已婚之夫/妻、未婚生子、离婚有子）；② 未婚第一子/女→长子(震)/长女(巽)；③ 自己未婚、上有 1 个未婚兄/姐→次子(坎)/次女(离)；④ 上有 2 个未婚兄/姐→三子(艮)/三女(兑)；⑤ 兄姐婚嫁后排序顺延（如姐出嫁，次女升长女）；⑥ 子女多于三者「三个一组」循环对应 1·4 / 2·5 / 3·6（即第 4 子当长子、第 4 女当长女）。";

export const BAGUA_METHODS = [
  "取卦法：名在上（人在家名分之本命卦）× 位在下（卧房在整层正中·太极点所看的方位卦）→ 得一 64 卦，依此卦之卦象读断其人事吉凶。",
  "成員定義：有子女＝父(乾)/母(坤)；未婚第一子女＝长子(震)/长女(巽)；自己未婚、上有 1 未婚兄/姐＝次子(坎)/次女(离)，上有 2 个＝三子(艮)/三女(兑)；兄姐婚嫁后顺延。",
  "三个一组：子女多于三者按 1·4 / 2·5 / 3·6 循环对应——第 4 子当长子、第 4 女当长女，以此类推。",
  "四个儿子之源：夫命有二子、妻命有二子，合为四子，故子或貌似父、或貌似母（命理统计之经验）。",
  "成格逢三：3 天~3 月起效、3 月~3 年、最慢 6 年成格；凶宅多在第三年应灾（皆“三”字出头）。",
  "形神论：名＝位（同卦）主家和万事兴；居父母位者心态早熟（男居西北乾多晚婚）。",
  "排位升降：父1 母2 长子3 长女4 次子5 次女6 三子7 三女8——居较长位则升官发财/婚期提前，居较幼位则延后。",
  "四类象：厨房＝刀象（此卦家人易血光，宜调灶口避正向）；厕所＝浊气（此卦家人易气病/破财/口舌）；客厅＝客象（聚少离多）；卧房＝即宫位（在此排 64 卦）。",
  "缺角断法：缺角超过三分之一，则该卦位对应之家人待不住此宅（如西南缺→母待不住）；宜先补全为方正再从中心测向。",
  "一层一论断：只计睡人之层；一层有厨房、另层睡人无厨房，则只算睡人那层。",
  "方位特法：东南角(巽)宜嫁女、代表无婚之女将很快出嫁；西北角(乾)为夫妻一世之位，缺则难得丈夫助力；求子东往北主生男、东往南主生女；床位脚朝吉（延年）方利健康。",
  "三代同堂：长子娶媳后父母退位、住三子之位（天山遁/屯，退隐之象），以子女之耐心奉养父母即为孝。",
];

export const CENTER_OPTIONS = [
  { value: "house", label: "房屋中心" },
  { value: "door", label: "入户门" },
  { value: "custom", label: "自定义点" },
  { value: "marker", label: "选中标记" },
];

export const PERIOD_OPTIONS = [
  { value: "current", label: "1964-2044" },
  { value: "reversed", label: "2044-2124" },
];

export const TAG_LABEL: Record<string, string> = {
  auspicious: "吉",
  mild: "小吉",
  neutral: "中性",
  caution: "宜慎",
};

const SETTINGS_KEY = "horosa.fengshui.settings.v1";

export function loadFengshuiSettings(): { school: string; diskSkin: string } {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}");
    const rec = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    // 对齐原版 FengShuiMain（默认 school: 'naqi'）：首次进入即落在真实纳气盘工作台。
    const school = typeof rec.school === "string" && rec.school ? rec.school : "naqi";
    const diskSkin = typeof rec.diskSkin === "string" && rec.diskSkin ? rec.diskSkin : "draw";
    return { school, diskSkin };
  } catch {
    return { school: "naqi", diskSkin: "draw" };
  }
}

export function saveFengshuiSettings(patch: { school?: string; diskSkin?: string }): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...loadFengshuiSettings(), ...patch }));
  } catch {
    /* 隐私模式忽略 */
  }
}
