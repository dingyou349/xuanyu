// Capture actual reference /chart + /germany/midpoint responses and run its formatter.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read = file => readFileSync(path.join(source, file), 'utf8');
const main = read('components/germany/AstroMidpoint.js');
const constants = read('utils/constants.js');
const setting = name => new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
const imp = (spec, file) => `import ${spec} from ${JSON.stringify(path.join(source, file))};`;
const entry = [
  imp('* as AstroConst', 'constants/AstroConst'),
  imp('{signDegMin, astroMsgText as msg}', 'components/astro/AstroHelper'),
  imp('{buildAstroSnapshotContent}', 'utils/astroAiSnapshot'),
  imp('{getStoredUranianDisplay, dialBaseDegText, dialBaseLabel}', 'components/germany/UranianDialStyle'),
  imp('{personalSetForSchool, SCHOOL_OPTIONS, germanyMidpointRequestParams, schoolToBackendParams}', 'components/germany/UranianSchools'),
  imp('{medicalMeaning, factorLabel}', 'data/uranianMeanings'),
  imp('{tnpReferenceList, TNP_CALIBRE_NOTE, TNP_GROUP_LABEL}', 'data/uranianTnpReference'),
  imp('{planetaryPictures, midpointList, spiegelContacts, solarArcDirections, compositeChart, SA_RATE, planetHouse, rectificationHits}', 'utils/uranianDial'),
  imp('{solveFormula, formulaHitText}', 'utils/uranianFormula'),
  imp('{momentOfCivilDateTimeStr}', 'utils/civilMoment'),
  `import moment from ${JSON.stringify(path.resolve(source, '../node_modules/moment'))};`,
  main.slice(main.indexOf('const SA_KEY_LABEL'), main.indexOf('\n', main.indexOf('const SA_KEY_LABEL'))),
  main.slice(main.indexOf('const SNAP_URANIAN'), main.indexOf('\n', main.indexOf('const SNAP_URANIAN'))),
  main.slice(main.indexOf('function round3'), main.indexOf('// PERF-R8 P2')),
  main.slice(main.indexOf('export function buildDeclinationSection'), main.indexOf('// 供 AI 分析无头复算')),
  main.slice(main.indexOf('const HF_FRAMES'), main.indexOf('class AstroMidpoint')),
  'export {getStoredUranianDisplay, germanyMidpointRequestParams, schoolToBackendParams, compositeChart};',
].join('\n');
const aliases = {
  'opencc-js/dist/umd/cn2t.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/cn2t.js'),
  'opencc-js/dist/umd/t2cn.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/t2cn.js'),
};
async function bundle(contents, filename) {
  const out = await build({ stdin: { contents, resolveDir: source, loader: 'jsx' }, bundle: true, platform: 'node',
    format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' }, alias: aliases });
  const module = new Module(path.join(root, filename));
  module.filename = path.join(root, filename); module.paths = Module._nodeModulePaths(root);
  module._compile(out.outputFiles[0].text, module.filename);
  return module.exports;
}
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
const { buildGermanySnapshotText, getStoredUranianDisplay, germanyMidpointRequestParams, schoolToBackendParams, compositeChart } = await bundle(entry, '__germany_reference.cjs');
const { decryptRSA } = await bundle(`export { decryptRSA } from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, '__germany_rsa.cjs');
async function request(endpoint, params) {
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`http://127.0.0.1:9999${endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(60000) });
  const raw = await response.text();
  const parsed = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || parsed.ResultCode !== 0 || !parsed.Result) throw Error(`${endpoint}: reference unavailable (${response.status})`);
  return parsed.Result;
}
const cases = [
  { id: 'default', birth: { date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '26n04', lon: '119e19' }, options: {} },
  { id: 'cosmo', birth: { date: '1990/03/15', time: '10:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, options: { school: 'cosmo', orb: 1.5, orbPersonal: 5, showHouseFrames: false, showDeclination: false } },
  { id: 'right-ascension', birth: { date: '1988/05/20', time: '12:30:00', zone: '+08:00', lat: '31n12', lon: '121e30' }, options: { mpCoord: 'ra', strictFactors: true } },
  { id: 'declination', birth: { date: '2023/03/25', time: '23:50:00', zone: '-05:00', lat: '40n42', lon: '74w00' }, options: { mpCoord: 'decl', showHouseFrames: false } },
  { id: 'coordinate-seconds', birth: { date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '26n04:35', lon: '119e18:55' }, options: {} },
  { id: 'coordinate-north-east-limit', birth: { date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '90n00:00', lon: '180e00:00' }, options: {} },
  { id: 'coordinate-south-west-limit', birth: { date: '2000/01/01', time: '12:34:56', zone: '+08:00', lat: '90s00:00', lon: '180w00:00' }, options: {} },
  { id: 'stored-tools', birth: { date: '1990/03/15', time: '10:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, options: {},
    stored: { showPlanetPicture: true, showDiffList: true, dialBase: 45, saKey: 'cardan', formula: 'Sun+Moon-Mars',
      rectifyEvents: [{ label: '事业', date: '2020-01-02', type: 'career' }] } },
  { id: 'composite-davison', birth: { date: '1990/03/15', time: '10:00:00', zone: '+08:00', lat: '30n00', lon: '120e00' }, options: {},
    stored: { showComposite: true, showDavison: true, synastryPeople: ['lib:partner'] },
    partner: { date: '1988/05/20', time: '12:30:00', zone: '+08:00', lat: '31n12', lon: '121e30', gpsLat: 0, gpsLon: 0,
      hsys: 1, zodiacal: 0, siderealAyanamsa: '', tradition: false, predictive: 0, name: '测试伙伴', pos: '' } },
];
for (const item of cases) {
  const params = { ...item.birth, gpsLat: 0, gpsLon: 0, hsys: 1, zodiacal: 0, siderealAyanamsa: '', tradition: 0,
    strongRecption: 0, simpleAsp: 0, virtualPointReceiveAsp: 0, predictive: 0, name: '', pos: '' };
  const disp = { ...getStoredUranianDisplay(), ...item.stored, ...item.options };
  const fields = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, { value }]));
  fields.date = { value: { format: fmt => fmt === 'YYYY/MM/DD' ? params.date : params.date.replace(/\//g, '-') } };
  fields.time = { value: { format: () => params.time } };
  const chart = await request('/chart', { ...params, cid: null });
  const midpoint = await request('/germany/midpoint', { ...params, ...germanyMidpointRequestParams(disp, item.partner || null) });
  let extras = null;
  if (item.partner) {
    const [partnerChart, partnerMidpoint] = await Promise.all([
      request('/chart', { ...item.partner, cid: null }),
      request('/germany/midpoint', { ...item.partner, ...schoolToBackendParams(disp.school) }),
    ]);
    item.partnerChart = partnerChart; item.partnerMidpoint = partnerMidpoint;
    const ids = new Set(['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node', 'South Node', 'Asc', 'MC']);
    const points = (root, mp) => {
      const seen = new Set(), out = [];
      for (const p of [...(root.chart.objects || []), ...(root.chart.angles || [])]) {
        if (ids.has(p.id) && Number.isFinite(Number(p.lon)) && !seen.has(p.id)) {
          out.push({ id: p.id, lon: Number(p.lon) }); seen.add(p.id);
        }
      }
      (mp.tnp || []).forEach(p => out.push({ id: p.id, lon: p.lon }));
      return out;
    };
    extras = { compositePts: compositeChart(points(chart, midpoint), points(partnerChart, partnerMidpoint)), partnerLabel: item.partner.name };
    item.extras = extras;
  }
  item.params = params; item.disp = disp; item.chart = chart; item.midpoint = midpoint;
  item.expected = buildGermanySnapshotText(params, chart, midpoint, fields, extras, disp);
  console.log(`${item.id}: ${item.expected.length} 字`);
}
writeFileSync(path.join(root, 'web/tests/fixtures/ai-germany-mount-v313-oracle.json'), JSON.stringify({
  source: 'Starque /chart, /germany/midpoint and AstroMidpoint.buildGermanySnapshotText',
  formatterSha256: createHash('sha256').update(main).digest('hex'), cases,
}, null, 2) + '\n');
