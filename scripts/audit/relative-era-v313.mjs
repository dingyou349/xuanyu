import { mkdir, writeFile } from 'node:fs/promises';
const pairs = [
 ['bce-to-ce', '-0044/03/15', '2000/03/15'], ['ce-to-bce', '2000/03/15', '-0044/03/15'],
 ['early-bce', '-1000/03/15', '0044/03/15'], ['early-bce-reversed', '0044/03/15', '-1000/03/15'],
];
const base = { time: '12:00:00', zone: '+00:00', lat: '26n00', lon: '119e00' };
const build = await (await fetch('http://127.0.0.1:8004/build-info.json')).json();
if (build.commit !== '7d09acb4b75bd1312a312fbee168497a3f59d70a') throw Error('Unexpected reference build');
async function post(url, body, acceptReferenceError = false) {
 const r = await fetch(url, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(120000)});
 const x=await r.json(); if (!r.ok || (x.err && !acceptReferenceError) || (x.ResultCode !== undefined && Number(x.ResultCode) !== 0)) throw Error(`${url}: ${r.status} ${JSON.stringify(x).slice(0, 300)}`); return x.Result ?? x;
}
function chartDiff(ref, got, prefix, errors) {
 if (!ref?.chart || !got?.chart) { errors.push(prefix+' missing chart'); return; }
 for (const group of ['objects','houses']) for (const p of ref.chart[group] || []) {
  const q=(got.chart[group] || []).find(x=>x.id===p.id); if(!q){errors.push(`${prefix}.${group}.${p.id} missing`);continue;}
  if(typeof p.lon==='number'&&typeof q.lon==='number'){const d=Math.abs(p.lon-q.lon);if(Math.min(d,Math.abs(360-d))>0.0003)errors.push(`${prefix}.${p.id} lon ${d}`);}
  if(p.house!==q.house) errors.push(`${prefix}.${p.id} house ${p.house}/${q.house}`);
 }
}
function keys(x){const out=[];for(const [bucket,bodies] of Object.entries(x.aspects||{}))for(const [body,groups] of Object.entries(bodies||{}))for(const [kind,contacts] of Object.entries(groups||{}))if(Array.isArray(contacts))for(const p of contacts)out.push(`${bucket}|${body}|${kind}|${p.id}|${p.asp}`);return out.sort();}
const rows=[];
for(const [name,da,db] of pairs){
 const common={inner:{...base,date:da},outer:{...base,date:db},hsys:1,zodiacal:0};
 for(const relative of [1,2]){
  const params={...common,relative};const ref=await post('http://127.0.0.1:8899/modern/relative',params,true);
  if (ref.err) { rows.push({name, relative, referenceError: ref.err, errors: []}); console.log(name, relative, 'reference error:', ref.err); continue; }
  const got=(await post('http://127.0.0.1:8090/api/v1/pc/operations',{version:1,operation:'astro.relative',params})).response?.Result;
  const errors=[];for(const side of relative===1?[null]:['inner','outer']){const a=side?ref[side]:ref,b=side?got?.[side]:got;chartDiff(a,b,side||'chart',errors);if(JSON.stringify(keys(a))!==JSON.stringify(keys(b)))errors.push(`${side||'chart'} aspects differ`);}
  rows.push({name,relative,errors});console.log(name,relative,errors.length,errors.slice(0,5).join('; '));
 }
 const params={...common,relative:0};const ref=await post('http://127.0.0.1:8899/modern/relative',params,true);
 if (ref.err) { rows.push({name, relative: 0, referenceError: ref.err, errors: []}); console.log(name, 0, 'reference error:', ref.err); continue; }
 const got=await post('http://127.0.0.1:8090/api/v1/predict/native',{endpoint:'astro_predictive_native',method:'relative_compare',params});
 const errors=[];for(const side of ['inner','outer'])chartDiff(ref[side],got[side],side,errors);
 for(const key of ['inToOutAsp','outToInAsp','inToOutAnti','outToInAnti','inToOutCAnti','outToInCAnti']){
  const normalize=x=>JSON.stringify((x||[]).map(row=>Array.isArray(row.objects)?[row.id,row.objects.map(o=>[o.id,o.aspect])]:[row.idA,row.idB]));
  if(normalize(ref[key])!==normalize(got[key]))errors.push(key+' differs');
 }
 rows.push({name,relative:0,errors});console.log(name,0,errors.length,errors.slice(0,5).join('; '));
 const rs=await post('http://127.0.0.1:8899/astroextra/relative',params,true);
 if (rs.err) { rows.push({name, relative: 'score', referenceError: rs.err, errors: []}); console.log(name, 'score', 'reference error:', rs.err); continue; }
 const ls=await post('http://127.0.0.1:8090/api/v1/predict/native',{endpoint:'astro_predictive_native',method:'relative_score_auto',params});
 const scoreErrors=[];if(rs.score!==ls.score)scoreErrors.push(`score ${rs.score}/${ls.score}`);
 rows.push({name,relative:'score',errors:scoreErrors});console.log(name,'score',scoreErrors.length,scoreErrors.join('; '));
}
await mkdir('.artifacts/relative-era-v313',{recursive:true});await writeFile('.artifacts/relative-era-v313/report.json',JSON.stringify({referenceCommit: build.commit, rows},null,2));
if(rows.some(x=>x.errors.length))process.exitCode=1;
