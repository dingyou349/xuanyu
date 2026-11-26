// Execute the UNMODIFIED Starque Windows JS modules as ESM data URLs.
// Does not import any mobile algorithm or use Rust to generate expected results.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const original=String.raw`C:\Users\mi\Desktop\Horosa\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src\components`;
const root=path.resolve(__dirname,'..');
const moduleFiles={
 fengshui:'fengshui/fengshuiGeom.js',
 nayin:'taiyi/core/taiyiNayin.js',
 shuli:'taiyi/core/taiyiShuli.js',
 geju:'taiyi/core/taiyiGeju.js',
 qimen:'dunjia/DunJiaBaGongRules.js'
};
async function main(){
 const mod={};const hashes={};
 for(const [key,file] of Object.entries(moduleFiles)){
  const src=fs.readFileSync(path.join(original,file));
  hashes[file]=crypto.createHash('sha256').update(src).digest('hex');
  mod[key]=await import('data:text/javascript;base64,'+src.toString('base64'));
 }
 const rows=[];
 function emit(family,method,request){
  const value=mod[family][method](...request.args);
  rows.push({family,method,request,expected:value===undefined?null:JSON.parse(JSON.stringify(value))});
 }
 let seed=20261012>>>0;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const ints=(lo,hi)=>lo+Math.floor(rnd()*(hi-lo+1));
 for(let i=0;i<320;i++){
  const a=(rnd()*1440)-720, b=(rnd()*1440)-720;
  const c=rnd()*360,d=rnd()*360;
  emit('fengshui','normalizeDeg',{args:[a]});
  emit('fengshui','angleInSector',{args:[a,c,d]});
  emit('fengshui','formatAngle',{args:[a]});
  emit('fengshui','rotatePoint',{args:[{x:a,y:b},{x:rnd()*80-40,y:rnd()*80-40},(rnd()*1440)-720]});
 }
 for(const v of [-720,-360,-180,-90,-0.05,0,0.05,22.5,45,180,360,720]){
  emit('fengshui','normalizeDeg',{args:[v]});
  emit('fengshui','formatAngle',{args:[v]});
  emit('fengshui','angleInSector',{args:[v,337.5,22.5]});
 }
 const gan=[...'甲乙丙丁戊己庚辛壬癸'],zhi=[...'子丑寅卯辰巳午未申酉戌亥'];
 const gz=[];
 for(let i=0;i<60;i++)gz.push(gan[i%10]+zhi[i%12]);
 for(const word of [...gz,'甲丑','乙子','', '未知','辛','甲子额外','戊午']){
  emit('nayin','jiaziIndexOf',{args:[word]});
  emit('nayin','nayinOf',{args:[word]});
 }
 for(const word of ['','金','山头火','一生木','奇怪字','大海水',...gz.slice(0,10).map(x=>mod.nayin.nayinOf(x))]){
  emit('nayin','nayinElement',{args:[word]});
 }
 for(let i=0;i<200;i++){
  const values=Object.fromEntries(['year','month','day','time','minute'].map(k=>[k,gz[ints(0,59)]]));
  if(i%7===0)delete values.minute;
  if(i%11===0)delete values.time;
  emit('nayin','computeTaiyiNayin',{args:[{ganzhi:values,options:{style:i%6}}]});
 }
 for(const word of ['午','离','卯','震','酉','兑','子','坎','艮','坤','乾','巽','午宫','巽宫','中','不存在','']){
  emit('shuli','palaceYinYang',{args:[word]});
 }
 const tags=new Set();
 for(let n=-2;n<=79;n++){
  for(const yy of ['阳','阴','']){
   const values=mod.shuli.shuliLabel(n,yy);
   emit('shuli','shuliLabel',{args:[n,yy]});
   for(const t of values)tags.add(t);
  }
  emit('shuli','computeTaiyiShuli',{args:[{taiyiPalace:['午','艮','坎','坤','酉','中'][n%6+ (n%6<0?6:0)],homeCal:n,awayCal:n+1,setCal:n+2}]});
 }
 for(const t of tags)emit('shuli','shuliTone',{args:[t]});
 for(let i=0;i<460;i++){
  const points=['子','丑','艮','寅','卯','辰','巽','巳','午','未','坤','申','酉','戌','乾','亥'];
  const pos=points[ints(0,15)];
  const numbers=[1,2,3,4,5,6,7,8,9];
  const rec={taiyiPalace:pos,taiyiNum:numbers[ints(0,8)],
    skyeyes:points[ints(0,15)],sf:points[ints(0,15)],
    homeGeneral:numbers[ints(0,8)],awayGeneral:numbers[ints(0,8)],
    homeCal:ints(1,41),awayCal:ints(1,41)};
  if(i%7===0)rec.skyeyes=pos;
  if(i%9===0)rec.sf=pos;
  if(i%11===0)rec.homeGeneral=rec.taiyiNum;
  emit('geju','computeGeju',{args:[rec]});
 }
 const doors=['开','休','生','伤','杜','景','死','惊','开门','休门','天门','', '不明'];
 for(const d of doors)for(let palace=0;palace<=10;palace++){
  emit('qimen','getMenGongRelation',{args:[d,palace]});
 }
 const filename=path.join(root,'web/src-tauri/test-data/secondary-techniques-original-js-oracle.json');
 fs.writeFileSync(filename,JSON.stringify({meta:{cases:rows.length,
  sourceFiles:hashes,sourceExecution:'Unchanged original Windows ESM JS directly evaluated under node import(data:text/javascript;base64,..)',families:Object.keys(moduleFiles),
  noNativeInputUsed:true},cases:rows},null,0));
 console.log('ORIGINAL WINDOWS 5 JS modules, 14 functions, '+rows.length+' actual outputs',fs.statSync(filename).size,'bytes');
}
main().catch(e=>{console.error(e);process.exitCode=1});
