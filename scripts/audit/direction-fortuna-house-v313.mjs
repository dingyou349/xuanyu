// Compare complete predictive responses with installed 3.13, including
// Fortuna whole-sign house membership and the derived surround tables.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const source = process.env.HOROSA_REFERENCE_SOURCE || 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const api = process.env.HOROSA_FORTUNA_API || 'http://127.0.0.1:8090';
const out = process.env.HOROSA_FORTUNA_OUT || 'C:/Users/mi/AppData/Local/Temp/horosa-fortuna-house-v313';
const numericTolerance = 1e-12;
const version = await (await fetch('http://127.0.0.1:8003/build-info.json')).json();
if (version.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const ref = await createReferenceClient(source);
const profiles = {
  day: { date:'1990-01-01', time:'12:00:00' },
  night: { date:'1990-01-01', time:'23:00:00' },
};
const cases = [
  ...[0, 1, 8, 23, 24].flatMap(hsys => ['givenyear', 'solar', 'lunar'].map(kind => ({ profile:'day', hsys, kind }))),
  ...['givenyear', 'solar', 'lunar'].map(kind => ({ profile:'night', hsys:24, kind })),
  ...[['precise', 'withLatitude'], ['hellenistic', 'ecliptic'], ['hellenistic', 'withLatitude']]
    .map(([variant, latitude]) => ({ profile:'day', hsys:24, kind:'solar', variant, latitude })),
];
const rows = [];
const natalRows = [];
await mkdir(out, { recursive:true });
for (const hsys of [0, 1, 8, 24]) for (const [profile, birth] of Object.entries(profiles)) {
  const params = { date:birth.date.replaceAll('-', '/'), time:birth.time, zone:'+08:00', lat:'30n00', lon:'120e00', hsys, zodiacal:0 };
  try {
    const expectedResponse = await ref('/chart', params);
    const response = await fetch(`${api}/api/v1/pc/operations`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({version:1, operation:'astro.chart', params}), signal:AbortSignal.timeout(120000) });
    const actualBody = await response.json();
    const expected = expectedResponse.data?.Result, actual = actualBody?.response?.Result;
    const project = result => {
      const houses = result?.chart?.houses;
      if (!Array.isArray(houses) || houses.length !== 12 || houses.some(house =>
        typeof house.id !== 'string' || typeof house.lon !== 'number' || typeof house.size !== 'number'
        || typeof house.hsys !== 'string' || !Array.isArray(house.planets))) throw Error('Missing complete natal house data');
      if (!result?.surround || typeof result.surround.houses !== 'object' || result.surround.houses === null) throw Error('Missing natal house surround data');
      return { houses:houses.map(({id, lon, size, hsys, planets}) => ({id, lon, size, hsys, planets})), surroundHouses:result.surround.houses };
    };
    const difference = exactDifferences(project(expected), project(actual), 30);
    const row = { profile, hsys, status:[expectedResponse.status, response.status], code:[expectedResponse.data?.ResultCode, actualBody?.response?.ResultCode], difference };
    natalRows.push(row);
    console.log(JSON.stringify({ natal:true, ...row }));
  } catch (error) {
    natalRows.push({ profile, hsys, error:String(error.stack || error) });
    console.error(JSON.stringify(natalRows.at(-1)));
  }
}
for (const test of cases) {
  const profile = profiles[test.profile];
  const datetime = test.kind === 'givenyear' ? '2027-01-01 11:37:37' : test.kind === 'solar' ? '2026-01-01 12:00:00' : '2026-07-01 12:00:00';
  const common = { date:profile.date, time:profile.time, ad:1, zone:'+08:00', lon:'120e00', lat:'30n00', hsys:test.hsys, tradition:false, zodiacal:'Tropical', siderealAyanamsa:'', datetime, dirLat:'30n00', dirLon:'120e00', dirZone:'+08:00', gpsLat:30, gpsLon:120, tmType:'y', nodeRetrograde:false, asporb:1 };
  const givenParams = { date:profile.date.replaceAll('-', '/'), time:profile.time, zone:'+08:00', lat:'30n00', lon:'120e00', latitude:30, longitude:120, datetime, dirZone:'+08:00', dirLat:30, dirLon:120, hsys:test.hsys, zodiacal:0, asporb:1 };
  const localReturn = { date:profile.date.replaceAll('-', '/'), time:profile.time, zone:'+08:00', lat:'30', lon:'120', gender:'male', hsys:test.hsys, zodiacal:0, siderealAyanamsa:'lahiri', targetDate:datetime.slice(0, 10).replaceAll('-', '/'), targetTime:datetime.slice(11), asporb:1, returnZone:'+08:00', returnType:test.kind };
  if (test.variant) { common.solarReturnVariant = test.variant; localReturn.solarReturnVariant = test.variant; }
  if (test.latitude) { common.returnLatitudeMode = test.latitude; localReturn.returnLatitudeMode = test.latitude; }
  try {
    const expectedResponse = await ref(test.kind === 'givenyear' ? '/predict/givenyear' : `/predict/${test.kind}return`, test.kind === 'givenyear' ? givenParams : common);
    const actualResponse = await fetch(`${api}/api/v1/predict/native`, { method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify({endpoint:'astro_predictive_native', method:test.kind === 'givenyear' ? 'transits' : 'solar_lunar_return', params:test.kind === 'givenyear' ? givenParams : localReturn}), signal:AbortSignal.timeout(120000) });
    const actualBody = await actualResponse.json();
    const expected = expectedResponse.data.Result ?? expectedResponse.data, actual = actualBody.Result ?? actualBody;
    if (!expected?.dirChart?.chart?.objects?.length || !actual?.dirChart?.chart?.objects?.length) throw Error('Missing full predictive chart');
    for (const result of [expected, actual]) for (const part of [result, result?.secLuneReturn]) {
      if (part?.dirParams?.zodiacal === 0) part.dirParams.zodiacal = 'Tropical';
      if (part?.dirParams?.zodiacal === 1) part.dirParams.zodiacal = 'Sidereal';
    }
    const raw = exactDifferences(expected, actual, 100000);
    if (raw.count > raw.examples.length) throw Error('Too many differences to classify');
    const significant = raw.examples.filter(item => !(typeof item.expected === 'number' && typeof item.actual === 'number'
      && Number.isFinite(item.expected) && Number.isFinite(item.actual) && Math.abs(item.expected - item.actual) <= numericTolerance));
    const difference = { count:raw.count, numericCount:raw.numericCount, maximumNumericDelta:raw.maximumNumericDelta,
      numericTolerance, toleratedCount:raw.count-significant.length, significantCount:significant.length,
      examples:raw.examples.slice(0, 30), significantExamples:significant.slice(0, 30) };
    const labels = [expected, actual].map(result => result.dirChart.chart.houses.map(house => house.hsys));
    const row = { ...test, date:expected.date, status:[expectedResponse.status, actualResponse.status], code:[expectedResponse.data.ResultCode, actualBody.ResultCode], secondLunar:!!expected.secLuneReturn, labels, difference };
    rows.push(row);
    console.log(JSON.stringify({ ...test, date:row.date, status:row.status, count:difference.count, significant:difference.significantCount, maxDelta:difference.maximumNumericDelta, secondLunar:row.secondLunar, examples:difference.examples.slice(0, 5) }));
  } catch (error) {
    rows.push({ ...test, error:String(error.stack || error) });
    console.error(JSON.stringify(rows.at(-1)));
  }
}
await writeFile(`${out}/report.json`, JSON.stringify({referenceBuild:version.commit, api, natalRows, rows}, null, 2));
if (natalRows.some(row => row.error || row.status?.some(status => status !== 200) || row.code?.some(code => code !== 0) || row.difference?.count)
  || rows.some(row => row.error || row.status?.some(status => status !== 200) || row.code?.some(code => code !== 0) || row.difference?.significantCount || (row.hsys === 24 && row.labels?.some(labels => labels.some(label => label !== 'Whole Sign'))))) process.exitCode = 1;
