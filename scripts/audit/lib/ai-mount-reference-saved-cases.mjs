// Compile these entry exports alongside the reference's own headless build.
export const SAVED_CASE_REFERENCE_EXPORTS = `
export { buildLocalCaseRecord } from './src/utils/localcases';
export { extractCaseSnapshotText } from './src/utils/aiAnalysisSources';
export { fetchChart } from './src/services/astro';
export { buildChartParams } from './src/divination/engine/chartRequest';
export { suzhanFieldsForRecord } from './src/utils/aiAnalysisContext/regenChart';
export { MUNDANE_CYCLE_SETTINGS } from './src/utils/mundaneCycles';
export { default as GuiceMain } from './src/components/guice/GuiceMain';
export { default as TongSheFaMain } from './src/components/tongshefa/TongSheFaMain';
export { default as SuZhanMain } from './src/components/suzhan/SuZhanMain';
export { default as TianxingElectionMain } from './src/components/zeri/TianxingElectionMain';
export { default as QimenZeriMain } from './src/components/zeri/QimenZeriMain';
export { default as MundaneMain } from './src/components/mundane/MundaneMain';
export { default as GeomancyMain } from './src/components/geomancy/GeomancyMain';
export { default as TarotMain } from './src/components/tarot/TarotMain';
export { default as LingQiMain } from './src/components/lingqi/LingQiMain';
`;

// Use the component methods without mounting a page. State commits are
// synchronous here so their callbacks run before the writer is invoked.
function page(Component, props) {
  const instance = new Component(props);
  instance.setState = (update, callback) => {
    const patch = typeof update === 'function' ? update(instance.state, instance.props) : update;
    if (patch) instance.state = { ...instance.state, ...patch };
    callback?.call(instance);
  };
  return instance;
}

function childPage(host, predicate) {
  const element = host.render();
  const children = Array.isArray(element.props.children) ? element.props.children : [element];
  const child = children.find(item => item?.props && predicate(item.props));
  if (!child) throw Error('The reference workbench child was not found');
  return page(child.type, child.props);
}

async function saveDivinationChart(api, shell) {
  // The event shell starts at the current clock. Set the synthetic event
  // exactly as its time editor does before requesting the selected chart.
  const { ad, date, time, zone } = shell.props.fields;
  const fields = { ...shell.state.fields, ad, date, time, zone };
  shell.setState({ fields });
  const parameters = api.buildChartParams(fields);
  const response = await api.fetchChart(parameters, { cache: true, silent: true });
  if (!response?.Result?.chart?.objects?.length) throw Error('Reference /chart did not return the complete selected chart');
  shell.setState({ chart: response.Result });
  shell._mounted = true;
  try {
    await shell.saveCase();
  } finally {
    shell._mounted = false;
  }
}

const variants = {
  guice: { 'alternate-reported-numbers': { nums: [27, 4], askEvent: '另一轨策问事' } },
  tongshefa: { 'alternate-four-trigrams': { selection: { taiyin: '乾', taiyang: '坎', shaoyang: '离', shaoyin: '兑' } } },
  suzhan: { 'ascendant-house-start': { options: { szchart: 1, szshape: 1, houseStartMode: 1, ascRaMode: 'improved' } } },
  tianxing: { 'completed-moon-in-libra': { condition: { type: 'in_sign', params: { planet: 'Moon', signs: [6] } } } },
  qimenzeri: { 'completed-horse-hour-search': { condition: { type: 'pillar_ganzhi', params: { pillar: 'time', gans: [], zhis: ['午'] } } } },
  geomancy: { 'alternate-seed-turned-house': { seed: 17, turnTo: 4 } },
  tarot: { 'upright-single-card': { spreadType: 'single', seed: 'v314-saved-upright-29', useReversals: false, count: 1 } },
  lingqi: { 'late-zi-manual-faces': { divTime: '2020-06-03 23:15:00', counts: [4, 0, 2] } },
};

function searchTree(condition) {
  return { kind: 'group', joiner: 'all', negate: false,
    children: [{ kind: 'leaf', joiner: 'all', negate: false, ...condition }] };
}

