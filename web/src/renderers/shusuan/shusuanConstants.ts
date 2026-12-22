import { menuById, workbenchTabs } from "../../design/workbench";

export interface ShuSuanBoardProps {
  chart: {
    kind: string;
    result?: unknown;
    name?: string;
    id?: string;
    calculationId?: string;
    calculatedAt?: string;
    coreVersion?: string;
    params?: unknown;
  };
  /** Active school/sub-tab routed from the top workbench tab bar (hides duplicate school bar). */
  variant?: string;
  hideSchoolBar?: boolean;
  /** Hide redundant mobile school combobox when outer result header already switches schools. */
  hideMobileSchoolBar?: boolean;
  resultViewIdentity?: number;
  onRecalculate?: (patch: Record<string, unknown>) => void;
  calculating?: boolean;
  onSelectSchool?: (school: ShuSuanSchool) => void;
  onWorkspaceOptionsChange?: (options: Record<string, string | number | boolean>) => void;
}

export type ShuSuanSchool =
  | "shaozi" // 邵子神数
  | "tieban" // 铁板神数
  | "fendjing" // 鬼谷分定经
  | "beiji" // 北极神数
  | "nanji" // 南极神数
  | "chunzi" // 蠢子数
  | "canping" // 邵子参评数
  | "heluo" // 河洛理数
  | "zhengchuan" // 神数正传
  | "zhengguan";

export interface TechniqueTabConfig {
  key: string;
  label: string;
}

export interface TechniqueConfig {
  pageTitle: string;
  infoTitle: string;
  infoSubTitle: string;
  serviceKey: string;
  moduleKey: string;
  techniqueLabel: string;
  showRail: boolean;
  tabs: TechniqueTabConfig[];
}

export const TECHNIQUE_CONFIG: Record<string, TechniqueConfig> = {
  shaozi: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "邵子、铁板、鬼谷与条文",
    serviceKey: "shaozi",
    moduleKey: "shusuan",
    techniqueLabel: "邵子神数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "pillars", label: "四柱" },
      { key: "digits", label: "起数" },
      { key: "text", label: "条文" },
    ],
  },
  tieban: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "铁板神数、扣入法与算盘打数",
    serviceKey: "tieban",
    moduleKey: "shusuan",
    techniqueLabel: "铁板神数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "pillars", label: "四柱" },
      { key: "core", label: "核心" },
      { key: "palaces", label: "宫位" },
      { key: "verses", label: "条文" },
      { key: "dayun", label: "大运" },
      { key: "framework", label: "框架" },
    ],
  },
  fendjing: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "鬼谷分定经、两头钳与古文断语",
    serviceKey: "fendjing",
    moduleKey: "shusuan",
    techniqueLabel: "鬼谷分定经",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "pillars", label: "四柱" },
      { key: "twoGan", label: "两头钳" },
      { key: "fate", label: "命格" },
      { key: "verses", label: "断语" },
    ],
  },
  beiji: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "北极神数、刻分与条文",
    serviceKey: "beiji",
    moduleKey: "shusuan",
    techniqueLabel: "北极神数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "yearHour", label: "年时" },
      { key: "queries", label: "条文" },
      { key: "search", label: "检索" },
      { key: "family", label: "家亲" },
      { key: "fortune", label: "财官" },
      { key: "dayun", label: "大运" },
    ],
  },
  nanji: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "南极神数、宫部与条文",
    serviceKey: "nanji",
    moduleKey: "shusuan",
    techniqueLabel: "南极神数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "pillars", label: "四柱" },
      { key: "palaceText", label: "宫部" },
      { key: "queryText", label: "查询" },
      { key: "dayun", label: "大运" },
      { key: "password", label: "密码" },
      { key: "divine", label: "星图" },
    ],
  },
  chunzi: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "蠢子数、宿度与诗词候选",
    serviceKey: "chunzi",
    moduleKey: "shusuan",
    techniqueLabel: "蠢子数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "pillars", label: "四柱" },
      { key: "codes", label: "代码" },
      { key: "analysis", label: "解析" },
      { key: "candidates", label: "候选" },
      { key: "lookup", label: "查询" },
      { key: "search", label: "检索" },
    ],
  },
  canping: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "邵子参评数、金锁银匙与条文",
    serviceKey: "canping",
    moduleKey: "shusuan",
    techniqueLabel: "邵子参评数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "info", label: "命盘信息" },
      { key: "dayun", label: "大运岁运" },
      { key: "liunian", label: "流年" },
    ],
  },
  heluo: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "河洛理数、先后天卦与爻辞",
    serviceKey: "heluo",
    moduleKey: "shusuan",
    techniqueLabel: "河洛理数",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "detail", label: "起卦详情" },
      { key: "xiantian", label: "先天卦" },
      { key: "houtian", label: "后天卦" },
      { key: "dayun", label: "大运流年" },
    ],
  },
  zhengchuan: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "神数正传、铁板邵子大定与条文",
    serviceKey: "zhengchuan",
    moduleKey: "shusuan",
    techniqueLabel: "神数正传",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "school", label: "流派推演" },
      { key: "verses", label: "正传条文" },
    ],
  },
  zhengguan: {
    pageTitle: "数算",
    infoTitle: "数算信息",
    infoSubTitle: "神数正传、铁板邵子大定与条文",
    serviceKey: "zhengchuan",
    moduleKey: "shusuan",
    techniqueLabel: "神数正传",
    showRail: true,
    tabs: [
      { key: "overview", label: "概览" },
      { key: "school", label: "流派推演" },
      { key: "verses", label: "正传条文" },
    ],
  },
};

