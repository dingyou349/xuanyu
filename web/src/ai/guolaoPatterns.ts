import { MOIRA_BIRTH_GOD_ORDER, MOIRA_TRANSIT_GOD_ORDER } from '../renderers/qizheng/qizhengConstants';
import { SIGN_BRANCH } from '../renderers/qizheng/qizhengMoiraTables';
import { dateTimeParts } from './mountSourceValidation';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => (value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {});
const ids = ['Sun', 'Moon', 'Venus', 'Jupiter', 'Mercury', 'Mars', 'Saturn', 'South Node', 'North Node', 'Purple Clouds', 'Dark Moon'];
const rulers = ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'];
const cn: Record<string, string> = { Sun: '日', Moon: '月', Venus: '金', Jupiter: '木', Mercury: '水', Mars: '火', Saturn: '土' };
const overcoming: Record<string, string> = { 日: '月', 月: '日', 金: '火', 木: '金', 水: '土', 火: '水', 土: '木' };
const limitation = '说明：仅覆盖参考端无头快照使用的 12 条规则；完整 Moira 规则层未取数。';
const norm = (value: number, size: number) => ((value % size) + size) % size;
const cleanGod = (input: unknown) => {
  const name = String(input ?? '').replace(/\s+/g, '').split(/[\/／]/)[0];
  return ({ 天乙贵人: '天贵', 玉堂贵人: '玉贵' } as Record<string, string>)[name] || name;
};

