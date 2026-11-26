// End-to-end original Windows Jinhan birth -> source day/palaces fixture.
// Executes unmodified source DunJiaCalc.js and original Jinhan table. Calendar inputs are
// independently computed through lunar-javascript (not through Rust or an expected record).
const fs=require("fs"),path=require("path"),crypto=require("crypto"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild");
const {Solar}=require("../web/node_modules/lunar-javascript");
const root=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows",
 "local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const original=fs.readFileSync(path.join(root,"DunJiaCalc.js"),"utf8");
const table=fs.readFileSync(path.join(root,"jinhanRiJia.js"),"utf8");
const hash=x=>crypto.createHash("sha256").update(x).digest("hex");
const sha={"DunJiaCalc.js":hash(original),"jinhanRiJia.js":hash(table)};
const bad=new Set(["../liureng/LRConst","../../utils/request","../../utils/constants",
 "../../integrations/kentang/serviceRoot","../../utils/kentangCache","../../utils/localNongliAdapter"]);
const plugin={name:"offline-no-network",setup(build){
 build.onResolve({filter:/.*/},args=>bad.has(args.path)?{path:args.path,namespace:"no-network"}:null);
 build.onLoad({filter:/.*/,namespace:"no-network"},()=>({loader:"js",contents:
  'export default {}; export const ServerRoot=""; export const ResultKey="";export const buildKentangEndpoint=()=>"";export const cachedKentangFetch=()=>null;export const buildLocalJieqiYearSeed=()=>null;export const DayGuiDunJia={};export const NightGuiDunJia={};'}));
}};
async function main(){
 const b=await esbuild.build({stdin:{contents:'import { buildJinhanRiJiaPan, buildDunJiaSnapshotText } from "./DunJiaCalc.js"; module.exports={buildJinhanRiJiaPan,buildDunJiaSnapshotText}',
  resolveDir:root,loader:"js",sourcefile:"source-birth-jinhan.js"},plugins:[plugin],nodePaths:[path.resolve(__dirname,"../web/node_modules")],
  external:["react","react-dom","antd"],bundle:true,platform:"node",format:"cjs",write:false});
 const m=new Module(path.join(root,"birth-golden.cjs"));m.filename=path.join(root,"birth-golden.cjs");m.paths=module.paths;
 m._compile(b.outputFiles[0].text,m.filename);
 const {buildJinhanRiJiaPan:calc,buildDunJiaSnapshotText:snapshot}=m.exports; if(typeof calc!=="function"||typeof snapshot!=="function")throw Error("Original Jinhan full source entry missing");
 function sunTerm(year,name){
  const lunar=Solar.fromYmd(year,name==="夏至"?6:12,22).getLunar();
  const t=lunar.getJieQiTable()[name];
  if(!t)throw Error("missing lunar-javascript "+name+" "+year);
  return t.toYmd().replace(/-/g,"");
 }
 function seeds(year){
  const result={};
  for(const y of [year-1,year,year+1]){
   result[y]={夏至:{dateKey:sunTerm(y,"夏至")},冬至:{dateKey:sunTerm(y,"冬至")}};
  }
  return result;
 }
 const dates=[
  "2025-01-01","2025-03-19","2025-06-20","2025-06-21","2025-06-22",
  "2025-09-15","2025-12-20","2025-12-21","2025-12-22",
  "2026-01-01","2026-02-03","2026-02-05","2026-05-18","2026-06-20",
  "2026-06-21","2026-06-22","2026-09-18","2026-12-21","2026-12-22",
  "2027-01-09","2027-06-21","2027-06-22","2027-12-22"
 ];
 const cases=[];
 for(const date of dates){
  const [year,month,day]=date.split("-").map(Number);
  for(const time of ["00:30:00","10:30:00","22:30:00","23:30:00"]){
   const [hour,minute,sec]=time.split(":").map(Number);
   const lunar=Solar.fromYmdHms(year,month,day,hour,minute,sec).getLunar();
   const nongli={yearJieqi:lunar.getYearInGanZhiByLiChun(),monthGanZi:lunar.getMonthInGanZhiExact(),
     dayGanZi:lunar.getDayInGanZhiExact2(),time:lunar.getTimeInGanZhi(),
     year:lunar.getYearInChinese(),month:(lunar.getMonth()<0?"闰":"")+lunar.getMonthInChinese()+"月",day:lunar.getDayInChinese(),leap:lunar.getMonth()<0,
     bazi:{fourColumns:{year:{ganzi:lunar.getYearInGanZhiByLiChun()},
       month:{ganzi:lunar.getMonthInGanZhiExact()},
       day:{ganzi:lunar.getDayInGanZhiExact2()},
       time:{ganzi:lunar.getTimeInGanZhi()}}}};
   const fmt=x=>({value:{format:k=>k==="YYYY-MM-DD"?date:time}});
   const fields={date:fmt(date),time:fmt(time),zone:{value:"+08:00"}};
   for(const after23NewDay of (hour===23?[0,1]:[0])){
    for(const lateZiHourUseNextDay of (hour===23?[0,1]:[1])){
     const realNongli=JSON.parse(JSON.stringify(nongli));
     if(hour===23&&after23NewDay===1){
      realNongli.dayGanZi=lunar.getDayInGanZhiExact();
      realNongli.bazi.fourColumns.day.ganzi=lunar.getDayInGanZhiExact();
     }
     for(const menPai of ["book","shun"]){
      const opts={paiPanType:6,jinhanMenPai:menPai,timeAlg:1,after23NewDay,lateZiHourUseNextDay};
      const ctx={jieqiYearSeeds:seeds(year)};
      const expected=calc(fields,realNongli,opts,ctx);
      if(!expected||expected.cells?.length!==9)throw Error("original source birth chart invalid "+date+" "+time);
      const nativeInput={date,time,zone:"+08:00",lon:116.4,lat:39.9,gender:"male",options:opts};
      cases.push({nativeInput,originalCalendar:realNongli,sourceSeeds:ctx.jieqiYearSeeds,expected,snapshot:snapshot(expected)});
     }
    }
   }
  }
 }
 const target=path.resolve(__dirname,"../web/src-tauri/test-data/qimen-jinhan-birth-original-source-oracle.json");
 fs.writeFileSync(target,JSON.stringify({meta:{originalFiles:sha,sourceCalendar:"independent lunar-javascript; original Windows Jinhan builder; 23h dual-day/dual-lateZi boundary; 4 times per day",caseCount:cases.length},cases}));
 console.log("Jinhan actual unchanged source birth charts",cases.length,"complete 9-palace with full pillars");
}
main().catch(e=>{console.error(e);process.exitCode=1});
