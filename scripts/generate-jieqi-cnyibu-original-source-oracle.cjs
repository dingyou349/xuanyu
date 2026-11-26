const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const base=path.join(process.env.USERPROFILE,'Desktop','Horosa','Horosa-Web-App-comprehensively-improved-Windows','local','workspace','Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c','astrostudyui','src','components');
const src=(rel)=>fs.readFileSync(path.join(base,rel),'utf8');
const files=['jieqi/JieQiChartsMain.js','guice/core/guiceGuaBian.js','gua/GuaConst.js','xiaoliuren/core/xiaoliurenKe.js','xiaoliuren/core/xiaoliurenConst.js'];
const hashes=Object.fromEntries(files.map(f=>[f,crypto.createHash('sha256').update(src(f)).digest('hex')]));
const names=['splitBirthToDateTime','normalizeGanZi','toSimpleFourColumns','getJieqiFourColumns','normalizeFourColumnPart','compactFourColumns','mergeJieqiRows','findJieqiRow','parseJieQiTab'];
function extract(source,name){
 const match=new RegExp('(?:^|\\n)(?:export )?function '+name+'\\s*\\(','g').exec(source);
 if(!match)throw Error('Original function missing '+name);
 const start=source.indexOf('function '+name+'(',match.index),end=source.indexOf('\n}',start);
 if(end<0)throw Error('Original function end missing '+name);
 return source.slice(start,end+2);
}
let seed=20261012>>>0;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
(async()=>{
 const originals=names.map(n=>extract(src(files[0]),n));
 const ctx={exports:{},console,Date,Math,JSON,String,Number,Array,Object};
 vm.runInNewContext(originals.join('\n')+'\n'+names.map(n=>'exports.'+n+'='+n+';').join('\n'),ctx,{filename:files[0]});
 const g8=src(files[2]).match(/export const Gua8 = \[[\s\S]*?\n}\];/);
 if(!g8)throw Error('Original Gua8 declaration missing');
 const gsrc=src(files[1]).replace("import { Gua8 } from '../../gua/GuaConst';",g8[0].replace('export const','const'));
 const guice=await import('data:text/javascript;base64,'+Buffer.from(gsrc).toString('base64'));
 const ksrc=src(files[3]).replace("from './xiaoliurenConst';","from 'data:text/javascript;base64,"+Buffer.from(src(files[4])).toString('base64')+"';");
 const xiao=await import('data:text/javascript;base64,'+Buffer.from(ksrc).toString('base64'));
 const rows=[];
 const add=(family,method,args)=>{
  const fn=family==='jieqi'?ctx.exports[method]:family==='guice'?guice[method]:xiao[method];
  const got=fn(...args);
  rows.push({family,method,args,expected:JSON.parse(JSON.stringify(got===undefined?null:got))});
 };
 const gua=['乾','兑','离','震','巽','坎','艮','坤'];
 for(let i=0;i<128;i++){
  const up=gua[i%8],lo=gua[(i*3+4)%8],dong=i%6+1,lines=guice.linesOf(up,lo);
  for(const [m,args]of [
   ['triOf',[lines.slice(0,3)]],['trigramsOf',[lines]],['linesOf',[up,lo]],
   ['bianGua',[lines,dong]],['cuoGua',[lines]],['zongGua',[lines]],
   ['huGua',[lines,dong]],['tiYong',[lines,dong]],['tiHuYongHu',[lines,dong]],
   ['guaBianAll',[up,lo,dong]]
  ])add('guice',m,args);
 }
 for(let i=0;i<200;i++)add('xiaoliuren','sanChuan',[{m:ri(1,500),d:ri(1,500),h:ri(1,500),school:i%2?'dao':'main'}]);
 for(const a of [{m:1,d:1,h:1,school:'dao'},{m:9,d:9,h:9,school:'dao'},
   {m:0,d:1,h:1,school:'main'},{m:-1,d:2,h:3,school:'dao'},
   {m:'foo',d:2,h:5,school:'dao'},{m:1.9,d:2.9,h:3.9,school:'main'}])add('xiaoliuren','sanChuan',[a]);
 const gz=['甲子','乙丑','丙寅','甲子丙','',null,'  戊戌  ','0'];
 const jieqis=['立春','雨水','惊蛰','春分','清明','谷雨','立夏','小满'];
 for(let i=0;i<95;i++){
  const birth=i%3===0?'2025-02-03 23:00:00':i%3===1?'2026-10-12':'';
  const v=gz[i%gz.length],nj={yearGanZi:v,monthGanZi:gz[(i+1)%gz.length],dayGanZi:gz[(i+2)%gz.length],time:gz[(i+3)%gz.length]};
  const fc={year:{ganzi:v,naying:'海中金'},month:{ganzi:'丙寅'},time:{naying:'火'}};
  const item=i%4===0?{bazi:{fourColumns:fc}}:i%4===1?{fourColumns:fc}:i%4===2?{bazi:nj}:{nongli:nj};
  const baseRows=[{jieqi:'立春',ord:1,jie:true,time:'旧',ad:0,bazi:{src:'old'},keep:1},{jieqi:'雨水',ord:2,jie:false,time:'雨水旧',keep:2}];
  const patchRows=[{jieqi:'立春',time:i%2?'新':'',ord:i%3?undefined:5,jie:i%2===0,ad:i%5===0?1:undefined,bazi:i%3?null:{src:'new'}},{jieqi:'惊蛰',time:'不要增加'}];
  for(const [m,args]of [
   ['splitBirthToDateTime',[birth]],['normalizeGanZi',[v]],['toSimpleFourColumns',[nj]],
   ['getJieqiFourColumns',[item]],['normalizeFourColumnPart',[fc.year]],['compactFourColumns',[fc]],
   ['mergeJieqiRows',[baseRows,patchRows]],['findJieqiRow',[baseRows,i%2===0?'立春':'惊蛰']],
   ['parseJieQiTab',[i%4===0?'立春':i%4===1?'宿盘立春':i%4===2?'3D盘立春':'无效',jieqis]]
  ])add('jieqi',m,args);
 }
 const dest=path.resolve(__dirname,'../web/src-tauri/test-data/jieqi-cnyibu-original-source-oracle.json');
 fs.writeFileSync(dest,JSON.stringify({meta:{originalSourceHashes:hashes,
   realOriginalFunctions:true,scope:'Jieqi original unmodified function bodies; Guice original module with source Gua8 declaration; Xiaoliuren original ESM with only module import URL rewriting',
   originalMethodCount:new Set(rows.map(x=>x.family+'/'+x.method)).size,
   originalSampleCount:rows.length},cases:rows}));
 console.log('ORIGINAL Windows Jieqi and CnYiBu',rows.length,'cases',new Set(rows.map(x=>x.family+'/'+x.method)).size,'functions');
})().catch(e=>{console.error(e);process.exitCode=1});
