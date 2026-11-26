/**
 * `qizheng/natal` returns `liming` as a rich object. The Moira facts/wheel
 * helpers read numeric chart fields, so project the object once at the boundary
 * instead of making each consumer duplicate the mapping.
 */
import { deriveGuolaoMasters } from './qizhengMoiraTables';

const GAN = ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛', '壬', '癸'];
const BRANCHES = ['子', '丑', '寅', '卯', '辰', '巳', '午', '未', '申', '酉', '戌', '亥'];
const BRANCH_START: Record<string, number> = Object.fromEntries(
  BRANCHES.map((branch, index) => [branch, index * 30]),
);

/**
 * 契约 `qizheng.chart` 只带 `liming` 数值（金标字段集不可增删），而 `qizheng.mansions`
 * 带原版今制/古制宿界。按真实宿界求「立命黄经落在哪一宿」，得到 UI 命度；
 * 宿界文本形如 `15亥木00'10`（宿界在亥宫 15°00′10″）。
 */
function mansionAtLongitude(
  longitude: number,
  boundaries: unknown,
): { name: string; degree: number } | null {
  if (!Array.isArray(boundaries) || !boundaries.length) return null;
  const entries: Array<{ name: string; start: number }> = [];
  for (const item of boundaries as any[]) {
    const match = /^(\d{1,2})\s*([子丑寅卯辰巳午未申酉戌亥])[^\d]*?(\d{1,2})['′](\d{1,2})/.exec(
      String(item?.position ?? ""),
    );
    if (!match) continue;
    const start = BRANCH_START[match[2]] + Number(match[1]) + Number(match[3]) / 60 + Number(match[4]) / 3600;
    entries.push({ name: String(item?.name ?? "").slice(0, 1), start: ((start % 360) + 360) % 360 });
  }
  if (!entries.length) return null;
  entries.sort((a, b) => a.start - b.start);
  const lon = ((longitude % 360) + 360) % 360;
  for (let index = 0; index < entries.length; index += 1) {
    const current = entries[index];
    const next = entries[(index + 1) % entries.length].start;
    const hit = next > current.start
      ? lon >= current.start && lon < next
      : lon >= current.start || lon < next;
    if (hit) {
      return {
        name: current.name,
        degree: Math.round(((lon - current.start + 360) % 360) * 100) / 100,
      };
    }
  }
  return null;
}

/**
 * 契约 `qizhengkin` 的星曜只带 `name`（太阳/太阴/…），而 Moira 盘面按
 * `MOIRA_PLANET_DEFS` 的 id/label/fullName 索引。这里只补**标识别名**，
 * 不补任何数值；黄经/宿度/状态等仍原样取自契约。
 */
