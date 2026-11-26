// Independent 3.14 reference service responses and the unmodified reference
// relocation snapshot method. Run through record-v314-ai-derived.mjs so the
// release source and executing reference runtime are checked before capture.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
import ts from '../../web/node_modules/typescript/lib/typescript.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = process.env.HOROSA_ORIGINAL_SRC || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const input = JSON.parse(gunzipSync(readFileSync(path.join(root, 'web/tests/fixtures/ai-relocation-mount-oracle.json.gz'))));
const constants = readFileSync(path.join(source, 'utils/constants.js'), 'utf8');
const setting = name => new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
const sourceText = readFileSync(path.join(source, 'components/auxchart/AstroRelocationLab.js'), 'utf8');
const ast = ts.createSourceFile('AstroRelocationLab.js', sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const node = name => {
  const matches = ast.statements.filter(item => item.name?.text === name);
  if (matches.length !== 1) throw Error(`Reference function changed: ${name}`);
  return matches[0];
};
const method = name => {
  const matches = node('AstroRelocationLab').members.filter(item => item.name?.text === name);
  if (matches.length !== 1) throw Error(`Reference method changed: ${name}`);
  return matches[0].getText(ast);
};
const angles = ast.statements.filter(item => ts.isVariableStatement(item) && item.declarationList.declarations.some(decl => decl.name.getText(ast) === 'ANGLE_IDS'));
if (angles.length !== 1) throw Error('Reference angle declaration changed');
const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key) };
const aliases = {
  'opencc-js/dist/umd/cn2t.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/cn2t.js'),
  'opencc-js/dist/umd/t2cn.js': path.join(root, 'web/node_modules/opencc-js/dist/umd/t2cn.js'),
};
async function bundle(contents, filename) {
  const out = await build({ stdin: { contents, resolveDir: source, loader: 'jsx' }, bundle: true,
    platform: 'node', format: 'cjs', write: false, logLevel: 'silent', loader: { '.js': 'jsx' }, alias: aliases });
  const mod = new Module(path.join(root, filename));
  mod.filename = path.join(root, filename); mod.paths = Module._nodeModulePaths(root);
  mod._compile(out.outputFiles[0].text, mod.filename);
  return mod.exports;
}
const ref = await bundle(`
  import * as AstroConst from ${JSON.stringify(path.join(source, 'constants/AstroConst.js'))};
  import { derivedAstroSnapshotText } from ${JSON.stringify(path.join(source, 'utils/derivedAstroSnapshot.js'))};
  import { CHART_DETAIL_SETTINGS, chartDetailRequestFields, buildChartDetailsText } from ${JSON.stringify(path.join(source, 'utils/chartDetails.js'))};
  import { buildClassicalAnalysisSection } from ${JSON.stringify(path.join(source, 'utils/astroAiSnapshot.js'))};
  import { fixedStarOrbParamsFor } from ${JSON.stringify(path.join(source, 'utils/classicalChartGlobals.js'))};
  import { convertLatStrToDegree, convertLonStrToDegree } from ${JSON.stringify(path.join(source, 'components/astro/AstroHelper.js'))};
  ${angles[0].getText(ast)}
  ${['anglesOf', 'withNatalPlanetSign', 'relocClassicalBody'].map(name => node(name).getText(ast)).join('\n')}
  function getStore() { return {app:{}}; }
  let captured = '';
  function saveDerivedAstroSnapshot(_module, chart, fields, specialty) { captured = derivedAstroSnapshotText(chart, fields, specialty); }
  class Capture {
    ${['saveRelocSnapshot', 'relocChartFor', 'relocExtrasBodies'].map(method).join('\n')}
  }
  export function render(natal, result, fields, target, extras) {
    const capture = new Capture();
    capture.props = {value:natal, fields};
    // The real page rounds both initial and selected map coordinates to four decimals.
    capture.state = {relocLat:Number(convertLatStrToDegree(target.relocLat).toFixed(4)),relocLon:Number(convertLonStrToDegree(target.relocLon).toFixed(4))};
    capture.saveRelocSnapshot(result, extras);
    return captured;
  }
  export function bodies(params) { return new Capture().relocExtrasBodies(params); }
  export { buildChartDetailsText, buildClassicalAnalysisSection };
`, '__relocation_v314_reference.cjs');
const { decryptRSA } = await bundle(`export {decryptRSA} from ${JSON.stringify(path.join(source, 'utils/rsahelper'))};`, '__relocation_rsa.cjs');
async function request(endpoint, params) {
  const body = JSON.stringify(params);
  const headers = { 'Content-Type': 'application/json; charset=UTF-8', Token: '', ClientChannel: setting('ClientChannel'), ClientApp: setting('ClientApp'), ClientVer: setting('ClientVer') };
  headers.Signature = createHash('sha256').update(setting('SignatureKey') + headers.ClientChannel + headers.ClientApp + headers.ClientVer + body).digest('hex');
  const response = await fetch(`http://127.0.0.1:9999/${endpoint}`, { method: 'POST', headers, body, signal: AbortSignal.timeout(120000) });
  const raw = await response.text();
  const data = JSON.parse(response.headers.get('Encrypted') === '1' ? decryptRSA(raw) : raw);
  if (!response.ok || data.ResultCode !== 0 || !data.Result || typeof data.Result !== 'object')
    throw Error(`${endpoint}: reference response incomplete (${response.status})`);
  return data.Result;
}
const cases = [];
const requests = input.cases.map(({ id, params, target }) => ({ id, params, target }));
const birthCase = requests.find(item => item.id === 'london');
if (!birthCase) throw Error('Synthetic London input is missing');
requests.push({ id: 'london-birth', params: birthCase.params,
  target: { relocLat: birthCase.params.lat, relocLon: birthCase.params.lon } });
for (const old of requests) {
  // Only reuse the previous synthetic request inputs, never its responses/text.
  const { id, params, target } = old;
  const natal = await request('chart', params);
  const result = await request('astroextra/relocation', { ...params, ...target });
  const fields = Object.fromEntries(Object.entries(params).map(([key, value]) => [key, { value }]));
  const bodies = ref.bodies({ ...params, lat: target.relocLat, lon: target.relocLon });
  const details = await request('astroextra/chartdetails', bodies.detailsBody);
  const classical = await request('astroextra/analysis', bodies.classicalBody);
  const extras = { detailsText: ref.buildChartDetailsText(details), classicalText: ref.buildClassicalAnalysisSection(classical) };
  if (!natal.predict?.PlanetSign || !extras.detailsText.includes('[盘面细节]') || !extras.classicalText.includes('[古典格局]'))
    throw Error(`${id}: reference relocation sections incomplete`);
  const expectedBase = ref.render(natal, result, fields, target, null);
  const expected = ref.render(natal, result, fields, target, extras);
  cases.push({ id, params, target, natal, result, bodies, details, classical, extras, expectedBase, expected });
  console.log(`${id}: ${expected.length} chars`);
}
writeFileSync(path.join(root, 'web/tests/fixtures/ai-relocation-mount-v314-oracle.json'), JSON.stringify({
  source: 'Starque v3.14 original relocation method and Java/Python service chain; synthetic inputs', cases,
}, null, 2) + '\n');
