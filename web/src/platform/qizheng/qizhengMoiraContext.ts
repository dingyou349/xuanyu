/**
 * 七政四余 Moira 规则求值盘面上下文构建（星曜、宿界、十二宫、神煞与四柱）。
 */

import {
  asRecord,
  BAD_GODS,
  EARTHLY_BRANCHES,
  type FixedStarSu28Entry,
  formatGodName,
  GOOD_GODS,
  type GodRow,
  HEAVENLY_STEMS,
  MOIRA_HOUSE_NAMES,
  normalizeDegree,
  type NormalizedPlanet,
  num,
  type PatternContext,
  type PillarInfo,
  PLANET_ID_ALIASES,
  planetName,
  type QizhengMoiraPatternInput,
  type QizhengPatternAvailability,
  SIGN_IDS,
  signIndexOf,
  signLabel,
  signZi,
  type UnknownRecord,
  wrap,
  ziToSign,
} from './qizhengMoiraTypes';

function normalizePlanetId(raw: UnknownRecord): string | null {
  const candidates = [raw.id, raw.name, raw.label, raw.fullName];
  for (const c of candidates) {
    const key = `${c ?? ''}`.trim();
    if (key && PLANET_ID_ALIASES[key]) return PLANET_ID_ALIASES[key];
  }
  return null;
}

function planetSu28(obj: UnknownRecord): string {
  const raw = obj.mansionName ?? obj.su28 ?? obj.mansion ?? obj.mansionNameTraditional ?? '';
  const text = `${raw ?? ''}`.trim();
  if (!text) return '';
  return text.replace(/\s+/g, '').charAt(0);
}

// 完整盘按当前黄仪/赤仪坐标求宫；旧七政契约仍按其原有黄经字段。
function displayedPosition(obj: UnknownRecord | null, chart: UnknownRecord): number | null {
  if (!obj) return null;
  const raw = chart.displayCoord === 'ecliptic'
    ? (obj.lon ?? obj.longitude ?? obj.ra)
    : chart.displayCoord === 'equatorial'
      ? (obj.ra ?? obj.lon ?? obj.longitude)
      : (obj.longitude ?? obj.lon ?? obj.ra);
  if (raw === undefined || raw === null || raw === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) ? normalizeDegree(value) : null;
}

function makePlanetMap(list: readonly unknown[], chart: UnknownRecord): Map<string, NormalizedPlanet> {
  const map = new Map<string, NormalizedPlanet>();
  for (const item of list) {
    const obj = asRecord(item);
    if (!obj) continue;
    const id = normalizePlanetId(obj);
    if (!id || map.has(id)) continue;
    const lon = displayedPosition(obj, chart);
    let signIndex: number | null = lon === null ? null : signIndexOf(lon);
    if (signIndex === null) {
      const sign = `${obj.sign ?? obj.signWestern ?? ''}`.trim();
      const idx = (SIGN_IDS as readonly string[]).indexOf(sign);
      if (idx >= 0) signIndex = idx;
      else if (obj.signChinese) {
        const zi = ziToSign(`${obj.signChinese}`.split('').pop() ?? '');
        if (zi >= 0) signIndex = zi;
      }
    }
    const speed = num(obj.speed ?? obj.lonspeed ?? obj.dailySpeed);
    map.set(id, {
      id,
      cn: planetName(id),
      lon,
      signIndex,
      su28: planetSu28(obj),
      speed,
      retrograde: speed !== null ? speed < 0 : Boolean(obj.retrograde),
    });
  }
  return map;
}

