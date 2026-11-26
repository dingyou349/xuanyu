/**
 * 二十四节气视觉运行时。
 *
 * 设计口径（designs/solar-terms）：节气不是四套换肤，而是同一套「气」的连续色序 ——
 * 四季各占一个色域，每个节气在所属季节内做明度与色相微偏移。因此这里只维护
 * 一张 24 行的数据表（主色 / 辅助色 / 月令 / 辟卦漂移 / 一句节气寄语），
 * 运行时把「当前节气」解析出来，写到根元素的 data-term / data-season 与
 * --xy-term-* 变量上，CSS 只消费变量，不再出现任何节气分支。
 *
 * 时刻来源：交节时刻必须实算，不用近似日。前端用 lunar-javascript 求当前所处节气
 * （与 baziJiedelta.ts 同一口径，东八区本地时刻）。每个节气再按交节进度细分
 * 初候 / 二候 / 三候，构成完整的七十二候。
 *
 * 时令偏好：`auto` 随实算交节流转，`pinned` 驻留品鉴指定节气，`quiet` 静默素雅；
 * 偏好持久化在 localStorage，并通过 window 事件广播给所有消费方。
 */
import { Solar } from "lunar-javascript";

export type SeasonId = "spring" | "summer" | "autumn" | "winter";

export interface SeasonMeta {
  id: SeasonId;
  /** 单字季名，用于表盘与印章式眉标。 */
  glyph: string;
  name: string;
  /** 五行 */
  element: string;
  /** 方位 */
  direction: string;
  /** 色域基色（纸档）。墨夜档在此基础上提明度，只做描边与点。 */
  base: string;
  /** 一句气质描述 */
  tone: string;
}

export const SEASONS: Record<SeasonId, SeasonMeta> = {
  spring: { id: "spring", glyph: "春", name: "春 · 木", element: "木", direction: "东", base: "#41684F", tone: "生发 · 条达" },
  summer: { id: "summer", glyph: "夏", name: "夏 · 火", element: "火", direction: "南", base: "#A65330", tone: "极盛 · 炎上" },
  autumn: { id: "autumn", glyph: "秋", name: "秋 · 金", element: "金", direction: "西", base: "#8A6A22", tone: "收敛 · 肃降" },
  winter: { id: "winter", glyph: "冬", name: "冬 · 水", element: "水", direction: "北", base: "#2C4A5C", tone: "藏养 · 润下" },
};

/** 七十二候中的一候：1 = 初候，2 = 二候，3 = 三候。 */
export interface PentadInfo {
  order: 1 | 2 | 3;
  label: "初候" | "二候" | "三候";
  /** 当令物候名，如「玄鸟至」「雷乃发声」「始电」。 */
  name: string;
}

/** 时令偏好模式：自动流转 / 驻留品鉴 / 静默素雅。 */
export type SolarTermMode = "auto" | "pinned" | "quiet";

export interface SolarTermPreference {
  /** auto: 随实算交节流转（默认）；pinned: 驻留品鉴指定节气；quiet: 静默素雅（关闭宣彩晕染）。 */
  mode: SolarTermMode;
  /** mode === "pinned" 时生效的节气名。 */
  pinnedTermName: string | null;
}

export const SOLAR_TERM_PREF_STORAGE_KEY = "horosa.solar-term.pref";
export const SOLAR_TERM_PREF_EVENT = "horosa:solar-term-pref-changed";

const DEFAULT_PREFERENCE: SolarTermPreference = { mode: "auto", pinnedTermName: null };

export interface SolarTermDef {
  /** 节气名，必须与 lunar-javascript 的 getName() 一致。 */
  name: string;
  /** 0 = 立春，按太阳黄经顺序排列，用于表盘刻度。 */
  index: number;
  season: SeasonId;
  /** 月令，如「寅月」。 */
  month: string;
  /** 月令辟卦名（十二消息卦）。 */
  hexagram: string;
  /** 辟卦六爻，自下而上，1 为阳。 */
  lines: readonly number[];
  /** 当令主色（纸档）。 */
  accent: string;
  /** 同色系的浅色，用于底纹与软描边。 */
  soft: string;
  /** 中国传统色雅称，用于时令卡与外观品鉴面板。 */
  traditionalColor: string;
  /** 七十二候：本节气的初候 / 二候 / 三候物候名。 */
  pentads: readonly [string, string, string];
  /** 界面中的角色说明，仅供设计审阅，不渲染。 */
  role: string;
  /** 节气寄语：空态与节气卡的开场白。 */
  motto: string;
}

