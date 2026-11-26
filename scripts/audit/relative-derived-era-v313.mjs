import { mkdir, writeFile } from 'node:fs/promises';
import { partnersFromChartParams, partnerToOriginalParams, timeSpaceInput, marksInputs, middleChartNativeParams } from '../../web/src/platform/relative/relativeMobile.ts';

const version = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (version.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const cases = [
  { id: 'bce-to-ce', a: ['0044-03-15', -1, '+00:00'], b: ['2000-03-15', 1, '+00:00'] },
  { id: 'ce-to-bce', a: ['2000-03-15', 1, '+00:00'], b: ['0044-03-15', -1, '+00:00'] },
  { id: 'early-midpoint-bce', a: ['1000-03-15', -1, '+08:00'], b: ['0044-03-15', 1, '-05:00'] },
  { id: 'early-midpoint-bce-reversed', a: ['0044-03-15', 1, '-05:00'], b: ['1000-03-15', -1, '+08:00'] },
];
async function post(url, body) {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(120000) });
  const data = await response.json();
  if (!response.ok) throw Error(`${url}: HTTP ${response.status}: ${JSON.stringify(data)}`);
  return data;
}
const report = [];
for (const c of cases) {
  const [date, ad, zone] = c.a, [secondDate, secondAd, secondZone] = c.b;
  const pair = partnersFromChartParams({ date, ad, zone, time: '12:00:00', latitude: 26, longitude: 119,
    secondDate, secondAd, secondZone, secondTime: '12:00:00', secondLatitude: 26, secondLongitude: 119 });
  if (!pair) throw Error(`${c.id}: pair invalid`);
  for (const relative of [3, 4]) {
    const ref = await post('http://127.0.0.1:8899/modern/relative', {
      relative, inner: partnerToOriginalParams(pair.a), outer: partnerToOriginalParams(pair.b), hsys: 1, zodiacal: 0,
    });
    const inputs = relative === 3 ? [timeSpaceInput(pair)] : [marksInputs(pair).a, marksInputs(pair).b];
    const expected = relative === 3 ? [ref] : [ref.inner, ref.outer];
    for (let index = 0; index < inputs.length; index++) {
      const params = middleChartNativeParams(inputs[index], { ad, hsys: 1, zodiacal: 0 });
      delete params.latitude; delete params.longitude;
      const envelope = await post('http://127.0.0.1:8090/api/v1/pc/operations', {version: 1, operation: 'astro.relative.chart', params});
      const local = envelope.response?.Result, reference = expected[index], errors = [];
      if (!local?.chart || !reference?.chart) throw Error(`${c.id}/${relative}/${index}: missing chart`);
      const moment = v => String(v || '').split(' ').map((part, i) => i ? part.slice(0, 5) : part).join(' ');
      if (moment(local.params?.birth) !== moment(reference.params?.birth)) errors.push(`birth ${local.params?.birth} != ${reference.params?.birth}`);
      if (local.params?.ad !== reference.params?.ad) errors.push(`ad ${local.params?.ad} != ${reference.params?.ad}`);
      for (const field of ['objects', 'houses']) {
        for (const item of reference.chart[field] || []) {
          const other = (local.chart[field] || []).find(x => x.id === item.id);
          if (!other) { errors.push(`${field}.${item.id} missing`); continue; }
          if (typeof item.lon === 'number' && typeof other.lon === 'number') {
            const delta = Math.abs(item.lon - other.lon);
            if (Math.min(delta, Math.abs(360 - delta)) > 0.0003) errors.push(`${field}.${item.id}.lon ${delta}`);
          }
        }
      }
      report.push({case: c.id, relative, side: index, referenceBirth: reference.params?.birth, errors});
      console.log(c.id, relative, index, reference.params?.birth, errors.length, errors.slice(0, 4).join('; '));
    }
  }
}
const output = new URL('../../.artifacts/relative-derived-era-v313/', import.meta.url);
await mkdir(output, {recursive: true});
await writeFile(new URL('report.json', output), JSON.stringify({referenceCommit: version.commit, report}, null, 2));
if (report.some(row => row.errors.length)) process.exitCode = 1;