/** 从 fixedStarSu28 宿界表求黄经所在宿（仅用于 `%命`/`%身` 缺显式宿名时）。 */
function mansionAtLon(lon: number | null, fixedStarSu28: FixedStarSu28Entry[]): string {
  if (lon === null || !fixedStarSu28.length) return '';
  const entries: Array<{ name: string; start: number }> = [];
  for (const row of fixedStarSu28) {
    const start = num(row?.lon ?? row?.ra);
    const name = `${row?.name ?? row?.nameTraditional ?? ''}`.trim();
    if (start !== null && name) entries.push({ name, start: normalizeDegree(start) });
  }
  if (!entries.length) return '';
  entries.sort((a, b) => a.start - b.start);
  const pos = normalizeDegree(lon);
  for (let i = 0; i < entries.length; i += 1) {
    const cur = entries[i];
    const next = entries[(i + 1) % entries.length].start;
    const hit = next > cur.start
      ? pos >= cur.start && pos < next
      : pos >= cur.start || pos < next;
    if (hit) return cur.name.charAt(0);
  }
  return '';
}

function godNameList(raw: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (v: unknown) => {
    const rec = asRecord(v);
    const name = formatGodName(rec ? (rec.name ?? rec.label ?? rec.title) : v);
    if (name && !seen.has(name)) {
      seen.add(name);
      out.push(name);
    }
  };
  if (Array.isArray(raw)) {
    raw.forEach(push);
  } else {
    const rec = asRecord(raw);
    if (rec) {
      for (const key of ['goodGods', 'neutralGods', 'badGods', 'taisuiGods']) {
        const list = rec[key];
        if (Array.isArray(list)) list.forEach(push);
      }
    } else {
      push(raw);
    }
  }
  return out;
}

function buildGodRow(
  zi: string,
  sign: number,
  lifeSignIndex: number | null,
  good: string[],
  neutral: string[],
  bad: string[],
  tai: string[],
  fallbackNeutralToImportant: boolean,
): GodRow {
  const offset = lifeSignIndex === null ? 0 : wrap(sign - lifeSignIndex, 12);
  return {
    zi,
    house: MOIRA_HOUSE_NAMES[offset],
    houseIndex: lifeSignIndex === null ? 0 : offset + 1,
    signName: signLabel(sign),
    goodGods: good,
    neutralGods: neutral,
    badGods: bad,
    taisuiGods: tai,
    importantGood: (fallbackNeutralToImportant && !good.length ? neutral : good).filter((n) => GOOD_GODS.has(n)),
    importantBad: (fallbackNeutralToImportant && !bad.length ? neutral : bad).filter((n) => BAD_GODS.has(n)),
  };
}

