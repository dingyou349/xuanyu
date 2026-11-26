// Compare complete profection responses around the reference solar-return boundary.
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const referenceDirectory = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const nativeApi = process.env.HOROSA_PROFECTION_API || 'http://127.0.0.1:18799';
const output = process.env.HOROSA_PROFECTION_BOUNDARY_OUT || 'G:/CodexTemp/horosa-progressions-verify/profection-boundary-v313';
const cases = [
  ['tropical-before-birth', 0, '', '1990-05-17 10:00:00'],
  ['tropical-one-second-before-birth', 0, '', '1990-05-18 09:59:59'],
  ['tropical-birth', 0, '', '1990-05-18 10:00:00'],
  ['tropical-one-second-after-birth', 0, '', '1990-05-18 10:00:01'],
  ['tropical-first-return-before', 0, '', '1991-05-18 15:40:00'],
  ['tropical-first-return-exact', 0, '', '1991-05-18 15:42:21'],
  ['tropical-first-return-between', 0, '', '1991-05-18 15:45:33'],
  ['tropical-2000-between', 0, '', '2000-05-17 20:08:35'],
  ['tropical-2026-between', 0, '', '2026-05-18 03:08:19'],
  ['tropical-2026-after', 0, '', '2026-05-18 03:20:00'],
  ['lahiri-2026-between', 1, 'lahiri', '2026-05-18 09:22:46'],
  ['raman-2026-before', 1, 'raman', '2026-05-18 10:00:00'],
  ['raman-2026-between', 1, 'raman', '2026-05-19 03:23:40'],
  ['raman-2026-after', 1, 'raman', '2026-05-20 04:00:00'],
  ['raman-current', 1, 'raman', '2026-10-31 08:00'],
  ['fagan-2026-between', 1, 'fagan', '2026-05-17 22:23:02'],
  ['fagan-current', 1, 'fagan', '2026-10-31 08:00'],
];
if (process.env.HOROSA_PROFECTION_ALL_AYANAMSA === '1') {
  const source = await readFile('web/src/renderers/astroSettings/astroOriginalSettingsOptions.ts','utf8');
  const block = source.match(/ASTRO_SIDEREAL_AYANAMSA_KEYS\s*=\s*\[([\s\S]*?)\]\s*as const/)?.[1];
  const keys = block ? [...block.matchAll(/'([^']+)'/g)].map(m => m[1]) : [];
  if (keys.length !== 47 || new Set(keys).size !== 47) throw Error('Unexpected ayanamsa option list');
  cases.push(...keys.map(key => [`ayanamsa-${key}`,1,key,'2026-10-31 08:00']));
  cases.push(['ayanamsa-user-1',1,'user','2026-10-31 08:00',{userAyanT0:2451545,userAyanDeg:23.85}],
    ['ayanamsa-user-2',1,'user','2026-10-31 08:00',{userAyanT0:2433282.5,userAyanDeg:22.5}]);
}
const build = await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference version');
const reference = await createReferenceClient(referenceDirectory);
const report = [];
await mkdir(output, { recursive: true });
for (const [label, zodiacal, siderealAyanamsa, datetime, extra={}] of cases) {
  const common = { date:'1990-05-18', time:'10:00:00', ad:1, zone:'+08:00', dirZone:'+08:00',
    lon:'120e10', lat:'30n15', hsys:1, siderealAyanamsa, datetime, nodeRetrograde:true, asporb:1, ...extra };
  const refParams = { ...common, gpsLat:30.25, gpsLon:120.16666666666667, zodiacal:zodiacal?'Sidereal':'Tropical', tradition:false, tmType:'y' };
  const localParams = { ...common, gender:'male', zodiacal };
  const expected = await reference('/predict/profection', refParams);
  const response = await fetch(`${nativeApi}/api/v1/predict/native`, {
    method:'POST', headers:{'content-type':'application/json'},
    body:JSON.stringify({endpoint:'astro_predictive_native',method:'profection',params:localParams}),
    signal:AbortSignal.timeout(120000),
  });
  const actual = await response.json();
  const result = expected.data.Result ?? expected.data;
  const objects = result?.chart?.objects;
  if (expected.status !== 200 || response.status !== 200 || Number(actual.ResultCode) !== 0 || !Array.isArray(objects)) {
    throw Error(`${label}: unexpected response status`);
  }
  const oracleObjects = ['Sun','North Node','South Node'].map(id => {
    const obj = objects.find(x => x.id === id);
    if (!obj) throw Error(`${label}: missing ${id}`);
    return {id, lon:obj.lon};
  });
  const diff = exactDifferences(result, actual.Result);
  report.push({label,refParams,localParams,oracleObjects,diff});
  console.log(JSON.stringify({label,count:diff.count,first:diff.examples[0]}));
}
await writeFile(`${output}/report.json`, JSON.stringify({referenceBuild:'7d09acb4b75bd1312a312fbee168497a3f59d70a',cases:report},null,2));
if (process.env.HOROSA_PROFECTION_RECORD === '1') {
  const fixture = report.map(({label,localParams,oracleObjects}) => ({label,params:localParams,objects:oracleObjects}));
  await mkdir('rust/horosa-service/test-data',{recursive:true});
  await writeFile('rust/horosa-service/test-data/profection-boundary-v313.json',JSON.stringify(fixture,null,2)+'\n');
}
if (report.some(item => item.diff.count)) process.exitCode = 1;