async function runTianxingSearch(host) {
  const requests = [];
  const explainInterval = host.explainInterval;
  host.explainInterval = row => {
    const pending = explainInterval(row);
    requests.push(pending);
    return pending;
  };
  await host.runSearch();
  await Promise.allSettled(requests);
  await new Promise(resolve => setImmediate(resolve));
  if (!host.state.results?.length || !host.state.snapshotExplains?.some(explain => explain?.tree)) {
    throw Error(`Reference Tianxing did not finish a matched search with a real explanation: ${host.state.scanErr || ''}`);
  }
}

const methods = {
  guice({ api, props, recipe }) {
    const board = page(api.GuiceMain, props);
    const nums = recipe.nums ?? [12, 8];
    board.setState({
      settings: { ...board.state.settings, qiguaFa: 'baoshu' },
      inputs: { numsText: nums.join(','), askEvent: recipe.askEvent ?? '保存的轨策问事' },
    });
    board.doQiGua();
    if (!board.state.gua || !board.getPan() || board.ctx().pillars?.length !== 4) {
      throw Error(`Reference Guice did not cast a complete board${board.state.error ? `: ${board.state.error}` : ''}`);
    }
    board.clickSaveCase();
    // Mobile computes and archives its own qi, pan and snapshotText from this input.
    const { qiguaFa, ...settings } = board.state.settings;
    return {
      options: { fa: qiguaFa, ...settings },
      settings: { schema: 'guice-case-v1', module: 'guice' },
      cast: { nums, askEvent: board.state.inputs.askEvent, shiyingInputs: {} },
    };
  },
  tongshefa({ api, props, recipe }) {
    const board = page(api.TongSheFaMain, props);
    for (const [key, value] of Object.entries(recipe.selection ?? {})) board.changeSelect(key, value);
    board.handleSnapshotRefreshRequest({ detail: { module: 'tongshefa' } });
    board.clickSaveCase();
    // Mobile constructs result.selection and result.snapshot from the same four trigrams.
    return { options: { ...board.state.selected }, settings: { schema: 'tongshefa-case-v1', module: 'tongshefa' } };
  },
  async suzhan({ api, props, moment, recipe }) {
    const options = recipe.options ?? { szchart: 1, szshape: 1, houseStartMode: 0 };
    const record = { ...moment, hsys: 1, zodiacal: 0, doubingSu28: 0,
      ...(options.ascRaMode ? { ascRaMode: options.ascRaMode } : {}), payload: { options } };
    const value = await api.fetchChartResultForRecord(record);
    if (!value?.chart?.objects?.length) throw Error('Reference /chart did not return the complete SuZhan chart');
    const board = page(api.SuZhanMain, { ...props, fields: api.suzhanFieldsForRecord(record), value });
    board.clickSaveCase();
    // Mobile fetches its equivalent chart with fetchSuzhanChart and saves it with buildSuZhanCase.
    return { chart: { hsys: record.hsys, zodiacal: record.zodiacal, doubingSu28: record.doubingSu28 },
      options, cast: { lat: record.lat, lon: record.lon } };
  },
  async tianxing({ api, props, moment, recipe }) {
    const host = page(api.TianxingElectionMain, props);
    const date = moment.divTime.split(' ')[0];
    host.setState({ cfg: { ...host.state.cfg, startDate: date, endDate: date,
      startTime: '12:00', endTime: '12:30', gpsLat: moment.gpsLat, gpsLon: moment.gpsLon,
      zone: moment.zone, pos: moment.pos }, cfgSeeded: true });
    if (recipe.condition) {
      host.setState({ tree: searchTree(recipe.condition) });
      await runTianxingSearch(host);
    }
    const shell = childPage(host, props => props.saveModule === 'tianxing');
    await saveDivinationChart(api, shell);
    const { startDate, startTime, endDate, endTime, gpsLat, gpsLon, zone, ...scanOptions } = host.buildScanBase();
    const geo = { gpsLat, gpsLon, zone, pos: host.state.cfg.pos };
    // Send only the input configuration so the candidate executes its own search.
    return { kind: 'zeri', chart: { hsys: shell.state.fields.hsys.value, zodiacal: shell.state.fields.zodiacal.value,
      tradition: shell.state.fields.tradition.value, after23NewDay: shell.state.fields.after23NewDay.value,
      lateZiHourUseNextDay: shell.state.fields.lateZiHourUseNextDay.value },
      settings: { schema: 'zeri-tianxing-v1', module: 'tianxing' },
      cast: { cfg: host.state.cfg, geo, options: scanOptions, tree: host.state.tree, executeSearch: Boolean(recipe.condition) } };
  },
  async qimenzeri({ api, props, moment, recipe }) {
    const host = page(api.QimenZeriMain, props);
    const date = moment.divTime.split(' ')[0];
    host.setState({ cfg: { startDate: date, endDate: date,
      startTime: recipe.condition ? '11:30' : '12:00', endTime: recipe.condition ? '13:30' : '12:30' } });
    const board = childPage(host, props => props.techniqueScope === 'qimenzeri');
    const options = { ...board.state.options, paiPanType: 3, qijuMethod: 'zhirun', school: '转盘',
      timeAlg: 0, after23NewDay: 1, lateZiHourUseNextDay: 1,
      jieQiType: 1, yearGanZhiType: 2, monthGanZhiType: 1, dayGanZhiType: 1 };
    board.setState({ options, chartCategory: 'shi' });
    if (recipe.condition) {
      host.setState({ tree: searchTree(recipe.condition), draftOptions: options,
        geo: { zone: moment.zone, lat: moment.lat, lon: moment.lon, gpsLat: moment.gpsLat, gpsLon: moment.gpsLon,
          pos: moment.pos, ad: 1, gender: moment.gender } });
      await host.runSearch();
      if (!host.state.results?.length || !host.explainRowSync(host.state.results[0])?.tree)
        throw Error(`Reference QimenZeri did not finish a matched search with a real explanation: ${host.state.scanErr || ''}`);
    }
    // Request the selected chart after the search so the original page's live
    // snapshot reflects both the chosen chart and the current completed search.
    await board.requestNongli(props.fields, true);
    if (!Array.isArray(board.state.pan?.cells) || board.state.pan.cells.length !== 9) {
      throw Error('Reference QimenZeri did not return a complete nine-palace board');
    }
    board.clickSaveCase();
    const { cfg, geo, options: scanOptions, tree } = host.casePayloadExtra().zeri;
    return { kind: 'zeri', options: { ...options, chartCategory: 'shi' },
      settings: { schema: 'zeri-qimen-v1', module: 'qimenzeri' },
      cast: { cfg, geo, options: scanOptions, tree, executeSearch: Boolean(recipe.condition) } };
  },
  async mundane({ api, props }) {
    const host = page(api.MundaneMain, props);
    const shell = childPage(host, props => props.saveModule === 'mundane');
    shell.setState({ extra: { ...shell.state.extra, mundaneType: 'cycles', mundaneRuleset: 'modern' } });
    await saveDivinationChart(api, shell);
    if (!host.state.cycleTableText) throw Error('Reference Mundane did not return the requested cycle table');
    // Mobile saves its own selected chart and calls its cycle table for this source.
    return { kind: 'germany', chart: { hsys: shell.state.fields.hsys.value, zodiacal: shell.state.fields.zodiacal.value,
      tradition: shell.state.fields.tradition.value },
      settings: { schema: 'divination-mundane-v1', module: 'mundane', extra: { type: 'cycles', rulesetKey: 'modern',
        cycleSettings: api.MUNDANE_CYCLE_SETTINGS.load(), cycleYears: {} } } };
  },
  async geomancy({ api, props, recipe }) {
    const board = page(api.GeomancyMain, props);
    const seed = recipe.seed ?? 7, turnTo = recipe.turnTo ?? 7;
    board.setState({ seedMode: 'manual', manualSeed: seed, turnTo });
    await board.clickCast();
    const reading = board.state.result?.reading;
    if (Number(reading?.seed) !== seed || reading?.derived?.turn_to !== turnTo)
      throw Error('Reference Geomancy did not return the saved seed and turned house');
    board.clickSaveCase();
    // Mobile requests its own geomancy result at the same time, with these options.
    return { useRecordOptions: true };
  },
  tarot({ api, props, recipe }) {
    const board = page(api.TarotMain, props);
    board.setState({ deckId: 'rws', spreadType: recipe.spreadType ?? 'three', seedMode: 'manual',
      manualSeed: recipe.seed ?? 'v314-saved-manual-17', useReversals: recipe.useReversals ?? board.state.useReversals,
      question: '合成档案测试', clarifierShown: false });
    board.drawCards();
    if (board.state.lastSeed !== board.state.manualSeed || board.state.reading?.draws?.length !== (recipe.count ?? 3)) {
      throw Error('Reference Tarot did not return the fixed draw');
    }
    board.clickSaveCase();
    // Mobile calls readNativeStarque with the reference input settings and saves
    // its own independent result in a nativeSnapshot archive.
    return { useRecordOptions: true, cast: { reportOptions: { clarifier: false } } };
  },
  lingqi({ api, props, recipe }) {
    const board = page(api.LingQiMain, props);
    board.setState({ question: '保存的问事', category: recipe.counts ? 'travel' : 'career', display: 'simp',
      ...(recipe.counts ? { zhuVisible: { ...board.state.zhuVisible, yan: false, shi: false } } : {}) });
    board.toggleManualMode(true);
    const counts = recipe.counts ?? [1, 1, 1];
    counts.forEach((count, i) => board.setCountDirect(i, count));
    board.clickSaveCase();
    // Mobile submits the same frozen manual faces then saves its own RPC result.
    return { kind: 'lingqijing', cast: { faces: board.state.faces, manualMode: true, textMode: 'simplified',
      question: board.state.question, category: board.state.category, visible: board.state.zhuVisible } };
  },
};