export const SCHOOL_NAV = workbenchTabs(menuById("shusuan"))
  .map(({ id, label, kind }) => ({ id: id as ShuSuanSchool, label, kindKey: kind ?? id }));

export type ShuSuanInfoTab = string;

const PALACE_ORDER = [
  "命宮",
  "兄弟宮",
  "夫妻宮",
  "子女宮",
  "財帛宮",
  "疾厄宮",
  "遷移宮",
  "交友宮",
  "官祿宮",
  "田宅宮",
  "福德宮",
  "父母宮",
];

const DEFAULT_PALACE_VERSES: Record<string, { branch: string; number: string; verse: string; category: string }> = {
  命宮: { branch: "子", number: "0033", verse: "和气景象人有乐意，文星高照富贵双全", category: "综合" },
  兄弟宮: { branch: "亥", number: "3820", verse: "兄弟六人先损其一，各自成家立业有成", category: "兄弟" },
  夫妻宮: { branch: "戌", number: "3011", verse: "夫别阳阁去于愁泪，良缘天定白首同心", category: "夫妻" },
  子女宮: { branch: "酉", number: "2754", verse: "童子五六崇是香芬物辉，兰玉盈阶光耀门第", category: "子女" },
  財帛宮: { branch: "申", number: "6086", verse: "轮辐财来安居顺利，积玉堆金财源广进", category: "财运" },
  疾厄宮: { branch: "未", number: "3374", verse: "病入膏肓屋翳难治，阴阳调和保寿康泰", category: "健康" },
  遷移宮: { branch: "午", number: "1604", verse: "为人依本分，言行两无亏，出门得贵相助", category: "迁移" },
  交友宮: { branch: "巳", number: "0687", verse: "道路从征我暗尘隔江，知己相逢共谋宏图", category: "交友" },
  官祿宮: { branch: "辰", number: "6156", verse: "科崇之年名必高列，平步青云职掌权威", category: "事业" },
  田宅宮: { branch: "卯", number: "0833", verse: "有梯有板高楼直上不难，基业长青置产丰厚", category: "田宅" },
  福德宮: { branch: "寅", number: "0907", verse: "独坐黄昏谁是伴，紫薇花是紫微郎，清闲安乐", category: "福德" },
  父母宮: { branch: "丑", number: "2087", verse: "壬事靡荡不违将父，椿萱并茂长寿无疆", category: "父母" },
};

export function asRecord(val: unknown): Record<string, unknown> {
  return val && typeof val === "object" ? (val as Record<string, unknown>) : {};
}