/** 十二消息卦：月令 → 卦名与六爻（自下而上）。 */
const HEXAGRAMS: Record<string, { name: string; lines: readonly number[] }> = {
  寅月: { name: "泰", lines: [1, 1, 1, 0, 0, 0] },
  卯月: { name: "大壮", lines: [1, 1, 1, 1, 0, 0] },
  辰月: { name: "夬", lines: [1, 1, 1, 1, 1, 0] },
  巳月: { name: "乾", lines: [1, 1, 1, 1, 1, 1] },
  午月: { name: "姤", lines: [0, 1, 1, 1, 1, 1] },
  未月: { name: "遁", lines: [0, 0, 1, 1, 1, 1] },
  申月: { name: "否", lines: [0, 0, 0, 1, 1, 1] },
  酉月: { name: "观", lines: [0, 0, 0, 0, 1, 1] },
  戌月: { name: "剥", lines: [0, 0, 0, 0, 0, 1] },
  亥月: { name: "坤", lines: [0, 0, 0, 0, 0, 0] },
  子月: { name: "复", lines: [1, 0, 0, 0, 0, 0] },
  丑月: { name: "临", lines: [1, 1, 0, 0, 0, 0] },
};

/** 24 节气表：颜色取自 designs/solar-terms Seasons 画板的 24 行色值表；七十二候取通行物候历。 */
type SolarTermSeed = Omit<SolarTermDef, "hexagram" | "lines">;

