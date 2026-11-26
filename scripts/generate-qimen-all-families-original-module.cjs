// One *whole Qimen module* source oracle: unchanged Windows calcDunJia /
// buildDunJiaSnapshotText, not isolated helper exports or a Rust-generated fixture.
// 7 chart families, 3 schools, 5 qiju modes, specialty chart variants,
// parameter/late-zi/midnight/solstice boundary cases and full pan+text outputs.
const fs=require("fs"),path=require("path"),crypto=require("crypto"),zlib=require("zlib"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild"),{Solar}=require("../web/node_modules/lunar-javascript");
const orig=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows","local","workspace",
 "Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const source=path.join(orig,"DunJiaCalc.js");
const mobile=path.resolve(__dirname,"../web/src/platform/qimen/DunJiaCalc.js");
const sha=(x)=>crypto.createHash("sha256").update(fs.readFileSync(x)).digest("hex");
const sourceTables=(file,names)=>{
 const script=fs.readFileSync(file,"utf8");const result={};
 for(const name of names){
  const at=script.indexOf("const "+name+" = {");
  const open=script.indexOf("{",at),close=script.indexOf("\n};",open);
  if(at<0||open<0||close<0)throw new Error("Original source data object missing: "+name);
  const body=script.slice(open,close+2);
  result[name]=Function("return ("+body+")")();
 }
 return result;
};


const optionTables=(file)=>{
 const script=fs.readFileSync(file,"utf8"),out={};
 const re=/export const ([A-Z0-9_]+_OPTIONS) = \[/g;
 for(const hit of script.matchAll(re)){
  const name=hit[1],open=hit.index+hit[0].length-1,close=script.indexOf("\n];",open);
  if(close<0)throw new Error("Original option array not terminated: "+name);
  const expression=script.slice(open,close+2);
  out[name]=Function("return ("+expression+")")();
 }
 return out;
};
const blocked=new Set(["../../utils/request","../../utils/constants","../../integrations/kentang/serviceRoot",
 "../../utils/kentangCache","../../utils/localNongliAdapter"]);
const bridge={name:"offline-environment-only",setup(b){
 b.onResolve({filter:/.*/},a=>blocked.has(a.path)?{namespace:"offline-runtime-deps",path:a.path}:null);
 b.onLoad({filter:/.*/,namespace:"offline-runtime-deps"},()=>({loader:"js",
 contents:'export default {};export const ServerRoot="";export const ResultKey="";export const buildKentangEndpoint=()=>"";export const cachedKentangFetch=()=>null;export const buildLocalJieqiYearSeed=()=>null;export const DayGuiDunJia={};export const NightGuiDunJia={};'}));
}};
async function load(location,original){
 const abs=path.dirname(location);
 const b=await esbuild.build({stdin:{contents:'import {calcDunJia,buildDunJiaSnapshotText} from "./DunJiaCalc.js";module.exports={calcDunJia,buildDunJiaSnapshotText};',
  loader:"js",resolveDir:abs,sourcefile:"full-qimen-source-module.js"},bundle:true,platform:"node",format:"cjs",write:false,
  nodePaths:[path.resolve(__dirname,"../web/node_modules")],external:["react","react-dom","antd"],
  plugins:original?[bridge]:[]});
 const m=new Module(path.join(abs,"__full-qimen-source.cjs"));m.filename=path.join(abs,"__full-qimen-source.cjs");
 m.paths=module.paths;m._compile(b.outputFiles[0].text,m.filename);
 return m.exports;
}
const L="甲乙丙丁戊己庚辛壬癸",Z="子丑寅卯辰巳午未申酉戌亥";
const ganzi=(i)=>L[((i%10)+10)%10]+Z[((i%12)+12)%12];
const terms="立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒".match(/../g);
function input(date,time){
 const [y,m,d]=date.split("-").map(Number),[h,mi,s]=time.split(":").map(Number);
 const solar=Solar.fromYmdHms(y,m,d,h,mi,s||0);
 const lunar=solar.getLunar();const ec=lunar.getEightChar();
 const nongli={
  year:lunar.getYearInChinese(),month:lunar.getMonthInChinese()+"月",day:lunar.getDayInChinese(),leap:lunar.getMonth()<0,
  yearJieqi:lunar.getYearInGanZhiByLiChun(),monthGanZi:lunar.getMonthInGanZhiExact(),
  dayGanZi:lunar.getDayInGanZhiExact2(),time:lunar.getTimeInGanZhi(),
  jieqi:lunar.getPrevJieQi()?.getName()||"",jiedelta:"",
  birth:date+" "+time,
  bazi:{fourColumns:{year:{ganzi:lunar.getYearInGanZhiByLiChun()},month:{ganzi:lunar.getMonthInGanZhiExact()},
   day:{ganzi:lunar.getDayInGanZhiExact2()},time:{ganzi:lunar.getTimeInGanZhi()}}}
 };
 const parts={date:{value:{format:()=>date}},time:{value:{format:()=>time}},zone:{value:"+08:00"}};
 const context={displaySolarTime:date+" "+time,longitude:116.4,latitude:39.9,jieqiYearSeeds:{}};
 for(const yr of [y-1,y,y+1]){
  const entries={};
  for(const term of terms){
   // Explicit original lunar-javascript solar term values independent of Rust.
   const probe=Solar.fromYmdHms(yr,term==="小寒"||term==="大寒"?1:term==="冬至"||term==="大雪"?12:term==="夏至"||term==="芒种"?6:7,15,12,0,0);
   const candidate=probe.getLunar().getJieQiTable()[term];
   if(!candidate)continue;
   const key=candidate.toYmd().replace(/-/g,"");
   entries[term]={dateKey:key,time:candidate.toYmdHms(),dayGanzhi:candidate.getLunar().getDayInGanZhiExact2()};
  }
  context.jieqiYearSeeds[yr]=entries;
 }
 return [parts,nongli,context];
}
const dateTimes=[
 ["2003-11-28","16:30:00"],["2025-06-20","22:30:00"],["2025-06-22","00:30:00"],
 ["2025-12-22","23:30:00"],["2026-01-05","10:30:00"],["2026-03-11","01:30:00"],
 ["2026-05-18","10:30:00"],["2026-06-21","05:30:00"],["2026-09-17","21:30:00"],
 ["2026-12-22","12:30:00"],["2027-02-03","23:30:00"]
];
const familyOpts={0:[{yearJiaJu:"sanyuan"},{yearJiaJu:"yinian"}],
 1:[{yueJiaQiJuType:0},{yueJiaQiJuType:1},{yueJiaQiJuType:2}],
 2:[{dayJiaJu:"yiyuan"},{dayJiaJu:"shitian"}],
 3:[{}],4:[{keJiaFenDun:"zihou"},{keJiaFenDun:"jieqi",keZiZhengHuanShi:true}],
 5:[{}],6:[{jinhanMenPai:"book"},{jinhanMenPai:"shun"}]};
const modes=["zhirun","chaibu","maoshan","wurun","shuzi"];
const schools=["转盘","飞盘","混合"];
const advanced=[
 {zhiShiType:1,godsPreset:"gouchen_zhuque",jiGongMode:"gen",anGanMode:"dipan",showAnZhi:true},
 {kongMarkBoth:true,showAllKong:true,yimaMode:"time",shiftPalace:2,shiftZhiFuMode:"recalc"},
 {feiXingShun:true,feiMenShun:true,feiShenShun:true,feiMenZhongCan:false,feiMenZhongShow:true},
 {mixTian:"fei",mixXing:"fei",mixMen:"zhuan",mixShen:"zhuan",shiftPalace:3},
 {timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0,zhirunLeapDays:10},
 {timeAlg:1,after23NewDay:1,lateZiHourUseNextDay:1,zhirunLeapDays:8}
];
async function main(){
 const original=await load(source,true),app=await load(mobile,false);
 const cases=[],skips=[],diffs=[];
 let id=0;
 for(const [date,time] of dateTimes){
  const [fields,nongli,context]=input(date,time);
  for(let family=0;family<=6;family++){
   for(const school of family===6?["转盘"]:schools){
    for(const qijuMethod of family===6?["zhirun"]:modes){
     for(const familyConfig of familyOpts[family]){
      const add={...advanced[(id+family)%advanced.length]};
      const options={paiPanType:family,school,qijuMethod,shuziReportNumber:"128-93",
       ...familyConfig,...add,chartCategory:"shi",timeAlg:1};
      ++id;
      let ref,got;
      try{ref=original.calcDunJia(fields,nongli,options,context);}catch(e){skips.push({family,options,date,time,error:String(e)});continue}
      if(!ref||!Array.isArray(ref.cells)||ref.cells.length!==9){skips.push({family,options,date,time,error:"non-nine original"});continue}
      const fullSnapshot=original.buildDunJiaSnapshotText(ref);
      if(!fullSnapshot || !ref.ganzhi){skips.push({family,options,date,time,error:"incomplete original"});continue}
      try{got=app.calcDunJia(fields,nongli,options,context);}catch(e){diffs.push({family,date,time,options,error:String(e)});continue}
      const same=JSON.stringify(got)===JSON.stringify(ref);
      const snapshots=app.buildDunJiaSnapshotText(got);
      if(!same||snapshots!==fullSnapshot){
       const keys=[...new Set([...Object.keys(ref),...Object.keys(got||{})])];
       const different=keys.filter(k=>JSON.stringify(ref[k])!==JSON.stringify(got?.[k]));
       diffs.push({family,date,time,options,keys:different,snapshotEqual:snapshots===fullSnapshot});
      }
      cases.push({id,inputs:{date,time,options,nongli,context},expected:ref,snapshot:fullSnapshot});
     }
    }
   }
  }
 }
 const output=path.join(__dirname,"../web/src-tauri/test-data/qimen-all-families-original-module-oracle.json.gz");
 const result={meta:{originalSHA256:sha(source),mobileSHA256:sha(mobile),families:[0,1,2,3,4,5,6],
  sourceFunctions:["calcDunJia","buildDunJiaSnapshotText"],cases:cases.length,skips:skips.length,differences:diffs.length},cases};
 fs.writeFileSync(output,zlib.gzipSync(Buffer.from(JSON.stringify(result)),{level:9}));
 // Table constants are evaluated from unmodified original JS declarations
 // (algorithmic lookup data, never generated expected answers from a Rust run).
 const lr=path.resolve(orig,"../liureng/LRConst.js");
 const tables={originalSHA256:sha(source),liurengSHA256:sha(lr),
  values:{...sourceTables(source,[
   "QIMEN_SHENSHA_DAY_STEMS","QIMEN_SHENSHA_DAY_BRANCH",
   "QIMEN_SHENSHA_MONTH_BRANCH","QIMEN_SHENSHA_YEAR_BRANCH","QIMEN_GUIREN_DAY_NIGHT"
  ]),...sourceTables(lr,["DayGuiDunJia","NightGuiDunJia"]),...optionTables(source)}};
 fs.writeFileSync(path.join(__dirname,"../web/src-tauri/test-data/qimen-shensha-original-source-tables.json"),JSON.stringify(tables));

 const nativeRows=cases.map(x=>({
  options:x.inputs.options,ju:x.expected.juText,ganzhi:x.expected.ganzhi,
  date:x.inputs.date,time:x.inputs.time,
  sourceNongli:x.inputs.nongli,sourceContext:{displaySolarTime:x.inputs.context.displaySolarTime},
  // Independent Windows pan attributes; never regenerated from Rust.
  originalPanCore:Object.fromEntries([
   "anGan","anZhi","allKong","xunKong","xunkong","keIndex","keGanZhi","keTimeGanZhi",
   "dateStr","timeStr","realSunTime","lunarText","jiedelta","ganzhi","fuTou",
   "jieqiText","dingjuJieqi","lifaJieqi","yinYangDun","sanYuan","juShu",
   "juText","xunShou","kongWang","zhiFu","zhiShi","zhiFuPalace","zhiShiPalace",
   "shiftPalace","fengJu","school","shuziInfo","diPan","tianPan","renPan",
   "shenPan","tianGan","diPanList","tianPanList","renPanList","shenPanList",
   "jiXingPalaces","ruMuPalaces","liuYiJiXing","qiYiRuMu","menPo",
   "kongWangDesc","kongWangPalaces","yiMa","isDiurnal","shenSha","options","cells"
  ].map(k=>[k,x.expected[k]])),

  // All 24 genuine solar-term seeds are required for native zhirun / wurun / maoshan.
  // Only store for the families that actually consume them; no Rust-derived input.
  seeds: [3,4,5].includes(x.inputs.options.paiPanType)?x.inputs.context.jieqiYearSeeds:null,
  originalMeta:{sanYuan:x.expected.sanYuan,yinYangDun:x.expected.yinYangDun,
   juShu:x.expected.juShu,dingjuJieqi:x.expected.dingjuJieqi,
   keIndex:x.expected.keIndex,keGanZhi:x.expected.keGanZhi,keTimeGanZhi:x.expected.keTimeGanZhi},
  solstices:Object.fromEntries(Object.entries(x.inputs.context.jieqiYearSeeds||{}).map(([year,terms])=>[year,{夏至:terms.夏至,冬至:terms.冬至}])),
  jieqi:x.expected.lifaJieqi,paiPanYy:x.expected.yinYangDun,
  expect:{cells:x.expected.cells,diPan:x.expected.diPan,tianPan:x.expected.tianPan,
   renPan:x.expected.renPan,shenPan:x.expected.shenPan,zhiFu:x.expected.zhiFu,
   zhiShi:x.expected.zhiShi,zhiFuPalace:x.expected.zhiFuPalace,zhiShiPalace:x.expected.zhiShiPalace}
 }));
 // Independent real Windows source full-pan results are the *only* expected values;
 // no data from Rust or hand-written abbreviated layer samples contributes to this record.
 fs.writeFileSync(path.join(__dirname,"../web/src-tauri/test-data/qimen-original-native-nine-planes.json"),
  JSON.stringify({meta:{originalSourceSHA256:sha(source),cases:nativeRows.length},cases:nativeRows}));

 const audit=path.resolve(__dirname,"../.artifacts/qimen-all-families-source-diff.json");
 fs.mkdirSync(path.dirname(audit),{recursive:true});
 fs.writeFileSync(audit,JSON.stringify({skips,diffs},null,2));
 console.log(JSON.stringify({cases:cases.length,skips:skips.length,parityDifferences:diffs.length,
  perFamily:Object.fromEntries(Array.from({length:7},(_,i)=>[i,cases.filter(c=>c.inputs.options.paiPanType===i).length])),
  firstDiff:diffs[0],firstSkip:skips[0]}));
 if(diffs.length)process.exitCode=2;
 if(cases.length<400)process.exitCode=3;
}
main().catch(e=>{console.error(e);process.exitCode=1});