function collectGods(input: QizhengMoiraPatternInput, chart: UnknownRecord, lifeSignIndex: number | null) {
  const godSigns = new Map<string, number>();
  const rowsByZi = new Map<string, GodRow>();
  let hasGodData = false;

  const addGod = (name: string, sign: number) => {
    if (!godSigns.has(name)) godSigns.set(name, sign);
  };

  // 1) 显式 godHits（Java buildGodHits 同构）
  if (Array.isArray(input.godHits) && input.godHits.length) {
    hasGodData = true;
    for (const rawItem of input.godHits) {
      const item = asRecord(rawItem);
      if (!item) continue;
      const zi = `${item.zi ?? signZi(Number(item.signIndex ?? -1))}`;
      const sign = ziToSign(zi);
      if (sign < 0) continue;
      const good = godNameList(item.goodGods);
      const neutral = godNameList(item.neutralGods);
      const bad = godNameList(item.badGods);
      const tai = godNameList(item.taisuiGods);
      [...good, ...neutral, ...bad, ...tai].forEach((name) => addGod(name, sign));
      rowsByZi.set(zi, buildGodRow(zi, sign, lifeSignIndex, good, neutral, bad, tai, false));
    }
  }

  // 2) 契约 shensha.branchMap（{子: [神煞...]}）或 Java ziGods
  const shensha = asRecord(input.shensha) ?? asRecord(chart.shensha);
  const branchMap = asRecord(shensha?.branchMap) ?? asRecord(shensha?.byBranch);
  if (branchMap) {
    const keys = Object.keys(branchMap);
    if (keys.length) hasGodData = true;
    for (const zi of keys) {
      const sign = ziToSign(zi);
      if (sign < 0) continue;
      const raw = branchMap[zi];
      const names = godNameList(raw);
      names.forEach((name) => addGod(name, sign));
      const categorized = asRecord(raw);
      const good = categorized ? godNameList(categorized.goodGods) : [];
      const neutral = categorized ? godNameList(categorized.neutralGods) : names;
      const bad = categorized ? godNameList(categorized.badGods) : [];
      const tai = categorized ? godNameList(categorized.taisuiGods) : [];
      rowsByZi.set(zi, buildGodRow(zi, sign, lifeSignIndex, good, neutral, bad, tai, true));
    }
  } else {
    const nongli = asRecord(chart.nongli);
    const nongliBazi = asRecord(nongli?.bazi);
    const chartBazi = asRecord(chart.bazi);
    const inputBazi = asRecord(input.bazi);
    const ziGods = asRecord(asRecord(nongliBazi?.guolaoGods)?.ziGods)
      ?? asRecord(asRecord(chartBazi?.guolaoGods)?.ziGods)
      ?? asRecord(asRecord(inputBazi?.guolaoGods)?.ziGods);
    if (ziGods) {
      const keys = Object.keys(ziGods);
      if (keys.length) hasGodData = true;
      for (const zi of keys) {
        const sign = ziToSign(zi);
        if (sign < 0) continue;
        const one = asRecord(ziGods[zi]) ?? {};
        const good = godNameList(one.goodGods);
        const neutral = godNameList(one.neutralGods);
        const bad = godNameList(one.badGods);
        const tai = godNameList(one.taisuiGods);
        [...good, ...neutral, ...bad, ...tai].forEach((name) => addGod(name, sign));
        rowsByZi.set(zi, buildGodRow(zi, sign, lifeSignIndex, good, neutral, bad, tai, false));
      }
    }
  }

  // 3) Java birthGodHits 分类缺失时，用 GOOD/BAD 表补重要神煞
  for (const row of rowsByZi.values()) {
    if (!row.importantGood.length) {
      row.importantGood = [...row.goodGods, ...row.neutralGods].filter((n) => GOOD_GODS.has(n));
    }
    if (!row.importantBad.length) {
      row.importantBad = [...row.badGods, ...row.neutralGods].filter((n) => BAD_GODS.has(n));
    }
  }

  const rows = lifeSignIndex === null
    ? [...rowsByZi.values()]
    : Array.from({ length: 12 }, (_, i) => {
        const zi = signZi(lifeSignIndex + i);
        return rowsByZi.get(zi) ?? null;
      }).filter((row): row is GodRow => Boolean(row));

  return { godSigns, godHits: rows, hasGodData };
}

function collectPillars(input: QizhengMoiraPatternInput, chart: UnknownRecord): PillarInfo | null {
  const nongli = asRecord(chart.nongli);
  const bazi = asRecord(input.bazi) ?? asRecord(chart.bazi) ?? asRecord(nongli?.bazi);
  if (!bazi) return null;
  const pick = (key: string, branchKey: string): string => {
    const direct = `${bazi[key] ?? ''}`.trim();
    if (direct) return direct;
    const branch = bazi[branchKey];
    if (typeof branch === 'number' && branch >= 0 && branch < 12) {
      const stem = bazi[key.replace('_pillar', '_stem')];
      return `${typeof stem === 'number' ? HEAVENLY_STEMS[stem] ?? '' : ''}${EARTHLY_BRANCHES[branch]}`;
    }
    return '';
  };
  const year = pick('year_pillar', 'year_branch');
  const month = pick('month_pillar', 'month_branch');
  const day = pick('day_pillar', 'day_branch');
  const hour = pick('hour_pillar', 'hour_branch');
  if (!year && !month && !day && !hour) return null;
  return { year, month, day, hour };
}

