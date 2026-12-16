/** Run the designated Windows pages with their own headless build and real Java requests. */
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { createMountReferenceRuntime } from './lib/ai-mount-reference-runtime.mjs';

const entry = `
export { setKentangRootOverride } from './src/integrations/kentang/serviceRoot';
export { fetchChart } from './src/services/astro';
export { decryptResponse } from './src/utils/request';
export { default as SolarReturn } from './src/components/astro/AstroSolarReturn';
export { default as BaZi } from './src/components/cntradition/BaZi';
export { default as RiziMain } from './src/components/calendar/RiziMain';
export { default as DateTime } from './src/components/comp/DateTime';
export { mergeGlobalSetupWrite } from './src/utils/globalSetupStore';`;

function page(Component, props) {
  const instance = new Component(props);
  instance.setState = (patch, callback) => {
    const values = typeof patch === 'function' ? patch(instance.state, props) : patch;
    instance.state = { ...instance.state, ...values };
    callback?.call(instance);
  };
  return instance;
}

function birthDateTime(api, input) {
  const [year, month, date] = input.date.split('-').map(Number);
  const [hour, minute, second] = input.time.split(':').map(Number);
  return new api.DateTime({ year, month, date, hour, minute, second, zone: input.zone, ad: 1 });
}

function renderedDay(element) {
  if (!element || typeof element !== 'object') return null;
  if (Array.isArray(element)) return element.map(renderedDay).find(Boolean) || null;
  return element.props?.day?.solar ? element.props.day : renderedDay(element.props?.children);
}

async function referenceCase(api, { technique, input, selectIndex }) {
  if (technique === 'astrochart') {
    const response = await api.fetchChart(input, { cache: false, silent: true });
    if (response?.ResultCode !== 0 || !response.Result?.chart?.nongli || !response.Result.predict)
      throw Error('Original Java /chart is missing its chart or interpretation');
    return { input, result: response.Result };
  }
  if (technique === 'solarreturn') {
    const { datetime, dirZone, dirLat, dirLon, ...birth } = input;
    const chart = await api.fetchChart(birth, { cache: false, silent: true });
    if (chart?.ResultCode !== 0 || !chart.Result?.chart?.objects?.length) throw Error('Missing reference natal context');
    const panel = page(api.SolarReturn, { value: chart.Result });
    await panel.requestDirection(input);
    if (!panel.state.dirChart?.dirChart?.chart?.objects?.length) throw Error('Missing original solar-return page result');
    return { input, result: { ...panel.state.dirChart, natalChart: chart.Result } };
  }
  if (technique === 'bazi') {
    const dt = birthDateTime(api, input);
    const fields = Object.fromEntries(Object.entries({ ...input, date: dt, time: dt })
      .map(([key, value]) => [key, { value }]));
    const panel = page(api.BaZi, { fields });
    panel.state.baziOpt = { ...panel.state.baziOpt, minggongMethod: input.minggongMethod };
    const params = panel.genParams(fields);
    await panel.requestBazi(fields);
    if (!panel.state.result?.bazi?.fourColumns || panel.state.result !== panel.state.directResult)
      throw Error('Original BaZi page did not commit its complete local result');
    return { input: params, result: panel.state.result };
  }
  api.mergeGlobalSetupWrite({ dayBoundary: input.after23NewDay ? 'after23' : 'after24',
    lateZiHourMode: input.lateZiHourUseNextDay ? 'nextDay' : 'today' });
  const panel = page(api.RiziMain, {});
  panel.setState({ event: input.event, year: input.year, showAll: input.topN === 366,
    persons: input.persons.map(person => ({ ...person, date: birthDateTime(api, person) })) });
  panel.recompute();
  const { personsWithBazi, result } = panel.state;
  if (!result?.list?.length || personsWithBazi.some(person => !person.bazi)) throw Error('Missing original ranking or birth chart');
  if (selectIndex !== undefined) panel.selectRankRow(result.list[selectIndex].ymd);
  const selectedYmd = panel.state.selectedYmd;
  const detail = panel.renderDetail();
  const day = renderedDay(detail.type.type(detail.props));
  if (day?.solar?.ymd !== selectedYmd) throw Error('Missing rendered reference day');
  const persons = personsWithBazi.map(({ date, ...person }) => ({
    ...person, date: date.format('YYYY-MM-DD'), time: date.format('HH:mm:ss'), zone: date.zone,
  }));
  return { input: { ...input, selectedYmd: selectIndex === undefined ? null : selectedYmd },
    result: { persons, result, selectedYmd, day, snapshot_text: panel.saveAISnapshot() } };
}

const plan = JSON.parse(fs.readFileSync(0, 'utf8'));
const ui = path.join(plan.referenceProject, 'astrostudyui');
const runtime = await createMountReferenceRuntime({ ui, javaOrigin: plan.javaOrigin, pythonOrigin: plan.chartOrigin,
  assetsOrigin: 'http://127.0.0.1:18969', now: plan.clock, entry, captureWire: true });
try {
  for (const row of plan.cases) {
    const result = await referenceCase(runtime.api, row);
    const trace = runtime.takeTrace();
    const expectedRoutes = { astrochart: ['/chart'], solarreturn: ['/chart', '/predict/solarreturn'], bazi: [], rizi: [] }[row.technique];
    if (trace.length !== expectedRoutes.length || trace.some((req, index) =>
      req.server !== 'java' || req.endpoint !== expectedRoutes[index] || req.status !== 200 ||
      !req.responseBodyBase64 || !req.decodedText || JSON.parse(req.decodedText).ResultCode !== 0))
      throw Error(`Unexpected original page requests for ${row.id}: ${trace.map(req => req.endpoint)}`);
    for (const req of trace) {
      const wire = Buffer.from(req.responseBodyBase64, 'base64').toString('utf8');
      const response = new Response(null, { headers: { Encrypted: req.encryption } });
      if (await runtime.api.decryptResponse(wire, response) !== req.decodedText) throw Error('Recorded bytes differ from the original decoded response');
    }
    const capture = { ...result, id: row.id, technique: row.technique, referenceRevision: plan.referenceRevision,
      referenceProject: plan.referenceProject, bundleSha256: runtime.bundleSha256, clock: plan.clock, trace };
    fs.writeFileSync(path.join(plan.output, row.id + '-reference.json.gz'), gzipSync(JSON.stringify(capture)), { flag: 'wx' });
    console.log(`Reference ${row.id}: ${Object.keys(result.result).length} result fields, ${trace.length} HTTP calls`);
  }
} finally {
  runtime.close();
}
// Original page caches schedule maintenance timers past the capture.
process.exit(0);