const CONTRACT_PLANET_IDENTITIES: Record<string, { id: string; label: string; fullName: string }> = {
  Sun: { id: 'Sun', label: '日', fullName: '太阳' },
  Moon: { id: 'Moon', label: '月', fullName: '太阴' },
  Mercury: { id: 'Mercury', label: '水', fullName: '水星' },
  Venus: { id: 'Venus', label: '金', fullName: '金星' },
  Mars: { id: 'Mars', label: '火', fullName: '火星' },
  Jupiter: { id: 'Jupiter', label: '木', fullName: '木星' },
  Saturn: { id: 'Saturn', label: '土', fullName: '土星' },
  Ketu: { id: 'Ketu', label: '计', fullName: '计都' },
  Rahu: { id: 'Rahu', label: '罗', fullName: '罗睺' },
  PurpleClouds: { id: 'PurpleClouds', label: '炁', fullName: '紫炁' },
  DarkMoon: { id: 'DarkMoon', label: '孛', fullName: '月孛' },
  太阳: { id: 'Sun', label: '日', fullName: '太阳' },
  太陽: { id: 'Sun', label: '日', fullName: '太阳' },
  日: { id: 'Sun', label: '日', fullName: '太阳' },
  太阴: { id: 'Moon', label: '月', fullName: '太阴' },
  太陰: { id: 'Moon', label: '月', fullName: '太阴' },
  月: { id: 'Moon', label: '月', fullName: '太阴' },
  水星: { id: 'Mercury', label: '水', fullName: '水星' },
  水: { id: 'Mercury', label: '水', fullName: '水星' },
  金星: { id: 'Venus', label: '金', fullName: '金星' },
  金: { id: 'Venus', label: '金', fullName: '金星' },
  火星: { id: 'Mars', label: '火', fullName: '火星' },
  火: { id: 'Mars', label: '火', fullName: '火星' },
  木星: { id: 'Jupiter', label: '木', fullName: '木星' },
  木: { id: 'Jupiter', label: '木', fullName: '木星' },
  土星: { id: 'Saturn', label: '土', fullName: '土星' },
  土: { id: 'Saturn', label: '土', fullName: '土星' },
  罗睺: { id: 'Rahu', label: '罗', fullName: '罗睺' },
  羅睺: { id: 'Rahu', label: '罗', fullName: '罗睺' },
  罗: { id: 'Rahu', label: '罗', fullName: '罗睺' },
  计都: { id: 'Ketu', label: '计', fullName: '计都' },
  計都: { id: 'Ketu', label: '计', fullName: '计都' },
  计: { id: 'Ketu', label: '计', fullName: '计都' },
  月孛: { id: 'DarkMoon', label: '孛', fullName: '月孛' },
  孛: { id: 'DarkMoon', label: '孛', fullName: '月孛' },
  紫气: { id: 'PurpleClouds', label: '炁', fullName: '紫炁' },
  紫氣: { id: 'PurpleClouds', label: '炁', fullName: '紫炁' },
  紫炁: { id: 'PurpleClouds', label: '炁', fullName: '紫炁' },
  炁: { id: 'PurpleClouds', label: '炁', fullName: '紫炁' },
};

function planetIdentity(planet: any) {
  if (!planet || typeof planet !== 'object') return null;
  const keys = [planet.id, planet.name, planet.label, planet.fullName];
  for (const key of keys) {
    const found = CONTRACT_PLANET_IDENTITIES[`${key ?? ''}`.trim()];
    if (found) return found;
  }
  return null;
}

/**
 * 是否为本仓 `/charts/calculate` 返回的 `qizhengkin` 契约全段。
 * 判定只认结构（chart + planets + houses + 至少一个契约专属段），
 * 不依赖 mock 是否带 engine 字段。
 */
export function isQizhengkinContract(pan: any): boolean {
  const qz = pan && typeof pan === 'object' ? pan.qizheng : null;
  if (!qz || typeof qz !== 'object') return false;
  if (!qz.chart || typeof qz.chart !== 'object') return false;
  if (!Array.isArray(qz.planets) || !Array.isArray(qz.houses)) return false;
  return (
    'dasha' in qz ||
    'electional' in qz ||
    'zhangguo' in qz ||
    'shensha' in qz ||
    'mansions' in qz ||
    Array.isArray(pan.sections) ||
    typeof pan.snapshot === 'string'
  );
}

/**
 * 为契约星曜补 UI 标识别名（id/label/fullName），并优先使用契约自带的
 * `mansionText` / `status` 作为宿度与行度展示；不覆盖任何已有真实字段。
 */
