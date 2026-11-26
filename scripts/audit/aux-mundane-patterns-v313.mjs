// Compare the pattern lists shown by the mundane judgment page with 星阙 3.13.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';
const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const base = { date: '1990/01/01', time: '12:04:00', zone: '+08:00', lat: '30n00', lon: '120e00', hsys: 0, zodiacal: 0, ad: 1, tradition: false, predictive: false };
const cases = [
  { id: 'default', params: base },
  { id: '2000-utc', params: { ...base, date: '2000/01/01', time: '12:00:00', zone: '+00:00', lat: '0n00', lon: '0e00' } },
  { id: '2026', params: { ...base, date: '2026/11/04', time: '06:30:00' } },
  { id: 'classical', params: { ...base, hsys: 1, termsVariant: 1, triplicity: 'Ptolemaic', sectBuffer: 'ptolemy5', orbs: { Sun: 3, Moon: 4, Venus: 7 }, orbScale: 0.75 } },
  { id: 'sidereal-lahiri', params: { ...base, zodiacal: 1, siderealAyanamsa: 'lahiri', hsys: 3 } },
  { id: 'bce-500', params: { ...base, date: '-0500/03/01', time: '12:00:00', ad: -1 } },
];
const results = [];
for (const c of cases) {
  const expected = await reference('/astroextra/analysis', c.params, true);
  const response = await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/predict/native`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: 'astroextra/analysis', params: c.params }), signal: AbortSignal.timeout(120000) });
  const actual = await response.json();
  const refValue = expected.data.Result ?? expected.data;
  const localValue = actual.Result ?? actual;
  const refOk = expected.status === 200 && Array.isArray(refValue?.patterns);
  const localOk = response.status === 200 && actual.ResultCode === 0 && Array.isArray(localValue?.patterns);
  const differences = refOk && localOk ? exactDifferences(refValue.patterns, localValue.patterns, 8) : null;
  const result = { id:c.id, params:c.params, refOk, localOk, refStatus:expected.status, localStatus:response.status, differences, refMessage:refOk ? undefined : expected.data, localMessage:localOk ? undefined : actual };
  results.push(result);
  console.log(JSON.stringify({ id:c.id, refOk, localOk, differences:differences?.count ?? null, examples:differences?.examples?.slice(0,2) }));
}
await mkdir('.artifacts/aux-mundane-patterns-v313', { recursive:true });
await writeFile('.artifacts/aux-mundane-patterns-v313/report.json', JSON.stringify({ referenceCommit:build.commit, results }, null, 2));
if (results.some(x => !x.refOk || !x.localOk || x.differences?.count)) process.exitCode = 1;