const TERM_SEEDS: readonly SolarTermSeed[] = [
  { name: "立春", index: 0, season: "spring", month: "寅月", accent: "#41684F", soft: "#C8D5C6", traditionalColor: "松柏青", pentads: ["东风解冻", "蛰虫始振", "鱼陟负冰"], role: "顶栏节气标识 · hero 眉标", motto: "一岁之始，先立起这一年的意思。" },
  { name: "雨水", index: 1, season: "spring", month: "寅月", accent: "#3E6350", soft: "#C4D2C4", traditionalColor: "若竹青", pentads: ["獭祭鱼", "候雁北", "草木萌动"], role: "节气进度轨", motto: "天一生水，草木得气而萌芽。" },
  { name: "惊蛰", index: 2, season: "spring", month: "卯月", accent: "#3A5E4E", soft: "#BFD0C2", traditionalColor: "青矾绿", pentads: ["桃始华", "仓庚鸣", "鹰化为鸠"], role: "节气进度轨", motto: "蛰虫始振，该动的都会动起来。" },
  { name: "春分", index: 3, season: "spring", month: "卯月", accent: "#365A48", soft: "#BACDBC", traditionalColor: "竹青", pentads: ["玄鸟至", "雷乃发声", "始电"], role: "主色 · 春分盘", motto: "昼夜均分，分寸感是最好的运。" },
  { name: "清明", index: 4, season: "spring", month: "辰月", accent: "#325544", soft: "#B5C9B6", traditionalColor: "苍翠", pentads: ["桐始华", "田鼠化为鴽", "虹始见"], role: "主色 · 清明盘", motto: "气清景明，看得清才走得稳。" },
  { name: "谷雨", index: 5, season: "spring", month: "辰月", accent: "#2E503F", soft: "#B0C4B0", traditionalColor: "石绿", pentads: ["萍始生", "鸣鸠拂其羽", "戴胜降于桑"], role: "春末过渡", motto: "雨生百谷，春事到这里收尾。" },
  { name: "立夏", index: 6, season: "summer", month: "巳月", accent: "#A65330", soft: "#E9C8B4", traditionalColor: "赭石", pentads: ["蝼蝈鸣", "蚯蚓出", "王瓜生"], role: "夏季节气标识", motto: "万物至此皆长大，可以放开手脚。" },
  { name: "小满", index: 7, season: "summer", month: "巳月", accent: "#A85B34", soft: "#EACCB8", traditionalColor: "檀朱", pentads: ["苦菜秀", "靡草死", "麦秋至"], role: "节气进度轨", motto: "小得盈满，未满是余地。" },
  { name: "芒种", index: 8, season: "summer", month: "午月", accent: "#AA6238", soft: "#EBD0BC", traditionalColor: "绛朱", pentads: ["螳螂生", "鵙始鸣", "反舌无声"], role: "节气进度轨", motto: "有芒之谷可种，忙的是收也种。" },
  { name: "夏至", index: 9, season: "summer", month: "午月", accent: "#AC693C", soft: "#ECD4C1", traditionalColor: "朱膘", pentads: ["鹿角解", "蜩始鸣", "半夏生"], role: "主色 · 夏至盘", motto: "阳气至极，一阴已自地底生。" },
  { name: "小暑", index: 10, season: "summer", month: "未月", accent: "#AE7040", soft: "#EDD8C5", traditionalColor: "赤金", pentads: ["温风至", "蟋蟀居壁", "鹰始鸷"], role: "主色 · 小暑盘", motto: "暑气渐盛，宜静、宜缓、宜养。" },
  { name: "大暑", index: 11, season: "summer", month: "未月", accent: "#B07744", soft: "#EEDCC9", traditionalColor: "驼褐", pentads: ["腐草为萤", "土润溽暑", "大雨时行"], role: "夏末过渡", motto: "热到极处，也就在换气了。" },
  { name: "立秋", index: 12, season: "autumn", month: "申月", accent: "#8A6A22", soft: "#DFD3AF", traditionalColor: "秋香", pentads: ["凉风至", "白露降", "寒蝉鸣"], role: "秋季节气标识", motto: "凉风至，一叶落而知收。" },
  { name: "处暑", index: 13, season: "autumn", month: "申月", accent: "#8E6E26", soft: "#E1D5B2", traditionalColor: "黄栌", pentads: ["鹰乃祭鸟", "天地始肃", "禾乃登"], role: "节气进度轨", motto: "暑气止，心也该收一收。" },
  { name: "白露", index: 14, season: "autumn", month: "酉月", accent: "#92722A", soft: "#E3D7B5", traditionalColor: "缃叶", pentads: ["鸿雁来", "玄鸟归", "群鸟养羞"], role: "节气进度轨", motto: "露凝而白，细微处见分晓。" },
  { name: "秋分", index: 15, season: "autumn", month: "酉月", accent: "#96762E", soft: "#E5D9B8", traditionalColor: "槐黄", pentads: ["雷始收声", "蛰虫坯户", "水始涸"], role: "主色 · 秋分盘", motto: "昼夜再均，得与失一并看清。" },
  { name: "寒露", index: 16, season: "autumn", month: "戌月", accent: "#9A7A32", soft: "#E7DBBB", traditionalColor: "柘黄", pentads: ["鸿雁来宾", "雀入大水为蛤", "菊有黄华"], role: "主色 · 寒露盘", motto: "露气寒，宜藏锋，不宜争先。" },
  { name: "霜降", index: 17, season: "autumn", month: "戌月", accent: "#9E7E36", soft: "#E9DDBE", traditionalColor: "栗壳", pentads: ["豺乃祭兽", "草木黄落", "蛰虫咸俯"], role: "秋末过渡", motto: "霜始降，能落定的都要落定。" },
  { name: "立冬", index: 18, season: "winter", month: "亥月", accent: "#2C4A5C", soft: "#B8C8D0", traditionalColor: "玄青", pentads: ["水始冰", "地始冻", "雉入大水为蜃"], role: "冬季节气标识", motto: "水始冰，把力气收进根里。" },
  { name: "小雪", index: 19, season: "winter", month: "亥月", accent: "#305064", soft: "#BDCBD3", traditionalColor: "黛蓝", pentads: ["虹藏不见", "天气上升", "闭塞成冬"], role: "节气进度轨", motto: "阳气藏，天地不通，正是自守时。" },
  { name: "大雪", index: 20, season: "winter", month: "子月", accent: "#34566C", soft: "#C2CED6", traditionalColor: "群青", pentads: ["鹖鴠不鸣", "虎始交", "荔挺出"], role: "节气进度轨", motto: "雪盛，地下已有微阳在动。" },
  { name: "冬至", index: 21, season: "winter", month: "子月", accent: "#385C74", soft: "#C7D1D9", traditionalColor: "霁青", pentads: ["蚯蚓结", "麋角解", "水泉动"], role: "主色 · 冬至盘 · 墨夜档", motto: "一阳始生，从最长的夜里起第一个念。" },
  { name: "小寒", index: 22, season: "winter", month: "丑月", accent: "#3C627C", soft: "#CCD4DC", traditionalColor: "靛青", pentads: ["雁北乡", "鹊始巢", "雉始雊"], role: "主色 · 小寒盘", motto: "冷到要紧处，反而离春天最近。" },
  { name: "大寒", index: 23, season: "winter", month: "丑月", accent: "#406880", soft: "#D1D7DF", traditionalColor: "缥碧", pentads: ["鸡始乳", "征鸟厉疾", "水泽腹坚"], role: "年末过渡", motto: "岁之余，宜收尾，不宜另起炉灶。" },
];

