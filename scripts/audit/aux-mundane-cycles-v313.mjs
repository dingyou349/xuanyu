// Compare the actual cycle responses from the installed 3.13 service and Rust.
import { mkdir, writeFile } from 'node:fs/promises';
import { createReferenceClient, exactDifferences } from './lib/reference-client.mjs';

const root = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c';
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
const reference = await createReferenceClient(root);
const pairs = [
  ['Jupiter','Saturn'], ['Saturn','Uranus'], ['Saturn','Neptune'], ['Saturn','Pluto'],
  ['Uranus','Neptune'], ['Uranus','Pluto'], ['Neptune','Pluto'], ['Jupiter','Uranus'],
  ['Jupiter','Neptune'], ['Jupiter','Pluto'], ['Mars','Saturn'],
];
const cases = [
  ...pairs.flatMap(([p1,p2]) => [0,180].flatMap(aspect => ['geo','helio'].map(center => ({
    id: `${p1}-${p2}-${aspect}-${center}`, endpoint: '/astroextra/planetcycles', method: 'planet_cycles',
    params: { startYear: 1980, endYear: 2010, p1, p2, aspect, center },
  })))),
  ...[[1980,2021],[-500,-480],[-1220,-1180],[-3000,-2970],[2999,3000]].map(([startYear,endYear]) => ({
    id: `great-${startYear}`, endpoint: '/astroextra/greatconj', method: 'great_conjunctions', params: { startYear,endYear },
  })),
  ...[
    ['slow5',['Jupiter','Saturn','Uranus','Neptune','Pluto']],
    ['outer3',['Uranus','Neptune','Pluto']],
    ['slow4',['Saturn','Uranus','Neptune','Pluto']],
  ].map(([id,planets]) => ({ id: `barbault-${id}`, endpoint: '/astroextra/barbault', method: 'barbault',
    params: { startYear: 1990, endYear: 2020, stepMonths: 3, planets } })),
  { id: 'ancient-mars-saturn', endpoint: '/astroextra/planetcycles', method: 'planet_cycles',
    params: { startYear:-3000, endYear:-2970, p1:'Mars', p2:'Saturn', aspect:0, center:'geo' } },
  { id: 'ancient-barbault', endpoint: '/astroextra/barbault', method: 'barbault',
    params: { startYear:-3000, endYear:-2998, stepMonths:6, planets:['Jupiter','Saturn','Uranus','Neptune','Pluto'] } },
];
const results = [];
for (const c of cases) {
  const expected = await reference(c.endpoint,c.params);
  const response = await fetch(`${process.env.HOROSA_AUDIT_LOCAL || 'http://127.0.0.1:8090'}/api/v1/predict/native`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ endpoint: 'astro_predictive_native', method: c.method, params: c.params }),
    signal: AbortSignal.timeout(120000),
  });
  const actual = await response.json();
  const refValue = expected.data.Result ?? expected.data;
  const localValue = actual.Result ?? actual;
  const refOk = expected.status === 200 && (expected.data.ResultCode == null || expected.data.ResultCode === 0);
  const localOk = response.status === 200 && (actual.ResultCode == null || actual.ResultCode === 0);
  const differences = refOk && localOk ? exactDifferences(refValue,localValue,8) : null;
  const result = { id:c.id,params:c.params,refStatus:expected.status,localStatus:response.status,refOk,localOk,
    refMessage:refOk ? undefined : expected.data,localMessage:localOk ? undefined : actual,differences };
  results.push(result);
  console.log(JSON.stringify({ id:c.id,refOk,localOk,differences:differences?.count ?? null,examples:differences?.examples?.slice(0,2) }));
}
await mkdir('.artifacts/aux-mundane-cycles-v313',{recursive:true});
await writeFile('.artifacts/aux-mundane-cycles-v313/report.json',JSON.stringify({ referenceCommit:build.commit,results },null,2));
if (results.some(x => !x.refOk || !x.localOk || (x.differences && x.differences.count))) process.exitCode = 1;