export const REFERENCE_SAVED_CASE_KEYS = Object.freeze(Object.keys(methods));
export const REFERENCE_SAVED_CASE_VARIANTS = Object.freeze(Object.entries(variants)
  .flatMap(([key, recipes]) => Object.keys(recipes).map(id => Object.freeze({ key, id }))));

export async function buildReferenceSavedCase(api, timepointSource, key, variantId = 'default') {
  if (!Object.hasOwn(methods, key) || timepointSource?.sourceType !== 'timepoint') {
    throw Error(`Cannot build a saved reference scenario for ${key}`);
  }
  const recipe = variantId === 'default' ? {} : variants[key]?.[variantId];
  if (!recipe) throw Error(`Unknown saved reference variant for ${key}: ${variantId}`);
  const moment = { ...timepointSource.record, pos: '合成地点', ...(recipe.divTime ? { divTime: recipe.divTime } : {}) };
  const fields = api.buildFieldObject(moment);
  let values;
  const dispatch = action => {
    if (action.type !== 'astro/openDrawer' || action.payload?.key !== 'caseadd') return;
    if (values) throw Error(`The reference writer emitted more than one ${key} record`);
    values = action.payload.record;
  };
  const input = await methods[key]({ api, props: { fields, dispatch }, moment, recipe });
  if (values?.sourceModule !== key || values.caseType !== key || values.divTime !== moment.divTime ||
      values.zone !== moment.zone || Number(values.gpsLat) !== Number(moment.gpsLat) ||
      Number(values.gpsLon) !== Number(moment.gpsLon) || Number(values.gender) !== Number(moment.gender)) {
    throw Error(`The reference ${key} writer did not save the requested source`);
  }
  const cid = `synthetic-v314-saved-${key}${variantId === 'default' ? '' : `-${variantId}`}`;
  const record = api.buildLocalCaseRecord({ ...values, cid });
  const extracted = api.extractCaseSnapshotText(record);
  if (extracted.snapshotStatus !== 'ready' || !extracted.content.trim()) throw Error(`Reference ${key} archive has no frozen snapshot`);
  const [date, time] = record.divTime.split(' ');
  const options = input.useRecordOptions ? extracted.payload.options : input.options;
  return {
    source: { id: record.cid, sourceType: 'case', title: record.event, module: record.sourceModule,
      time: record.divTime, zone: record.zone, tags: [], snapshotStatus: extracted.snapshotStatus, updatedAt: record.updateTime, record },
    candidateInput: {
      kind: input.kind || key,
      params: { date, time, zone: record.zone, latitude: record.gpsLat, longitude: record.gpsLon,
        gender: Number(record.gender) === 0 ? 'female' : 'male', cityName: record.pos, ...input.chart,
        ...(options ? { options } : {}) },
      ...(input.settings ? { settings: input.settings } : {}),
      ...(input.cast ? { cast: input.cast } : {}),
    },
  };
}