export const SOLAR_TERMS: readonly SolarTermDef[] = TERM_SEEDS.map((item) => {
  const hexagram = HEXAGRAMS[item.month];
  return { ...item, hexagram: hexagram.name, lines: hexagram.lines };
});

const BY_NAME = new Map(SOLAR_TERMS.map((item) => [item.name, item]));

export function solarTermByName(name: string | null | undefined): SolarTermDef | null {
  if (!name) return null;
  return BY_NAME.get(name.trim()) ?? null;
}

export interface SolarTermState {
  /** 当前所处节气。 */
  current: SolarTermDef;
  /** 下一个节气。 */
  next: SolarTermDef;
  /** 本节气交节时刻（本地时间）；驻留态没有真实交节时刻，为 null。 */
  startedAt: Date | null;
  /** 下一个节气交节时刻（本地时间）；驻留态没有真实交节时刻，为 null。 */
  nextAt: Date | null;
  /** 已进入本节气的天数（第 1 天 = 交节当天）。 */
  dayInto: number;
  /** 本节气总天数。 */
  spanDays: number;
  /** 0..1，本节气进度。 */
  progress: number;
  /** 本节气内的当令物候（初候 / 二候 / 三候）。 */
  pentad: PentadInfo;
  /** 是否处于离线兜底态（未实算交节时刻）。 */
  isFallback: boolean;
  /** 是否驻留品鉴指定节气（交节时刻置空，不挂其它节气的时间）。 */
  isPinned: boolean;
  season: SeasonMeta;
}

const FALLBACK_DATE = { year: 2026, month: 3, day: 20 };

function localSolar(date: Date) {
  return Solar.fromYmdHms(
    date.getFullYear(),
    date.getMonth() + 1,
    date.getDate(),
    date.getHours(),
    date.getMinutes(),
    date.getSeconds(),
  );
}

function toDate(solar: { getYear(): number; getMonth(): number; getDay(): number; getHour(): number; getMinute(): number; getSecond(): number }): Date {
  return new Date(
    solar.getYear(),
    solar.getMonth() - 1,
    solar.getDay(),
    solar.getHour(),
    solar.getMinute(),
    solar.getSecond(),
  );
}

/** 按本节气进度分候：前三之一为初候，中三之一为二候，其余为三候。 */
export function pentadForProgress(term: SolarTermDef, progress: number): PentadInfo {
  const order: 1 | 2 | 3 = progress < 1 / 3 ? 1 : progress < 2 / 3 ? 2 : 3;
  const label = order === 1 ? "初候" : order === 2 ? "二候" : "三候";
  return { order, label, name: term.pentads[order - 1] };
}