/** Mirror the 12 named rules used by the reference V2 headless snapshot. */
export function guolaoPatternSection(root: Data, chart: Data, params: Data): string {
  const objects = Array.isArray(chart.objects) ? chart.objects : [];
  const byId = new Map<string, Data>();
  for (const rawObj of objects) {
    const object = asRec(rawObj);
    const id = typeof object.id === 'string' ? object.id : '';
    if (id && !byId.has(id)) byId.set(id, object);
  }
  const degree = (object?: Data): number | null => {
    const raw = chart.displayCoord === 'ecliptic' && object?.lon !== undefined ? object.lon : (object?.ra ?? object?.lon);
    return raw === undefined || raw === null || raw === '' || !Number.isFinite(Number(raw)) ? null : norm(Number(raw), 360);
  };
  const positions = new Map(ids.map(id => [id, degree(byId.get(id))]));
  const mode = String(params.guolaoLifeMode || 'asc');
  const lifeObject = mode === 'yumao' || mode === 'cotrans'
    ? (byId.get('LifeMasterDeg74') || byId.get('Asc')) : (byId.get('Asc') || byId.get('LifeMasterDeg74'));
  const lifeDegree = degree(lifeObject);
  // The reference takes ziGods from the chart first, falling back to the
  // root even when a chart-local bazi object exists without its gods.
  const gods = asRec(asRec(asRec(chart.nongli).bazi).guolaoGods).ziGods || asRec(asRec(asRec(root.nongli).bazi).guolaoGods).ziGods;
  const godsRec = asRec(gods);
  const time = dateTimeParts(`${params.date} ${params.time}`);
  const godKeys = ['goodGods', 'neutralGods', 'badGods', 'taisuiGods'];
  const allGods = gods && typeof gods === 'object' && SIGN_BRANCH.every(zi => {
    const entry = asRec(godsRec[zi]);
    return godsRec[zi] && typeof godsRec[zi] === 'object' && godKeys.every(key => Array.isArray(entry[key]));
  });
  if (lifeDegree === null || !time || ids.some(id => positions.get(id) === null) || !allGods ||
      !Array.isArray(chart.fixedStarSu28) || chart.fixedStarSu28.length !== 28 ||
      chart.fixedStarSu28.some((rawS: unknown) => { const s = asRec(rawS); return s.ra === null || s.ra === '' || !Number.isFinite(Number(s.ra)); }))
    return `未取数（缺少格局判定所需的星曜、神煞或宿界）\n${limitation}`;
  const signOf = (id: string) => Math.floor((positions.get(id) as number) / 30);
  const life = Math.floor(lifeDegree / 30), sun = signOf('Sun'), moon = signOf('Moon');
  const venus = signOf('Venus'), mercury = signOf('Mercury');
  const darkMoon = signOf('Dark Moon'), northNode = signOf('North Node');
  const signByGod = new Map<string, number>();
  for (const rawHouse of chart.houses as unknown[]) {
    const house = asRec(rawHouse);
    const index = Math.floor(norm(Number(house.lon), 360) / 30);
    const one = asRec(godsRec[SIGN_BRANCH[index]]);
    for (const key of godKeys) {
      const values = Array.isArray(one[key]) ? one[key] : [];
      const order = key === 'taisuiGods' ? MOIRA_TRANSIT_GOD_ORDER : MOIRA_BIRTH_GOD_ORDER;
      const ordered = [...new Set<string>(values.map(cleanGod).filter(Boolean))].sort((a, b) => {
        const ai = order.indexOf(a), bi = order.indexOf(b);
        return (ai < 0 ? 999 : ai) - (bi < 0 ? 999 : bi) || a.localeCompare(b, 'zh-Hans-CN');
      });
      for (const name of ordered) if (!signByGod.has(name)) signByGod.set(name, index);
    }
  }
  const good: string[] = [], bad: string[] = [];
  const add = (items: string[], name: string, detail: string) => items.push(`${name}（${detail}）`);
  const trine = (base: number) => (sun === norm(base + 4, 12) && moon === norm(base - 4, 12)) ||
    (sun === norm(base - 4, 12) && moon === norm(base + 4, 12));
  const day = time[3] >= 6 && time[3] < 18;
  if ('戌亥'.includes(SIGN_BRANCH[life]) && signOf(rulers[norm(life + 7, 12)]) === life)
    add(good, '八杀朝天', '政余喜格：疾厄宫主入命，且命临戌亥。');
  if (!day && ids.filter(id => signOf(id) === moon).length === 1)
    add(good, '孤月独明', '政余喜格：夜生月曜独居一方。');
  if (trine(norm(life + 9, 12))) add(good, '日月拱官', '政余喜格：日月分拱官禄。');
  if (venus === mercury && ![11, 12, 1].includes(time[1])) add(good, '金水相涵', '政余喜格：金水同宫，且不以冬令破格。');
  const noble = signByGod.get(day ? '天贵' : '玉贵');
  if (noble !== undefined && trine(noble)) add(good, '日月拱贵人', `政余喜格：${day ? '昼取天贵' : '夜取玉贵'}，日月分拱。`);
  if (life === signByGod.get('岁驾')) add(good, '命登岁驾', '政余喜格：命度临岁驾。');
  if ('申酉戌亥子丑'.includes(SIGN_BRANCH[sun]) && '寅卯辰巳午未'.includes(SIGN_BRANCH[moon]))
    add(bad, '日月失所', '政余忌格：日居西北、月居东南。');
  const lost = (house: number) => {
    const ruler = rulers[norm(life + house, 12)];
    const rulerSign = signOf(ruler);
    return cn[rulers[rulerSign]] === overcoming[cn[ruler]];
  };
  if (lost(9) && lost(10)) add(bad, '官福失垣', '政余忌格：官禄、福德主失垣。');
  if (darkMoon === sun) add(bad, '孛犯太阳', '政余忌格：孛与太阳同宫。');
  if (northNode === sun) add(bad, '罗犯太阳', '政余忌格：罗与太阳同宫。');
  if (northNode === darkMoon) add(bad, '孛罗交战', '政余忌格：罗孛同宫。');
  const within = norm(lifeDegree, 30);
  const nearSu = chart.fixedStarSu28.some((s: Data) => {
    const diff = Math.abs(lifeDegree - norm(Number(s.ra), 360));
    return Math.min(diff, 360 - diff) <= 1;
  });
  if (within <= 1 || within >= 29 || nearSu) add(bad, '命坐两歧', '政余忌格：命度近宫界或宿界。');
  const result = good.length || bad.length ? `喜格：${good.length ? good.join('；') : '（无）'}\n忌格：${bad.length ? bad.join('；') : '（无）'}` : '无';
  return `${result}\n${limitation}`;
}