function collectFixedStarSu28(chart: UnknownRecord): FixedStarSu28Entry[] {
  if (Array.isArray(chart.fixedStarSu28) && chart.fixedStarSu28.length) {
    return chart.fixedStarSu28 as FixedStarSu28Entry[];
  }
  const innerChart = asRecord(chart.chart);
  if (Array.isArray(innerChart?.fixedStarSu28) && innerChart.fixedStarSu28.length) {
    return innerChart.fixedStarSu28 as FixedStarSu28Entry[];
  }
  const systems = Array.isArray(chart.mansions) ? chart.mansions : [];
  for (const sysItem of systems) {
    const system = asRecord(sysItem);
    const boundaries = Array.isArray(system?.boundaries) ? system.boundaries : [];
    if (!boundaries.length) continue;
    const rows: FixedStarSu28Entry[] = [];
    for (const rawRow of boundaries) {
      const row = asRecord(rawRow);
      const name = `${row?.name ?? row?.nameTraditional ?? ''}`;
      const lon = num(row?.startLon ?? row?.lon ?? row?.ra);
      if (name && lon !== null) {
        const deg = normalizeDegree(lon);
        rows.push({ name, lon: deg, ra: deg });
      }
    }
    if (rows.length) return rows;
  }
  return [];
}

function addHouseSigns(map: Map<string, number>, life: number, self: number | null) {
  for (let i = 0; i < MOIRA_HOUSE_NAMES.length; i += 1) map.set(MOIRA_HOUSE_NAMES[i], wrap(life + i, 12));
  map.set('命', wrap(life, 12));
  map.set('官', wrap(life + 9, 12));
  map.set('福', wrap(life + 10, 12));
  map.set('财', wrap(life + 1, 12));
  map.set('田', wrap(life + 3, 12));
  map.set('妻', wrap(life + 6, 12));
  map.set('嗣', wrap(life + 4, 12));
  map.set('奴', wrap(life + 5, 12));
  map.set('疾', wrap(life + 7, 12));
  map.set('迁', wrap(life + 8, 12));
  map.set('相', wrap(life + 11, 12));
  if (self !== null) map.set('身', wrap(self, 12));
}