/**
 * 解析某个时刻所处的节气。求交节时刻失败时返回 null（离线/数据域外），
 * 由调用方回退到 fallbackSolarTerm()，但不伪造时刻。
 */
export function resolveSolarTerm(date: Date = new Date()): SolarTermState | null {
  try {
    const lunar = localSolar(date).getLunar();
    const prev = lunar.getPrevJieQi(true);
    const next = lunar.getNextJieQi(true);
    if (!prev || !next) return null;
    const current = solarTermByName(prev.getName());
    const nextTerm = solarTermByName(next.getName());
    if (!current || !nextTerm) return null;
    const startedAt = toDate(prev.getSolar());
    const nextAt = toDate(next.getSolar());
    const spanMs = nextAt.getTime() - startedAt.getTime();
    const intoMs = Math.max(0, date.getTime() - startedAt.getTime());
    const progress = spanMs > 0 ? Math.min(1, intoMs / spanMs) : 0;
    return {
      current,
      next: nextTerm,
      startedAt,
      nextAt,
      dayInto: Math.floor(intoMs / 86400000) + 1,
      spanDays: Math.max(1, Math.round(spanMs / 86400000)),
      progress,
      pentad: pentadForProgress(current, progress),
      isFallback: false,
      isPinned: false,
      season: SEASONS[current.season],
    };
  } catch {
    return null;
  }
}

/** 离线兜底：按公历月日落在春分，色域仍可用，但事务层不展示交节时刻。 */
export function fallbackSolarTerm(): SolarTermState {
  const current = solarTermByName("春分") ?? SOLAR_TERMS[FALLBACK_DATE.month];
  return {
    current,
    next: solarTermByName("清明") ?? current,
    startedAt: new Date(FALLBACK_DATE.year, FALLBACK_DATE.month - 1, FALLBACK_DATE.day, 11, 6, 0),
    nextAt: new Date(FALLBACK_DATE.year, FALLBACK_DATE.month - 1, FALLBACK_DATE.day + 15, 22, 39, 0),
    dayInto: 1,
    spanDays: 15,
    progress: 0,
    pentad: pentadForProgress(current, 0),
    isFallback: true,
    isPinned: false,
    season: SEASONS[current.season],
  };
}

/** 读取时令偏好；损坏、未知或指向不存在的节气名时归一为 auto。 */
export function readSolarTermPref(): SolarTermPreference {
  if (typeof window === "undefined") return { ...DEFAULT_PREFERENCE };
  try {
    const raw = window.localStorage.getItem(SOLAR_TERM_PREF_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFERENCE };
    const parsed = JSON.parse(raw) as Partial<SolarTermPreference>;
    const mode: SolarTermMode = parsed.mode === "pinned" || parsed.mode === "quiet" ? parsed.mode : "auto";
    const pinnedTerm = mode === "pinned" ? solarTermByName(parsed.pinnedTermName) : null;
    return { mode: mode === "pinned" && !pinnedTerm ? "auto" : mode, pinnedTermName: pinnedTerm?.name ?? null };
  } catch {
    return { ...DEFAULT_PREFERENCE };
  }
}

/** 写入时令偏好并广播变更，供全站 hook 同一帧刷新。 */
export function saveSolarTermPref(pref: SolarTermPreference): void {
  const pinnedTerm = pref.mode === "pinned" ? solarTermByName(pref.pinnedTermName) : null;
  const normalized: SolarTermPreference = {
    mode: pref.mode === "pinned" && !pinnedTerm ? "auto" : pref.mode,
    pinnedTermName: pinnedTerm?.name ?? null,
  };
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SOLAR_TERM_PREF_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent(SOLAR_TERM_PREF_EVENT, { detail: normalized }));
  } catch {}
}

/**
 * 解析「当前应呈现的节气」：auto / quiet 跟随实算交节，pinned 驻留指定节气。
 * 驻留态不伪造交节时刻：时刻字段置 null、进度归零并取该节气初候，
 * 避免把实算出来的另一个节气的交节时刻挂在驻留节气名下。
 */
