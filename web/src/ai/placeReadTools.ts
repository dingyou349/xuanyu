import { foldTrad, searchCitiesScored, toCityItem, type CityMatch } from '../direction/cities/cityMatch.js';
import { dstAwareZoneAt, ianaTimezoneAt } from '../direction/cities/timezone.js';
import cities from '../direction/cities/cities.json';
import foldMap from '../direction/cities/cityTradSimpMap.json';
import { isPlaceDate, type ReadOnlyToolCall, type ReadOnlyToolData } from './readOnlyTools';

type Hit = { c: unknown; score: number };
let fullCities: unknown[] | null = null;
let loading: Promise<unknown[] | null> | null = null;
async function loadFullCities(): Promise<unknown[] | null> {
  if (fullCities) return fullCities;
  if (!loading) loading = import('../direction/cities/citiesFull.json?raw')
    .then(module => { const parsed: unknown = JSON.parse(module.default); return Array.isArray(parsed) ? parsed : null; })
    .catch(() => null)
    .then(result => { fullCities = result; loading = null; return result; });
  return loading;
}

function city(hit: Hit): CityMatch | null {
  const item = toCityItem(hit.c);
  if (!item || typeof item.name !== 'string' || !item.name || typeof item.region !== 'string' ||
      typeof item.lat !== 'number' || !Number.isFinite(item.lat) || Math.abs(item.lat) > 90 ||
      typeof item.lng !== 'number' || !Number.isFinite(item.lng) || Math.abs(item.lng) > 180) return null;
  return { name: item.name.slice(0, 100), en: String(item.en || '').slice(0, 100), region: item.region.slice(0, 100), lat: item.lat, lng: item.lng };
}

// The small and full libraries can contain names such as 北京 / 北京市 for
// the same location. Only merge same-name aliases at nearby coordinates.
function distinct(hits: Hit[]): Array<{ score: number; place: CityMatch }> {
  const result: Array<{ score: number; place: CityMatch }> = [];
  const stem = (name: string) => foldTrad(name, foldMap).replace(/(?:市|自治州|地区|县|区)$/, '');
  for (const hit of hits) {
    const place = city(hit);
    if (!place) continue;
    const duplicate = result.some(entry => stem(entry.place.name) === stem(place.name) &&
      Math.abs(entry.place.lat - place.lat) <= 0.25 && Math.abs(entry.place.lng - place.lng) <= 0.25);
    if (!duplicate) result.push({ score: hit.score, place });
  }
  return result;
}

/** The city and timezone lookups run locally and never modify a record. */
export async function readPlaceToolData(calls: ReadOnlyToolCall[]): Promise<ReadOnlyToolData[]> {
  const call = calls.find(item => item.name === 'resolve_place');
  if (!call || call.name !== 'resolve_place') return [];
  const { query, dateStr, limit = 5 } = call.args;
  if (!query.trim() || query.length > 80 || (dateStr !== undefined && !isPlaceDate(dateStr)) ||
      !Number.isInteger(limit) || limit < 1 || limit > 10) throw Error('地名或日期参数无效。');
  const full = await loadFullCities();
  const lists: unknown[][] = [cities, ...(full ? [full] : [])];
  const cap = 80;
  let raw = searchCitiesScored(query, lists, foldMap, cap);
  let hits = distinct(raw);
  if (!hits.length && query.length >= 3) {
    for (let length = 2; length <= Math.min(4, query.length - 1) && !hits.length; length++) {
      const suffix = query.slice(-length), prefix = foldTrad(query.slice(0, -length), foldMap).toLowerCase();
      raw = searchCitiesScored(suffix, lists, foldMap, cap);
      hits = distinct(raw).filter(item => foldTrad(item.place.region, foldMap).toLowerCase().includes(prefix));
    }
  }
  const incomplete = !full || raw.length >= cap;
  const exact = hits.filter(hit => hit.score === 0);
  // Do not infer uniqueness from a partial library or a capped search.
  const selected = !incomplete && exact.length === 1 ? exact[0].place : undefined;
  const candidates = hits.slice(0, limit).map(hit => hit.place);
  let place: (CityMatch & { timezone: null | { zone: string; offsetAtNoonUtc: string | null; date: string; advisory: string | null } }) | undefined;
  if (selected) {
    const info = dateStr ? dstAwareZoneAt(selected.lat, selected.lng, dateStr) : null;
    const zone = dateStr ? info?.zone || ianaTimezoneAt(selected.lat, selected.lng) : null;
    place = { ...selected, timezone: dateStr && zone ? { zone,
      // Historical offsets may have seconds and vary with local tzdb versions.
      offsetAtNoonUtc: dateStr >= '1970-01-01' ? info?.offset || null : null,
      date: dateStr, advisory: info?.advisory || null } : null };
  }
  const advisory = !hits.length ? (incomplete ? '完整城市库暂不可用，请重试或手动核对地点。' : '未找到地点，请补充地区或手动输入坐标。')
    : !selected ? (incomplete ? '候选可能不完整，请补充地区并由用户确认地点。' : '存在多个候选或名称不够明确，请由用户确认地点。')
    : !dateStr ? '请确认地点；未提供日期，未估算时区。'
    : dateStr < '1970-01-01' ? '请确认地点；历史时区规则与秒级偏移须核对，未估算偏移。'
    : '请确认地点；时区偏移按该日世界时正午估算，须按当地确切日期和时刻核对。';
  return [{ tool: 'resolve_place', label: '离线地点候选', content: JSON.stringify({
    query, resolved: Boolean(selected), ...(place ? { place } : {}), candidates,
    candidatesTruncated: incomplete || hits.length > limit, advisory,
  }, null, 2) }];
}
