const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const base=path.join(process.env.USERPROFILE,'Desktop','Horosa','Horosa-Web-App-comprehensively-improved-Windows','local','workspace','Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','astrostudyui','src','components');
const files=['guice/core/guiceConst.js','guice/core/guiceLishi.js','gua/GuaConst.js','xiaoliuren/core/xiaoliurenConst.js','xiaoliuren/core/xiaoliurenKe.js'];
const read=p=>fs.readFileSync(path.join(base,p),'utf8'),sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const hashes=Object.fromEntries(files.map(f=>[f,sha(read(f))]));
const original8=read(files[2]).match(/export const Gua8 = \[[\s\S]*?\n}\];/);
if(!original8)throw Error('Original source Gua8 shape changed');
const constJs=read(files[0]).replace("import { Gua8 } from '../../gua/GuaConst';",original8[0].replace('export const','const'))
 .replace("export { LIUSHIJIAZI_DINGSHU } from './guiceJiaziShu';","");
const asUrl=t=>'data:text/javascript;base64,'+Buffer.from(t).toString('base64');
const lishiJs=read(files[1]).replace("from './guiceConst';","from '"+asUrl(constJs)+"';");
const xiaoJs=read(files[4]).replace("from './xiaoliurenConst';","from '"+asUrl(read(files[3]))+"';");
(async()=>{
 const lc=await import(asUrl(constJs)), l=await import(asUrl(lishiJs)),
  xc=await import(asUrl(read(files[3]))),x=await import(asUrl(xiaoJs));
 let seed=20261013>>>0; const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
 const cases=[];
 const add=(family,method,args)=>{
  const result=(family==='guice-lishi'?l:x)[method](...args);
  cases.push({family,method,args,expected:JSON.parse(JSON.stringify(result===undefined?null:result))});
 };
 // Cover exact 60-year cycle, BCE bounds, era-transition and 60+ signed years.
 for(let i=0;i<360;i++){
  const yr=i<200?1800+i:ri(-650,2600);
  add('guice-lishi','zhiNianGua',[yr]);
  if(i%3===0)add('guice-lishi','zhiNianTable',[yr]);
  const bz=lc.SHIER_BIGUA[i%lc.SHIER_BIGUA.length]?.zhi || '';
  add('guice-lishi','biGuaOf',[i%11===0?'未知':bz]);
  if(i%4===0)add('guice-lishi','lishi',[{year:yr,monthZhi:bz}]);
 }
 for(const item of [null,false,'',0,1.5,'2026','foo',2026,1984,-2065]){
  add('guice-lishi','zhiNianGua',[item]);
  add('guice-lishi','biGuaOf',[item]);
 }
 add('guice-lishi','biGuaTable',[]);add('guice-lishi','yuanHuiYunShi',[]);
 // Full XiaoLiuRen source analyze/qiKe/teLi (not just earlier sanChuan).
 for(let i=0;i<480;i++){
   const result=x.sanChuan({m:ri(1,250),d:ri(1,250),h:ri(1,250),school:i%2?'dao':'main'});
   add('xiaoliuren','analyze',[result]);add('xiaoliuren','qiKe',[{m:result.nums[0],d:result.nums[1],h:result.nums[2],school:result.school}]);
   add('xiaoliuren','teLi',[result.chuan]);
 }
 const ring=[...xc.MAIN_RING,...xc.DAO_RING];
 for(let i=0;i<150;i++){
   const arr=[ring[i%ring.length],ring[(i*5+2)%ring.length],ring[(i*3+4)%ring.length]];
   add('xiaoliuren','teLi',[arr]);
   add('xiaoliuren','analyze',[{school:i%2?'dao':'main',chuan:arr}]);
 }
 for(const val of [null,{},[],{school:'dao',chuan:['大安']},{school:'main',chuan:[]}]){
  add('xiaoliuren','analyze',[val]);
 }
 // Original source immutable constants are data, NOT expected runtime outputs.
 const constants={
   guice:{ZHINIAN_START:l.ZHINIAN_START,ZHINIAN_SEQ:l.ZHINIAN_SEQ,
    YUN_SHI_CENGJI:l.YUN_SHI_CENGJI,SHIER_BIGUA:lc.SHIER_BIGUA,YUAN_HUI_YUN_SHI:lc.YUAN_HUI_YUN_SHI},
   xiaoliuren:Object.fromEntries(['DAO_NINE','DAO_YI','BAI_JIE','SHENG_WO_DUAN','WO_KE_DUAN','TE_LI',
   'STAGE_ROLES','ACROSS_NOTE','TONG_SHEN_NOTE','WUXING_SHENG','WUXING_KE'].map(k=>[k,xc[k]]))
 };
 const outpath=path.resolve(__dirname,'../web/src-tauri/test-data');
 fs.writeFileSync(path.join(outpath,'guice-xiaoliuren-original-source-constants.json'),JSON.stringify({meta:{originalFiles:hashes,kind:'unaltered static source constants, not precomputed results'},constants}));
 fs.writeFileSync(path.join(outpath,'guice-xiaoliuren-original-source-oracle.json'),JSON.stringify({
  meta:{originalFiles:hashes,originalModulesExecuted:true,sourceFunctionCount:new Set(cases.map(x=>x.family+'/'+x.method)).size,
   originalCaseCount:cases.length,scope:'Guice Lishi whole pure module six exports; XiaoLiuRen analysis/interpretation three exports; both imported original dependencies'},cases}));
 console.log('original Starque source Guice Lishi & XiaoLiuRen:',new Set(cases.map(x=>x.family+'/'+x.method)).size,'algorithms',cases.length,'goldens');
})().catch(e=>{console.error(e);process.exit(1)});
