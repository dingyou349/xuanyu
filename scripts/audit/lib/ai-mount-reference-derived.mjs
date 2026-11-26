const pages = [
  { key: 'hellenastro', component: 'ReferenceChart13', endpoint: '/chart13', divisional: true },
  { key: 'dwadasamsa', component: 'ReferenceChart13', endpoint: '/chart12', divisional: true },
  { key: 'harmonic', component: 'ReferenceHarmonic', endpoint: '/astroextra/harmonic' },
  { key: 'draconic', component: 'ReferenceDraconic', endpoint: '/astroextra/draconic' },
  { key: 'relocation', component: 'ReferenceRelocation', endpoint: '/astroextra/relocation' },
  { key: 'transformchart', component: 'ReferenceTransform', endpoint: '/astroextra/transformchart' },
  { key: 'zodiacsystems', component: 'ReferenceZodiac', endpoint: '/astroextra/zodiacsystems' },
];

// Reuse the historical problem inputs against the current public mount path.
// These are input settings only. Expected bodies come from the v3.14 runtime.
const beijingProfile = { kind: 'natal', birth: '1990-05-18 16:30:00', name: '合成复核盘',
  zone: '+08:00', gpsLat: 39.9, gpsLon: 116.4, gender: 1 };
const directedMoment = '2026-11-10 12:00:00';
const placidusProjection = { pdMethod: 'placidus', pdProjection: 'placidus' };
const placidusConverse = { datetime: directedMoment, pdFrame: 'koch', pdTimeKey: 'Naibod', direction: 'converse' };
export const REFERENCE_WESTERN_RECHECKS = [
  ['astrochart', 'archived-dms', { lat: '39n54', lon: '116e24' }],
  ['extrareturns', 'beijing'],
  ['primarydirchart', 'beijing'],
  ['primarydirchart', 'core-direct', {}, { datetime: directedMoment, direction: 'direct' }],
  // Projection and date basis are archived chart settings. The mount controls
  // expose the moment, frame, direction, and time key only.
  ['primarydirchart', 'placidus-converse', { params: placidusProjection }, placidusConverse],
  ['primarydirchart', 'user-converse', { params: { ...placidusProjection, pdYearDays: 1, pdSolarArcRegressive: 1 } },
    { ...placidusConverse, pdTimeKey: 'User', pdTimeKeyCustom: 0.9 }],
  ['germany', 'default', { lat: '39n54', lon: '116e24' }],
  ['germany', 'right-ascension', { lat: '39n54', lon: '116e24' }, { mpCoord: 'ra', strictFactors: true }],
  ['germany', 'declination', { lat: '39n54', lon: '116e24' }, { mpCoord: 'decl', showHouseFrames: false }],
  ['germany', 'cosmobiology', { lat: '39n54', lon: '116e24' }, { school: 'cosmo', orb: 1.5, orbPersonal: 5,
    showHouseFrames: false, showDeclination: false }],
  ['agepoint', 'default'],
  ['agepoint', 'equal-conjunction', {}, { apMethod: 'equal5', apEvents: 'conj', apYear: 'sidereal', apMaxAge: 120 }],
  ['distributions', 'default'],
  ['distributions', 'moon-exact', {}, { distReleaser: 'Moon', distMethod: 'exact', distYear: 'julian', distYears: 120 }],
  ['firdaria', 'beijing'],
  ['planetaryages', 'beijing'],
  ['ephemeris', 'beijing'],
  ['returntimeline', 'beijing'],
].map(([key, suffix, profile, settings]) => ({ id: `recheck-${key}-${suffix}`, key,
  profile: { ...beijingProfile, ...profile }, settings }));

function captureError(key, error) {
  const message = error instanceof Error ? error.message : String(error);
  return { key, status: 'error', available: false, content: '', meta: { captureError: message } };
}

function receivedReferenceResponse(trace, endpoint) {
  return trace.some(row => row.server === 'java' && row.endpoint.split('?')[0] === endpoint &&
    row.status === 200 && row.responseBodyBase64);
}

// Run the reference pages' original requests and lazy snapshot saves without rendering the panels.
async function calculatePage(Page, definition, fields, natal) {
  const endpoint = definition.divisional ? definition.endpoint.slice(1) : undefined;
  const page = new Page({ fields, value: natal, endpoint });
  page.setState = (patch, after) => {
    page.state = { ...page.state, ...patch };
    after?.();
  };
  page._mounted = true;
  try {
    if (definition.divisional) {
      await page.requestChart(page.genParams());
      return;
    }
    if (definition.key === 'relocation') {
      // London 51n30 / 0w07 as stored by the reference page after selecting the point.
      Object.assign(page.state, { relocLat: 51.5, relocLon: -0.1167, isNatalPlace: false });
    }
    await page.load();
  } finally {
    page.componentWillUnmount?.();
  }
}

