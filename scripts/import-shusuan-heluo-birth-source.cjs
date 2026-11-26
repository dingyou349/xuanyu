/** Two independent actual StarQue original sources:
 * bazi-lunar-oracle.json is generated from original baziLunarLocal.js
 * heluoLocal.js is executed here to produce exact chained natal+selected results.
 * NEVER derive golden outputs from Rust or fabricate four pillars.
 */
const fs=require("fs"),path=require("path"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild");
const {LunarUtil}=require("../web/node_modules/lunar-javascript");
const root=path.resolve(__dirname,"..");
const entry=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
const bd=JSON.parse(fs.readFileSync(path.join(root,
  "web/src-tauri/test-data/bazi-lunar-oracle.json"),"utf8"));
const compiled=esbuild.buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",
  nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const mod=new Module(entry,module);mod.filename=entry;mod.paths=module.paths;
mod._compile(compiled.outputFiles[0].text,entry);
const source=mod.exports;
const yearEntry=path.join(root,".data/pc-build-spike/src/utils/ganzhiYearBase.js");
const yearJs=esbuild.buildSync({entryPoints:[yearEntry],bundle:true,platform:"node",format:"cjs",
  nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const yearModule=new Module(yearEntry,module);yearModule.filename=yearEntry;
yearModule._compile(yearJs.outputFiles[0].text,yearEntry);
const {ganzhiYearBase}=yearModule.exports;
const textsOriginal=JSON.parse(fs.readFileSync(path.join(root,
  "web/src-tauri/test-data/shusuan-heluo-source-names-and-texts.json"),"utf8")).tiaowen;
const results=[];
for(let index=0;index<bd.cases.length;index++){
 const row=bd.cases[index],req=row.params;
 const four=row.expected?.pillars;
 if(!four||!Object.values(four).every(v=>typeof v==="string"&&v.length===2)
 ||typeof req.date!=="string"||typeof req.time!=="string"
 ||(req.zone===null||req.zone===undefined)
 ||(req.gender!==0&&req.gender!==1)
 ||(req.timeAlg!==undefined&&![0,1,3].includes(req.timeAlg))
 ||(!req.lon&&!req.gpsLon)&&[0,3].includes(req.timeAlg)) continue;
 // Distributed across all oracle source input options, including midnight and DST-like offsets.
 if(index%11!==0 && !(index<40 && index%3===0) && ![110,111,112,485,486,487].includes(index))continue;
 const civilBirthYear=row.expected?.rawParts?.year;
 const birthYear=ganzhiYearBase(civilBirthYear,four.year);
 const yearNaYin=LunarUtil.NAYIN[four.year] || "";
 if(!yearNaYin)throw Error("Original StarQue year NAYIN not found "+four.year);
 if(!Number.isInteger(birthYear)||birthYear<1||birthYear>9999)continue;
 const segmentIndex=index===9?0:index%12,yearIndex=index===9?0:index%5,
       month=index===9?1:index%12+1,day=index===9?1:index%30+1;
 const inp={fourPillars:four,birthYear,gender:req.gender===1?"男":"女",
   monthZhi:four.month[1],hourZhi:four.hour[1],
   opts:{ziShuMode:"pair",jiGongMode:"manualSanYuan",zhiZunEnabled:true,
     pureGanKunVariant:"current",liuNianStep2:"ying",liuYueMode:"ying"}};
 try{
  const reading=source.calculate(inp);
  const d=source.daYun(reading.xian,reading.hou,birthYear);
  const segment=d.all[segmentIndex];
  if(!segment||yearIndex>=segment.years)continue;
  const years=source.liuNian(segment,birthYear,{step2:"ying"});
  const year=years[yearIndex];
  const months=source.liuYue(year.lines,year.pos,{mode:"ying"});
  const mo=months[month-1];
  const days=source.liuRi(mo.lines,mo.pos),dy=days[day-1];
  const selected={selection:{segmentIndex,yearIndex,month,day,
    targetYear:year.year,targetAge:year.age,stage:segmentIndex<6?"xian":"hou"},
    segment,years,year,months,month:mo,days,day:dy};
  const texts={};
  for(const [level,item] of Object.entries({segment,year,month:mo,day:dy})){
    const s=textsOriginal[item.gua];
    if(!s)throw Error("Missing original source verse "+item.gua);
    texts[level]={gua:item.gua,pos:item.pos,source:s,yao:s.yao[String(item.pos)]};
  }
  // Both functions below are the ACTUAL original StarQue source functions.
  // Do not simulate solar terms, judgement, 元气, 化工, 十吉, or 大限命运.
  let solarTerm=null,judgement=null;
  const supportedYear=birthYear>=1801&&birthYear<=2398;
  const canonicalZone=typeof req.zone==="string"&&/^[+-](?:0\d|1[0-4]):[0-5]\d$/.test(req.zone)&&!/[+-]14:(?!00)/.test(req.zone);
  if(supportedYear&&canonicalZone&&/^\d{4}-\d{2}-\d{2}$/.test(req.date)
    &&req.zone!==null&&req.zone!==undefined){
    solarTerm=source.heluoSolarTermOfDate(req.date,req.zone,"tuWangKunGen");
    if(!solarTerm)throw Error("Original Helo source returned null solar term for "+req.date);
    const jg=source.judge(reading,four,four.month[1],solarTerm);
    const opts={sanhou:solarTerm.houLabel,nayin:yearNaYin.slice(-1)};
    const segments=[d.all[0],d.all[3],d.all[6]].map(seg=>
      ({lines:seg.lines,energy:source.periodEnergies(seg.lines,jg),
        liShu:source.periodLiShu(seg.lines,jg),
        relations:source.guaRelations(seg.lines,reading)}));
    judgement={
      judge:jg,extras:source.chartExtras(reading,four,four.month[1],jg,opts),
      classify:source.classifyErShu(reading.tian,reading.di),
      zhong:source.zhongZong(reading.xian.lines,reading.xian.yuan),
      shun:source.shunFanShu(reading.tian,reading.di,reading.yangLing),
      seasonFit:source.seasonFit(reading.tian,reading.di,opts.season),
      mingGe:source.mingGe(reading,jg),shiJi:source.shiJi(reading,jg),
      jiNian:source.jiNian(birthYear,{}),
      wangX:source.wangShuai(reading.xian.name,opts.season),
      wangH:source.wangShuai(reading.hou.name,opts.season),
      segments
    };
  }
  let alternate=null;
  if(judgement){
    const altSolar=source.heluoSolarTermOfDate(req.date,req.zone,"siFangBoOnly");
    if(!altSolar)throw Error("Original StarQue alternative method missing solar result");
    const altJudge=source.judge(reading,four,four.month[1],altSolar);
    alternate={solarTerm:altSolar,judge:altJudge,
      mingGe:source.mingGe(reading,altJudge),shiJi:source.shiJi(reading,altJudge)};
  }
  const analysisStatus=judgement?"verified":!supportedYear?"outside_verified_solar_term_range_1801_2398":!/^\d{4}-\d{2}-\d{2}$/.test(req.date)?"unsupported_nonstandard_birth_date":"unsupported_nonstandard_zone";
  results.push({baziOracleIndex:index,sourceGanzhiYearBase:birthYear,sourceYearNaYin:yearNaYin,request:{...req,
    opts:inp.opts,period:{segmentIndex,yearIndex,month,day}},
    expected:{fourPillars:four,reading,daYun:d,selected,texts,solarTerm,judgement,alternate,analysisStatus}});
 }catch(e){console.log("SKIP ORIGINAL SOURCE",index,String(e.message).slice(0,130));}
}
if(results.length<36)throw Error("Insufficient actual StarQue independent birth-to-Heluo cases: "+results.length);
const file=path.join(root,"web/src-tauri/test-data/shusuan-heluo-birth-original-oracle.json");
fs.writeFileSync(file,JSON.stringify({source:"Original StarQue baziLunarLocal.js (bazi-lunar-oracle.json) + original heluoLocal.js executed independently",cases:results})+"\n");
const ui=results.find(c=>c.baziOracleIndex===9);
if(!ui)throw Error("Original Bazi→Heluo real source UI sample #9 absent");
const uiPath=path.join(root,"web/tests/fixtures/heluo-native-auto-birth-original-ui.json");
fs.mkdirSync(path.dirname(uiPath),{recursive:true});
fs.writeFileSync(uiPath,JSON.stringify(ui)+"\n");
const {Solar,LunarYear}=require("../web/node_modules/lunar-javascript");
const boundaries=results.filter(c=>[485,486].includes(c.baziOracleIndex));
if(boundaries.length!==2)throw Error("Missing exact same-minute 2026 original Lichun golden");
const boundaryUi=boundaries.map(c=>{
  const by=c.sourceGanzhiYearBase,d=c.expected.daYun;
  const originalYears=source.liuNian(d.all[0],by,{step2:"ying"});
  const originalMonths=source.liuYue(originalYears[0].lines,originalYears[0].pos,{mode:"ying"});
  const originalDays=source.liuRi(originalMonths[0].lines,originalMonths[0].pos);
  const segment=d.all[0],year=originalYears[0],month=originalMonths[0],day=originalDays[0];
  const selected={selection:{segmentIndex:0,yearIndex:0,month:1,day:1,targetYear:year.year,
      targetAge:year.age,stage:"xian"},segment,years:originalYears,year,months:originalMonths,
      month,days:originalDays,day};
  const texts={};
  for(const [level,item] of Object.entries({segment,year,month,day})){
    const sourceText=textsOriginal[item.gua];
    texts[level]={gua:item.gua,pos:item.pos,source:sourceText,yao:sourceText.yao[String(item.pos)]};
  }
  const [sy,sm,sd]=c.request.date.split("-").map(Number);
  const lunar=Solar.fromYmd(sy,sm,sd).getLunar();
  const lengths=LunarYear.fromYear(lunar.getYear()).getMonths().filter(m=>
    m.getYear()===lunar.getYear()&&m.getMonth()===lunar.getMonth());
  if(lengths.length!==1)throw Error("Missing source Lichun inspection month "+c.request.date);
  const actualMonthLength=lengths[0].getDayCount();
  const lunarInspection={gregorianDate:c.request.date,zone:c.request.zone,
    lunarYear:lunar.getYear(),lunarMonth:lunar.getMonth(),lunarDay:lunar.getDay(),
    isLeap:lunar.getMonth()<0,monthLength:actualMonthLength,
    isSmallMonth:actualMonthLength===29,
    lunarYearText:lunar.getYearInChinese(),
    lunarMonthText:lunar.getMonthInChinese()+"月",
    lunarDayText:lunar.getDayInChinese(),heLuoIndexMapped:false,
    source:"native original lunar-javascript 1.7.7"};
  return {baziOracleIndex:c.baziOracleIndex,request:c.request,
    expected:{fourPillars:c.expected.fourPillars,sourceGanzhiYearBase:by,sourceYearNaYin:c.sourceYearNaYin,
      reading:c.expected.reading,daYun:d,solarTerm:c.expected.solarTerm,
      judgement:c.expected.judgement,analysisStatus:c.expected.analysisStatus,
      selected,texts,lunarInspection}};
});
const boundaryPath=path.join(root,"web/tests/fixtures/heluo-lichun-boundary-original-ui.json");
fs.writeFileSync(boundaryPath,JSON.stringify({source:"Original baziLunarLocal + ganzhiYearBase + heluoLocal + pinned lunar-javascript",cases:boundaryUi})+"\n");
console.log("Authentic original source birth→4 pillars→Heluo cases",results.length,"bytes",fs.statSync(file).size);