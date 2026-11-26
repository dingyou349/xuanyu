#!/usr/bin/env node
/** Fresh whole-result fixtures from the pinned upstream, never native outputs. */
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import path from 'node:path';
import {createReferenceClient} from './lib/reference-client.mjs';
const source=path.resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const client=await createReferenceClient(source);
const catalog=JSON.parse(await readFile('rust/horosa-service/data/modules.json','utf8'));
const cases=[];
const extras=process.argv.includes('--extras');
for(const kind of extras?['wuzhao','wangji']:['chunzi','fendjing','nanji','qizhengkin','shaozi','tieban','beiji','xianqin'])for(const date of ['1500-02-29','-0044-03-15'])for(const mode of kind==='qizhengkin'?['none','same','custom']:['none']){
  const [,ys,ms,ds]=date.match(/^(-?\d+)-(\d+)-(\d+)$/);const year=Number(ys);
  const params={date,time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,gender:'male'};
  const options=Object.fromEntries((catalog.find(item=>item.kind===kind)?.optionFields||[]).filter(item=>item.default!==undefined).map(item=>[item.key,item.default]));
  const sourceRequest={date,time:params.time,year,month:Number(ms),day:Number(ds),hour:12,minute:0,second:0,zone:params.zone,lat:'30n00',lon:'120e00',gender:true,hsys:0,zodiacal:0,ad:year<0?-1:1,...options};
  if(kind==='qizhengkin'&&mode!=='none'){
    const transitDate=date.startsWith('-')?'1500-02-29':'-0044-03-15';
    params.options={transitMode:mode,...(mode==='custom'?{transitDate}:{})};
    Object.assign(sourceRequest,params.options);
  }
  const response=await client(`/${kind}/pan`,sourceRequest,true);
  if(response.status!==200||String(response.data.ResultCode)!=='0')throw Error(`${kind}/${date}: source failed ${JSON.stringify(response)}`);
  cases.push({id:`${kind}-${date}-${mode}`,request:{kind,name:'历史日期对照',params},sourceRequest,result:response.data.Result});
  console.log(`${kind} ${date} ${mode}: actual upstream result recorded`);
}
await mkdir('rust/horosa-contract/tests/data',{recursive:true});
await writeFile(`rust/horosa-contract/tests/data/v312-${extras?'wuzhao-wangji':'kinastro'}-civil.json.gz`,gzipSync(JSON.stringify({sourceRelease:'v3.12.0',sourceCommit:'e31e684315804409818fcc9a89f7e7d714b03b19',generatedAt:new Date().toISOString(),replayAt:'2026-10-29T00:00:00Z',cases}),{level:9}));