export function normalizeQizhengkinContract<T = any>(source: T): T {
  const pan: any = source;
  if (!isQizhengkinContract(pan)) return source;
  const qz = pan.qizheng;
  const chart = { ...(qz.chart || {}) };
  if (chart.mingDuMansion == null && Number.isFinite(Number(chart.liming))) {
    const mansion = mansionAtLongitude(Number(chart.liming), qz.mansions?.[0]?.boundaries);
    if (mansion) {
      chart.mingDuMansion = mansion.name;
      chart.mingDuDegree = mansion.degree;
    }
  }
  if (!chart.lifeMaster && chart.mingGongBranchName) {
    const year = Number(String(pan.dateStr ?? "").slice(0, 4));
    if (Number.isFinite(year) && year > 0) {
      const stem = GAN[((year - 4) % 10 + 10) % 10];
      const masters = deriveGuolaoMasters(
        { zi: String(chart.mingGongBranchName) },
        null,
        chart.mingDuMansion,
        stem,
      );
      if (masters.lifeMaster) chart.lifeMaster = masters.lifeMaster;
    }
  }
  const normalizePlanet = (planet: any) => {
    if (!planet || typeof planet !== 'object') return planet;
    const identity = planetIdentity(planet);
    return {
      ...planet,
      ...(identity && !planet.id ? { id: identity.id } : {}),
      ...(identity && !planet.label ? { label: identity.label } : {}),
      ...(identity && !planet.fullName ? { fullName: identity.fullName } : {}),
      ...(planet.mansionText && !planet.mansion ? { mansion: planet.mansionText } : {}),
      ...(planet.status && !planet.motion ? { motion: planet.status } : {}),
    };
  };
  const planets = qz.planets.map(normalizePlanet);
  // 契约流时 `qizheng.transit.planets` 用繁体原名（太陽/羅睺…），Moira 盘面按
  // id/label/fullName 匹配；这里同样只补标识别名，黄经/顺逆等数值原样保留。
  const transit = qz.transit && typeof qz.transit === 'object'
    ? {
        ...qz.transit,
        ...(Array.isArray(qz.transit.planets)
          ? { planets: qz.transit.planets.map(normalizePlanet) }
          : {}),
      }
    : qz.transit;
  return { ...pan, qizheng: { ...qz, chart, planets, transit } } as T;
}

/** 把契约全段投影成 `qizheng/natal` 同构的本命视图（只投影，不计算）。 */
export function contractQizhengNatalView(pan: any): any | null {
  if (!isQizhengkinContract(pan)) return null;
  const qz = pan.qizheng;
  return {
    source: pan.source,
    engine: pan.engine,
    technique: pan.technique,
    chart: qz.chart,
    planets: qz.planets,
    houses: qz.houses,
    bazi: qz.bazi,
    shensha: qz.shensha,
    dasha: qz.dasha,
    transit: qz.transit,
    electional: qz.electional,
    zhangguo: qz.zhangguo,
    mansions: qz.mansions,
    mingGong: qz.mingGong,
    sections: pan.sections,
    snapshot: pan.snapshot,
  };
}

export function normalizeQizhengNatal<T = any>(result: T): T {
  const value = result as any;
  if (!value || typeof value !== "object") return result;
  const liming = value.liming ?? value.chart?.liming;
  if (value.chart && liming && typeof liming === "object") {
    value.chart = {
      ...value.chart,
      liming: liming.lon ?? liming.longitude ?? value.chart.liming,
      mingDuMansion: value.chart.mingDuMansion ?? liming.mansionNow,
      mingDuDegree: value.chart.mingDuDegree ?? liming.mansionNowDegree,
      mingGongBranchName: value.chart.mingGongBranchName ?? liming.mingGongBranchName,
      ascendantText: value.chart.ascendantText ?? liming.lonText,
    };
    // 命主（宫主）由立命宫支 + 生年干派生；只使用真实 liming/date，缺则不写。
    const year = Number(String(value.input?.date ?? value.chart.solarDate ?? "").slice(0, 4));
    if (Number.isFinite(year) && liming.zi) {
      const stem = GAN[((year - 4) % 10 + 10) % 10];
      const masters = deriveGuolaoMasters(
        { zi: liming.zi },
        null,
        liming.mansionNow,
        stem,
      );
      if (masters.lifeMaster) value.chart.lifeMaster = value.chart.lifeMaster ?? masters.lifeMaster;
    }
  }
  return result;
}
