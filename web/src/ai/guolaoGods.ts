import rawTables from './guolaoGodTables.json';
import { DIZHI, GAN } from '../renderers/qizheng/qizhengConstants';
import { longLifeMapForYear, SIGN_BRANCH } from '../renderers/qizheng/qizhengMoiraTables';

// Source: the reference MoiraPropRuleEngine's god keys and alias closure.
const tables: Record<string, string> = rawTables;
const list = (key: string) => (tables[key] || '').split(',').map(value => value.trim()).filter(Boolean);
const poles = Array.from({ length: 60 }, (_, i) => `${GAN[i % 10]}${DIZHI[i % 12]}`);
const norm = (value: number, size: number) => ((value % size) + size) % size;
const formatName = (name: string) => {
  const value = name.replace(/\s+/g, '').split(/[\/／]/)[0];
  return ({ 天乙贵人: '天贵', 玉堂贵人: '玉贵' } as Record<string, string>)[value] || value;
};

/** Full rule-table output is emitted only when all rule inputs are present. */
export function guolaoGodSection(year: string, month: string, hour: string, time: string, chart: Record<string, unknown>): string {
  const hourText = /^(\d{1,2}):\d{2}/.exec(time);
  if (![year, month, hour].every(value => poles.includes(value)) || !hourText || Number(hourText[1]) > 23)
    return '未取数（缺少有效年、月、时柱或出生时刻）';
  const isDay = Number(hourText[1]) >= 6 && Number(hourText[1]) < 18;
  const objects = Array.isArray(chart.objects) ? (chart.objects as Array<Record<string, unknown>>) : [];
  const object = objects.find((item) => item?.id === (isDay ? 'Sun' : 'Moon'));
  const rawDegree = chart.displayCoord === 'ecliptic' && object?.lon !== undefined ? object.lon : (object?.ra ?? object?.lon);
  if (rawDegree === null || rawDegree === '' || rawDegree === undefined || !Number.isFinite(Number(rawDegree)))
    return '未取数（缺少卦气所需的日月坐标）';
  const hits = new Map<string, Set<string>>();
  const add = (zi: string, name: string, seen: Set<string>) => {
    if (!zi || !name) return;
    if (!hits.has(zi)) hits.set(zi, new Set());
    hits.get(zi)!.add(name);
    if (seen.has(name)) return;
    seen.add(name);
    const value = tables[name];
    if (!value || value.includes(':') || value.startsWith('+') || value.startsWith('-') || value.includes('[')) return;
    list(name).forEach(item => add(zi, item, seen));
  };
  const addEntries = (key: string) => list(key).forEach(entry => {
    const index = entry.indexOf(':');
    if (index > 0 && index < entry.length - 1) add(entry.slice(0, index).trim(), entry.slice(index + 1).trim(), new Set());
  });
  [`干支${year}`, `天干${year[0]}`, `地支${year[1]}`, `月支${month[1]}`, `月时${month[1]}${hour[1]}`].forEach(addEntries);
  const qi = tables[`卦气${year[0]}`];
  if (qi?.includes(':')) {
    const start = SIGN_BRANCH.indexOf(qi[0]);
    const sign = Math.floor(norm(Number(rawDegree), 360) / 30);
    if (start >= 0) {
      const shift = norm(sign - start, 12);
      const value = tables[`卦气${GAN[norm(GAN.indexOf(year[0]) + shift, 10)]}`];
      const index = value?.indexOf(':') ?? -1;
      if (index > 0) add(value[index + 1], '卦气', new Set());
    }
  }
  const order = list('birth_master_display_list');
  const longLife = longLifeMapForYear(year);
  return DIZHI.map(zi => {
    const names = hits.get(zi) || new Set<string>();
    const sorted = [...order.filter(name => names.has(name)), ...[...names].filter(name => !order.includes(name))];
    const unique = [...new Set(sorted.map(formatName).filter(Boolean))];
    return `${zi}：${[longLife?.[zi], ...unique].filter(Boolean).join('、')}`;
  }).join('\n');
}