export async function captureDerivedReferenceMounts(runtime, source) {
  const { api } = runtime;
  const fields = api.buildFieldObject(source.record);
  const readContext = async key => {
    const [entry] = await api.getAnalysisTechniqueContexts(source, [key]);
    if (typeof entry?.content !== 'string') throw Error(`Reference returned no context for ${key}`);
    return entry;
  };

  api.clearRegisteredProcessCaches();
  let natal, natalError;
  try {
    natal = await api.fetchChartResultForRecord(source.record);
  } catch (error) {
    natalError = error;
  }
  const natalTrace = runtime.takeTrace();
  const aggregateTrace = [...natalTrace];
  const captures = new Map();

  for (const definition of pages) {
    const { key, component, endpoint, divisional } = definition;
    api.clearRegisteredProcessCaches();
    api.clearModuleAISnapshot(key);
    let entry;
    try {
      if (!divisional && !natal) throw natalError || Error('The reference natal calculation returned no chart');
      await calculatePage(api[component], definition, fields, natal);
      entry = await readContext(key);
    } catch (error) {
      entry = captureError(key, error);
    }
    const pageTrace = runtime.takeTrace();
    const trace = divisional ? pageTrace : [...natalTrace, ...pageTrace];
    const issues = [];
    if (!entry.available || !entry.content.trim() || entry.meta?.headless ||
        entry.meta?.derivedCharts?.length !== 1 || entry.meta.derivedCharts[0] !== key) {
      issues.push('Missing current reference page snapshot');
    }
    if (!receivedReferenceResponse(pageTrace, endpoint)) issues.push(`Missing successful ${endpoint} response`);
    if (!divisional && !receivedReferenceResponse(natalTrace, '/chart')) issues.push('Missing successful natal /chart response');
    if (key === 'relocation') {
      for (const section of ['[盘面细节]', '[古典格局]']) {
        if (!entry.content.includes(section)) issues.push(`Missing ${section}`);
      }
    }
    aggregateTrace.push(...pageTrace);
    captures.set(key, { entry, trace, issues });
  }

  const key = 'astrochart_like';
  let entry;
  try {
    entry = await readContext(key);
  } catch (error) {
    entry = captureError(key, error);
  }
  const expectedOrder = pages.map(page => page.key);
  const issues = [...captures].filter(([, part]) => part.issues.length).map(([name]) => `Incomplete ${name}`);
  if (!entry.available || !entry.content.trim() ||
      JSON.stringify(entry.meta?.derivedCharts) !== JSON.stringify(expectedOrder)) {
    issues.push('Reference aggregate did not load all seven snapshots in order');
  }
  captures.set(key, { entry, trace: [...aggregateTrace, ...runtime.takeTrace()], issues });
  return captures;
}

/** A second synthetic pair in sidereal Placidus with the page's temporary male-side override. */
export async function captureRelativeReferenceScenario(runtime) {
  const { api } = runtime;
  const id = 'relative-sidereal-male-override';
  const key = 'relative';
  const settings = { hsys: 3, zodiacal: 1, siderealAyanamsa: 'lahiri', westNodeType: 'true', termsVariant: 1, triplicity: 'Ptolemaic' };
  const chart = { kind: 'natal', zone: '+08:00' };
  const inputA = { ...chart, name: '合成甲', birth: '2000-01-01 12:34:56', gpsLat: 26 + 4 / 60, gpsLon: 119 + 19 / 60, gender: 0 };
  const inputB = { ...chart, name: '合成乙', birth: '1987-03-15 12:00:00', gpsLat: 39.9, gpsLon: 116.4, gender: 1 };
  const [one, two] = await Promise.all([api.buildSourceFromArgs(inputA), api.buildSourceFromArgs(inputB)]);
  if (!one.source?.record || !two.source?.record) throw Error(`Could not build the ${id} reference profiles`);
  const a = { ...one.source.record, ...settings, lat: String(inputA.gpsLat), lon: String(inputA.gpsLon) };
  const b = { ...two.source.record, lat: String(inputB.gpsLat), lon: String(inputB.gpsLon) };
  const preferenceBirth = record => {
    const [date, time] = record.birth.split(' ');
    return { date, time, zone: record.zone, lat: record.lat, lon: record.lon };
  };
  const candidate = record => {
    const { date, time, zone } = preferenceBirth(record);
    return { name: record.name, date, time, zone, latitude: record.gpsLat, longitude: record.gpsLon, gender: record.gender };
  };
  const maleSide = 'inner', defaultMaleSide = 'outer';
  const candidateInput = { self: { ...candidate(a), ...settings }, partner: candidate(b), maleSide, defaultMaleSide };
  api.clearRegisteredProcessCaches();
  api.__resetPairSynastryCacheForTests();
  const [inner, outer] = [preferenceBirth(a), preferenceBirth(b)];
  api.rememberAshtakootaMaleSide(inner, outer, maleSide, defaultMaleSide);
  let content;
  try {
    content = await api.getPairSynastryText(a, b);
  } finally {
    api.rememberAshtakootaMaleSide(inner, outer, defaultMaleSide, defaultMaleSide);
    api.__resetPairSynastryCacheForTests();
  }
  const trace = runtime.takeTrace();
  const issues = [];
  const endpoints = ['/modern/relative', '/modern/relative', '/modern/relative', '/astroextra/relative', '/astroextra/ashtakoota'];
  if (trace.length !== endpoints.length || trace.some((row, index) =>
    row.endpoint.split('?')[0] !== endpoints[index] || !receivedReferenceResponse([row], endpoints[index]) || !row.decodedText)) {
    issues.push('Missing one of the five complete reference responses');
  }
  const eightfold = trace.find(row => row.endpoint.split('?')[0] === '/astroextra/ashtakoota');
  const result = eightfold?.decodedText && JSON.parse(eightfold.decodedText).Result;
  if (result?.maleSide !== maleSide) issues.push('The reference did not apply the temporary male-side preference');
  for (const section of ['[A对B相位]', '[合成图盘]', '[影响图盘-星盘A]', '[关系量化]', '[八重合]']) {
    if (!content.includes(section)) issues.push(`Missing ${section}`);
  }
  const entry = { key, status: issues.length ? 'incomplete' : 'ready', content, meta: { self: a, partner: b } };
  return { id, entry, candidateInput, trace, issues };
}
