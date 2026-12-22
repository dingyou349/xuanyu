import { chartZoneCurrentCivil } from '../renderers/astro/astroOriginalRadixParams';
import { normalizeIndiaDashaVariants } from './original/eastern/AstroConst';
import {readIndiaTableSettings} from '../platform/india/indiaTableSettings';

type Data = Record<string, unknown>;
const asRec = (value: unknown): Data => value && typeof value === 'object' && !Array.isArray(value) ? (value as Data) : {};

/** Normalize the reference headless India options after India-specific house/node defaults. */
export function indiaMountOptions(params: Data, now = new Date()): Data {
  const out: Data = { ...params };
  const pick = (key: string, field: string) => params[key] !== undefined && params[key] !== null
    ? params[key] : params[field];
  const canonical = [
    'transitDate', 'tajakaYear', 'dashaSystem', 'dashaSeed', 'sthiraStart', 'dashaYearLength', 'annualChartType',
    'dashaVariants', 'varshaLat', 'varshaLon', 'vargaVariant', 'karakaScheme', 'yuddhaCriterion', 'panelBasis', 'tripataki',
    'prashnaTime', 'prashnaNumber', 'prashnaMatter', 'prashnaSchools', 'prashnaCuspMode', 'prashnaPrimaryHouse',
  ];
  for (const key of canonical) delete out[key];
  // The Rust bridge flattens `options` back into the top level. Remove the
  // recognized keys there as well, or an omitted default can reappear.
  if (params.options && typeof params.options === 'object' && !Array.isArray(params.options)) {
    const opts = { ...asRec(params.options) };
    for (const key of canonical) delete opts[key];
    out.options = opts;
  }
  const selected = Number(params.indiaChartnum ?? params.chartnum ?? params.fractal ?? 1);
  out.chartnum = Number.isFinite(selected) && selected > 0 ? selected : 1;

  const current = chartZoneCurrentCivil(now, String(params.zone || ''));
  out.transitDate = pick('transitDate', 'indiaTransitDate') || current.date.replace(/-/g, '/');
  out.tajakaYear = pick('tajakaYear', 'indiaTajakaYear') || Number(current.date.slice(0, 4));

  const system = pick('dashaSystem', 'indiaDashaSystem');
  if (system !== undefined && system !== null) out.indiaDashaSystem = system;
  if (system && system !== 'taraDasha' && system !== 'akkg') out.dashaSystem = system;
  const seed = pick('dashaSeed', 'indiaDashaSeed');
  if (seed && seed !== 'moon') out.dashaSeed = seed;
  const start = pick('sthiraStart', 'indiaSthiraStart');
  if (start && start !== 'lagna') out.sthiraStart = start;
  const length = pick('dashaYearLength', 'indiaDashaYearLength');
  if (length && Math.abs(Number(length) - 365.25) > 1e-6) out.dashaYearLength = Number(length);
  const annual = pick('annualChartType', 'indiaAnnualChartType');
  if (annual === 'tithi') out.annualChartType = 'tithi';

  const rawVariants = pick('dashaVariants', 'indiaDashaVariants');
  if (rawVariants !== undefined && rawVariants !== null) out.indiaDashaVariants = rawVariants;
  const variants: Record<string, string> = normalizeIndiaDashaVariants(rawVariants);
  const keys = Object.keys(variants).sort();
  if (keys.length) out.dashaVariants = JSON.stringify(Object.fromEntries(keys.map(key => [key, variants[key]])));

  const lat = pick('varshaLat', 'indiaVarshaLat'), lon = pick('varshaLon', 'indiaVarshaLon');
  if (lat !== undefined && lat !== null && lat !== '' && lon !== undefined && lon !== null && lon !== '') {
    out.varshaLat = lat; out.varshaLon = lon;
  }
  const varga = pick('vargaVariant', 'indiaVargaVariant');
  if (varga) {
    const serialized = typeof varga === 'string' ? varga : JSON.stringify(varga);
    if (serialized && serialized !== '{}') out.vargaVariant = serialized;
  }
  const karaka = pick('karakaScheme', 'indiaKarakaScheme');
  if (String(karaka) === '7') out.karakaScheme = '7';
  const yuddha = pick('yuddhaCriterion', 'indiaYuddhaCriterion');
  if (yuddha === 'longitude') out.yuddhaCriterion = 'longitude';
  const panelBasis = pick('panelBasis', 'indiaPanelBasis');
  if (panelBasis === 'time_d1' || panelBasis === 'd1') out.panelBasis = panelBasis;
  if (pick('tripataki', 'indiaTripataki') || readIndiaTableSettings().indiaStageMode==='tripataki') out.tripataki = 1;

  const time = pick('prashnaTime', 'indiaPrashnaTime');
  if (time) {
    out.prashnaTime = time;
    const number = Number(pick('prashnaNumber', 'indiaPrashnaNumber'));
    out.prashnaNumber = Number.isFinite(number) && number >= 1 && number <= 249 ? number : 1;
    const matter = pick('prashnaMatter', 'indiaPrashnaMatter');
    if (matter) out.prashnaMatter = matter;
    const schools = pick('prashnaSchools', 'indiaPrashnaSchools');
    if (schools) out.prashnaSchools = schools;
    const cusp = pick('prashnaCuspMode', 'indiaPrashnaCuspMode');
    if (cusp && cusp !== 'asc_driven_placidus') out.prashnaCuspMode = cusp;
    const house = pick('prashnaPrimaryHouse', 'indiaPrashnaPrimaryHouse');
    if (house) out.prashnaPrimaryHouse = Number(house);
  }
  return out;
}

/** Current Dasha, transit and annual sections must refresh even for unchanged source settings. */
export function indiaMountClockFingerprint(keys: readonly string[], now = Date.now()): number | null {
  return keys.some(key => ['indiachart', 'vedic', 'nakshatra', 'dasha'].includes(key)) ? Math.floor(now / 60_000) : null;
}