export function readEffectiveSolarTerm(
  date: Date = new Date(),
  pref: SolarTermPreference = readSolarTermPref(),
): SolarTermState {
  const real = resolveSolarTerm(date) ?? fallbackSolarTerm();
  if (pref.mode !== "pinned" || !pref.pinnedTermName) return real;
  const current = solarTermByName(pref.pinnedTermName);
  if (!current) return real;
  const next = SOLAR_TERMS[(current.index + 1) % SOLAR_TERMS.length];
  return {
    ...real,
    current,
    next,
    startedAt: null,
    nextAt: null,
    dayInto: 1,
    spanDays: 15,
    progress: 0,
    pentad: pentadForProgress(current, 0),
    isPinned: true,
    season: SEASONS[current.season],
  };
}

/** 墨夜档：季节色提明度后只用于描边与点，不做大面填充。 */
function liftForInk(hex: string): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  const mix = (channel: number) => Math.round(channel + (255 - channel) * 0.44);
  return "#" + [mix(r), mix(g), mix(b)].map((channel) => channel.toString(16).padStart(2, "0")).join("").toUpperCase();
}

function alpha(hex: string, percent: number): string {
  const value = hex.replace("#", "");
  const r = parseInt(value.slice(0, 2), 16);
  const g = parseInt(value.slice(2, 4), 16);
  const b = parseInt(value.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${percent})`;
}

/**
 * 把节气写进根元素：data-term / data-season / data-term-mode 供 CSS 分支，
 * --xy-term-* 供样式取色。同一个函数同时被主题切换和日期滚动调用，
 * 保证两档主题下当令色一致可读；quiet 模式把 hero 宣彩晕染降为透明。
 */
export function applySolarTermTheme(
  state: SolarTermState,
  target: HTMLElement = document.documentElement,
  options: { isDark?: boolean; mode?: SolarTermMode } = {},
) {
  const isDark = options.isDark ?? target.getAttribute("data-horosa-appearance") === "dark";
  const mode = options.mode ?? readSolarTermPref().mode;
  const accent = isDark ? liftForInk(state.current.accent) : state.current.accent;
  const softSource = isDark ? liftForInk(state.current.soft) : state.current.soft;
  target.setAttribute("data-term", state.current.name);
  target.setAttribute("data-season", state.current.season);
  target.setAttribute("data-term-mode", mode);
  target.style.setProperty("--xy-term-accent", accent);
  target.style.setProperty("--xy-term-soft", softSource);
  target.style.setProperty("--xy-term-wash", alpha(accent, isDark ? 0.16 : 0.1));
  target.style.setProperty(
    "--xy-term-wash-hero",
    mode === "quiet" ? "transparent" : alpha(accent, isDark ? 0.14 : 0.18),
  );
  target.style.setProperty("--xy-term-line", alpha(accent, isDark ? 0.38 : 0.28));
  target.style.setProperty("--xy-season-accent", isDark ? liftForInk(state.season.base) : state.season.base);
}

/** 供 React 层使用：一次解析 + 写入，返回可渲染的状态。 */
export function readSolarTerm(date: Date = new Date()): SolarTermState {
  return resolveSolarTerm(date) ?? fallbackSolarTerm();
}

const MONTH_LABEL = ["正", "二", "三", "四", "五", "六", "七", "八", "九", "十", "冬", "腊"];

/** 「春分 · 卯月 / 木气当令 · 昼夜均分」里的月令一行。 */
export function seasonHeadline(state: SolarTermState): string {
  return `${state.current.name} · ${state.current.month}`;
}

export function seasonSubline(state: SolarTermState): string {
  return `${state.season.element}气当令 · ${state.season.direction}方 · ${state.season.tone}`;
}

export function formatTermMoment(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** 公历月对应的月令名（寅月 = 2 月），与节气表口径一致。 */
export function lunarMonthLabel(date: Date): string {
  return `${MONTH_LABEL[(date.getMonth() + 11) % 12]}月`;
}
