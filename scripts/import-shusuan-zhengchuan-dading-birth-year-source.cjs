/** Real StarQue local Bazi result + original Dading calendar-year derivation.
 * No synthesized DaYun/XiaoYun inputs; each chart calls the original source.
 */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
const root=path.resolve(__dirname,"..");
function load(rel){
 const file=path.join(root,rel);
 const code=esbuild.buildSync({entryPoints:[file],bundle:true,platform:"node",format:"cjs",write:false,nodePaths:[path.join(root,"web/node_modules")],logLevel:"silent"});
 const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));
 m._compile(code.outputFiles[0].text,file);return m.exports;
}
const bazi=load(".data/pc-build-spike/src/utils/baziLunarLocal.js");
const dd=load(".data/pc-build-spike/src/utils/zhengchuanDadingLocal.js");
const seeds=[
 {date:"1990-05-18",time:"23:30:00",zone:"+08:00",gender:1,lon:"118e27",lat:"31n38",timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0},
 {date:"1990-05-18",time:"23:30:00",zone:"+08:00",gender:0,lon:"118e27",lat:"31n38",timeAlg:1,after23NewDay:1,lateZiHourUseNextDay:1},
 {date:"2026-02-04",time:"04:02:07",zone:"+08:00",gender:1,timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0},
 {date:"2026-02-04",time:"04:02:08",zone:"+08:00",gender:0,timeAlg:1,after23NewDay:0,lateZiHourUseNextDay:0},
 {date:"2034-01-19",time:"12:34:56",zone:"+05:45",gender:1,timeAlg:1,after23NewDay:0},
 {date:"2020-06-20",time:"23:05:11",zone:"-05:00",gender:0,lon:118.45,timeAlg:0,after23NewDay:1},
 {date:"2000-02-29",time:"03:17:24",zone:"+08:00",gender:1,timeAlg:1,after23NewDay:0},
 {date:"2023-03-22",time:"12:00:00",zone:"+08:00",gender:0,timeAlg:1},
 {date:"2023-04-20",time:"12:00:00",zone:"+08:00",gender:1,timeAlg:1},
 {date:"1988-12-31",time:"23:59:59",zone:"+00:00",gender:0,timeAlg:1,after23NewDay:1},
 {date:"2025-08-22",time:"00:03:00",zone:"+12:45",gender:1,timeAlg:1},
 {date:"1996-01-01",time:"00:15:00",zone:"-12:00",gender:0,timeAlg:1}
];
const cases=[];
for(let index=0;index<seeds.length;index++){
 const params=seeds[index];
 const result=bazi.buildLocalBaziResult(params).bazi;
 const sd=result.smallDirection,md=result.mainDirection;
 const first=sd[0].year;const start=md[1].startYear;
 const options=[first-1,first,first+1,start-1,start,start+1,start+9,start+10,start+20,
  sd[Math.floor(sd.length/2)].year,sd[sd.length-1].year,sd[sd.length-1].year+1,0,99999];
 const years=[...new Set(options)].sort((a,b)=>a-b);
 for(const year of years){
  const raw=dd.deriveDadingYearPillars(result,year);
  // Our native auto-year must consume the same original source Bazi-derived
  // pillars and never silently use the symbolic year as a person's age.
  const sourceFour=["year","month","day","time"].map(k=>result.fourColumns[k].ganzi);
  if(!Array.isArray(sourceFour)||sourceFour.length!==4)throw Error("Unexpected actual source natal four columns");
  const fallBackDayun=raw.dayun||sourceFour[1];
  const originalYear=raw.age&&raw.xiaoyun&&raw.suijun
     ?dd.dadingDeathYear({pillars:sourceFour,dayun:fallBackDayun,
         xiaoyun:raw.xiaoyun,suijun:raw.suijun,age:raw.age})
     :null;
  cases.push({id:index,params,targetYear:year,sourcePillars:sourceFour,expected:raw,sourceYear:originalYear});
 }
 console.log("Original native bazi",index,params.date,"years",years.length,"first",first,"start",start);
}
const out=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json");
fs.writeFileSync(out,JSON.stringify({source:"Original StarQue baziLunarLocal.js buildLocalBaziResult + original zhengchuanDadingLocal.js deriveDadingYearPillars + dadingDeathYear",cases})+"\n");
console.log("True birth-to-year oracle count",cases.length,"bytes",fs.statSync(out).size,
 "beforeLuck",cases.filter(x=>x.expected.beforeQiYun).length,"yearResult",cases.filter(x=>x.sourceYear).length);