export function buildContext(input: QizhengMoiraPatternInput): {
  ctx: PatternContext;
  availability: QizhengPatternAvailability;
  unavailableReason: string;
} {
  const chart = asRecord(input.chart) ?? {};
  const rawPlanets: readonly unknown[] = Array.isArray(input.planets) && input.planets.length
    ? input.planets
    : (Array.isArray(chart.planets) && chart.planets.length
      ? chart.planets
      : (Array.isArray(chart.objects) ? chart.objects : []));
  const planets = makePlanetMap(rawPlanets, chart);
  const byCn = new Map<string, NormalizedPlanet>();
  for (const p of planets.values()) byCn.set(p.cn, p);

  const params = asRecord(input.params) ?? {};
  const lifeModeRaw = `${params.guolaoLifeMode ?? 'asc'}` || 'asc';
  const lifeMasterFirst = ['yumao', 'cotrans', 'gumao'].includes(lifeModeRaw)
    || (lifeModeRaw.length === 1 && '子丑寅卯辰巳午未申酉戌亥'.includes(lifeModeRaw));

  const hasDisplayCoord = chart.displayCoord === 'ecliptic' || chart.displayCoord === 'equatorial';
  const objects = (Array.isArray(chart.objects) ? chart.objects : [])
    .map(asRecord)
    .filter((item): item is UnknownRecord => item !== null);
  const asc = hasDisplayCoord
    ? displayedPosition(objects.find((item) => item.id === 'Asc' || item.id === 'ASC') ?? null, chart)
    : num(chart.ascendant);
  const liming = hasDisplayCoord
    ? displayedPosition(objects.find((item) => item.id === 'LifeMasterDeg74') ?? null, chart)
    : num(chart.liming);
  const mingBranch = `${chart.mingGongBranchName ?? ''}`.trim();
  let lifeSignIndex: number | null = null;
  if (lifeMasterFirst && liming !== null) lifeSignIndex = signIndexOf(liming);
  else if (asc !== null) lifeSignIndex = signIndexOf(asc);
  else if (mingBranch && ziToSign(mingBranch) >= 0) lifeSignIndex = ziToSign(mingBranch);
  else if (liming !== null) lifeSignIndex = signIndexOf(liming);

  const lifeLon = hasDisplayCoord ? (lifeMasterFirst ? (liming ?? asc) : (asc ?? liming)) : (liming ?? asc);
  const moon = planets.get('Moon');
  let selfSignIndex = moon?.signIndex ?? null;
  let selfLon = moon?.lon ?? null;
  const bodyMode = `${params.guolaoBodyMode ?? 'taiyin'}`;
  const hourBranchOf = (time: string): number | null => {
    const h = Number.parseInt(String(time).split(':')[0] ?? '', 10);
    if (!Number.isFinite(h)) return null;
    return wrap(Math.trunc((h + 1) / 2), 12);
  };
  if (bodyMode === 'youjin') {
    const hb = hourBranchOf(`${params.time ?? ''}`);
    if (hb !== null && selfSignIndex !== null) {
      selfSignIndex = wrap(selfSignIndex + 9 - hb, 12);
      selfLon = selfSignIndex * 30;
    }
  } else if (bodyMode.length === 1 && ziToSign(bodyMode) >= 0) {
    selfSignIndex = ziToSign(bodyMode);
    selfLon = selfSignIndex * 30;
  }

  const fixedStarSu28 = collectFixedStarSu28(chart).map((star) => (
    hasDisplayCoord ? { ...star, lon: star?.ra } : star
  ));
  const lifeMasterObject = objects.find((obj) => obj.id === (hasDisplayCoord && !lifeMasterFirst ? 'Asc' : 'LifeMasterDeg74'));
  const lifeMansion = `${chart.mingDuMansion ?? ''}`.trim().charAt(0)
    || `${lifeMasterObject?.su28 ?? ''}`.trim().charAt(0)
    || mansionAtLon(lifeLon, fixedStarSu28);
  const bodyMoved = bodyMode === 'youjin' || (bodyMode.length === 1 && ziToSign(bodyMode) >= 0);
  const selfMansion = bodyMoved
    ? (mansionAtLon(selfLon, fixedStarSu28) || moon?.su28 || '')
    : (moon?.su28 || mansionAtLon(selfLon, fixedStarSu28));

  const houseSigns = new Map<string, number>();
  if (lifeSignIndex !== null) addHouseSigns(houseSigns, lifeSignIndex, selfSignIndex);
  else if (selfSignIndex !== null) houseSigns.set('身', selfSignIndex);

  const { godSigns, godHits, hasGodData } = collectGods(input, chart, lifeSignIndex);
  const pillars = collectPillars(input, chart);

  const availability: QizhengPatternAvailability = {
    planets: planets.size,
    hasLifeSign: lifeSignIndex !== null,
    hasAscendant: asc !== null,
    hasMansions: [...planets.values()].some((p) => Boolean(p.su28)),
    hasFixedStarSu28: fixedStarSu28.length > 0,
    hasGodData,
    hasBazi: Boolean(pillars),
    hasDate: Boolean(`${params.date ?? ''}`.trim()),
    hasTime: Boolean(`${params.time ?? ''}`.trim()),
  };

  let unavailableReason = '';
  if (!planets.size) unavailableReason = '暂无数据（缺真实星曜黄经：本盘未返回七政四余星曜）';
  else if (![...planets.values()].some((p) => p.signIndex !== null)) {
    unavailableReason = '暂无数据（星曜缺黄经或宫位，无法判定格局）';
  }

  const ctx: PatternContext = {
    planets,
    byCn,
    chart,
    params,
    lifeSignIndex,
    selfSignIndex,
    lifeLon,
    selfLon,
    lifeMansion,
    selfMansion,
    houseSigns,
    godSigns,
    godHits,
    hasGodData,
    pillars,
    fixedStarSu28,
    dateText: `${params.date ?? ''}`.trim(),
    timeText: `${params.time ?? ''}`.trim(),
  };

  return { ctx, availability, unavailableReason };
}
