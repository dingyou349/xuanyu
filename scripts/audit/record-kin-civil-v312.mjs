import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {createReferenceClient} from './lib/reference-client.mjs';
const source=path.resolve('.data/reference-v312/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const reference=await createReferenceClient(source);
const cases=[];
const inputs=[];
for(const kind of ['qimen','taiyi'])for(const date of ['1500-02-29','1582-10-04','1582-10-15','-0044-03-15','-0001-12-31','0001-03-15'])inputs.push({kind,date,time:'12:00:00',options:{}});
for(const date of ['1500-02-29','-0044-03-15']){
 for(const style of [0,1,2,3,4,5])for(const tn of (style===5?[0]:[0,1,2,3])){
  if(style===3&&tn===0)continue;
  inputs.push({kind:'taiyi',date,time:'12:00:00',options:{style,tn}});
 }
 for(const qimenMode of ['minute','golden','overall'])inputs.push({kind:'qimen',date,time:'12:00:00',options:{qimenMode}});
 for(const qijuMethod of ['chaibu','maoshan','wurun'])inputs.push({kind:'qimen',date,time:'12:00:00',options:{qijuMethod}});
 for(const after23NewDay of [0,1])for(const lateZiHourUseNextDay of [0,1])inputs.push({kind:'qimen',date,time:'23:30:00',options:{after23NewDay,lateZiHourUseNextDay}});
}
for(const date of ['-0044-01-15','-0044-02-15','-0044-04-15','-0044-06-15','-0044-08-15','-0044-10-15','-0044-12-15','10001-03-15'])inputs.push({kind:'taiyi',date,time:'12:00:00',options:{}});
for(const kind of ['qimen','taiyi'])for(const date of ['1500-02-01','1500-02-10','1500-02-17','1500-02-25','1500-03-11','1582-10-01']){
 for(const time of ['00:00:00','12:00:00'])inputs.push({kind,date,time,options:{}});
}
for(const input of inputs){
 const {kind,date,time,options}=input;
 const year=Number(date.match(/^(-?\d+)-/)[1]);
 const [,ys,ms,ds]=date.match(/^(-?\d+)-(\d+)-(\d+)$/);
 const [hour,minute]=time.split(':').map(Number);
 const params={date,time,zone:'+08:00',latitude:30,longitude:120,gender:'male',...(Object.keys(options).length?{options}:{})};
 const refParams={...params,lat:'30n00',lon:'120e00',gender:true,ad:year<0?-1:1,year,month:Number(ms),day:Number(ds),hour,minute,second:0,
  ...(kind==='qimen'?{qijuMethod:'zhirun',school:'转盘'}:{style:3,tn:0,sex:'男'}),...options};
 const response=await reference(kind==='qimen'?'/qimen/pan':'/taiyi/pan',refParams,true);
 if(response.status!==200||response.data.ResultCode!==0)throw Error(`${kind} ${date} ${JSON.stringify(options)}: ${JSON.stringify(response)}`);
 cases.push({entry:kind==='qimen'&&Object.keys(options).some(k=>!['qijuMethod','school'].includes(k))?'native-qimen':'contract',id:`${kind}-${date}-${time}-${JSON.stringify(options)}`,request:{kind,name:'历史民用历回归',params},expected:response.data.Result});
 console.log(`${kind} ${date} ${time} ${JSON.stringify(options)}: recorded`);
}
const sourceFiles={};
for(const name of ['vendor/kin_year_domain.py','vendor/kinqimen/kinqimen.py','vendor/kinqimen/jieqi.py','vendor/kinqimen/config.py',
 'vendor/kintaiyi/src/kintaiyi/kintaiyi.py','vendor/kintaiyi/src/kintaiyi/jieqi.py','vendor/kintaiyi/src/kintaiyi/config.py',
 'astropy/astrostudy/civil_calendar.py','astropy/websrv/webqimensrv.py','astropy/websrv/webtaiyisrv.py']){
 sourceFiles[name]=createHash('sha256').update(await readFile(path.join(source,name))).digest('hex');
}
await writeFile('rust/horosa-contract/tests/data/release-v312-kin-civil.json',JSON.stringify({source:'official v3.12.0 live source, no Rust results',
 sourceRelease:'v3.12.0',sourceCommit:'e31e684315804409818fcc9a89f7e7d714b03b19',recordedAt:new Date().toISOString(),sourceFiles,cases},null,2)+'\n');
