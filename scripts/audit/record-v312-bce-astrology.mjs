import { createReferenceClient } from './lib/reference-client.mjs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import path from 'node:path';
const root=process.cwd();
const source=path.join(root,'.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const call=await createReferenceClient(source);
const base={time:'10:00:00',zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0};
const cases=[
  ['bce-300',{date:'-300/07/05'}],
  ['bce-300-new-moon',{date:'-300/06/27'}],
  ['bce-44-rome',{date:'-44/03/15',time:'12:00:00',zone:'+01:00',lat:'41.9',lon:'12.5'}],
  ['bce-1-julian-leap',{date:'-1/02/29'}],
  ['bce-500-winter',{date:'-500/12/21'}],
  ['bce-300-new-york',{date:'-300/07/05',time:'23:30:00',zone:'-05:00',lat:'40.7',lon:'-74'}],
  ['bce-300-padded-http',{date:'-0300-07-05'}],
  ['bce-1-padded-pc',{date:'-0001/02/29'}],
  ['bce-1-solar-crosses-ce',{date:'-1/12/31',time:'23:59:00',zone:'-12:00',lat:'39.9',lon:'180'}],
  ['ce-1-solar-crosses-bce',{date:'0001/01/01',time:'00:01:00',zone:'+14:00',lat:'39.9',lon:'-180'}],
];
const pcEndpoints=JSON.parse(gunzipSync(await readFile(path.join(root,'rust/server-rs/tests/endpoints/pc-operations.json.gz'))));
for(const id of ['actual-factory-nondefault-custom-signed','actual-marked-record-default-reset']){
  const sample=pcEndpoints.cases.find(item=>item.id===id);
  if(!sample)throw Error('Missing preserved endpoint input '+id);
  cases.push([id,sample.request.body.params]);
}
const cacheRevision='v312-bce-stable-'+Date.now();
const report={sourceRelease:'v3.12.0',sourceCommit:'e31e684315804409818fcc9a89f7e7d714b03b19',recordedAt:new Date().toISOString(),method:'Fresh signed requests to pinned Java /chart; HOROSA_EPHE_PATH_FASTPATH=0 prevents adjacent-file state; source-supported _su28Rev bypasses persistent chart cache. Expected response is test data only.',cacheRevision,cases:[]};
for(const [id,patch] of cases){const params={...base,...patch};const response=await call('/chart',{...params,_su28Rev:cacheRevision});if(response.status!==200||response.data?.ResultCode!==0)throw Error(id+' source failed '+JSON.stringify(response.data).slice(0,200));report.cases.push({id,params,expected:response.data.Result});console.log(id+': source200 nongli '+response.data.Result.chart.nongli.year+' '+response.data.Result.chart.nongli.month+response.data.Result.chart.nongli.day);}
const out=path.join(root,'rust/astrostudycn/test-data/release-v312-bce-astrology.json');await mkdir(path.dirname(out),{recursive:true});await writeFile(out,JSON.stringify(report));
