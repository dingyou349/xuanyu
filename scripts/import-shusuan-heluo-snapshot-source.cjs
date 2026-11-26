/** Exact original StarQue heluoLocal.js buildSnapshotText full-life source oracle.
 * Generated without access to native Rust outputs. Do not replace source with mocks.
 */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
const root=path.resolve(__dirname,"..");
const file=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
const code=esbuild.buildSync({entryPoints:[file],bundle:true,platform:"node",format:"cjs",
  nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const moduleSource=new Module(file,module);moduleSource.filename=file;moduleSource.paths=module.paths;
moduleSource._compile(code.outputFiles[0].text,file);
const original=moduleSource.exports;
const {LunarUtil}=require("../web/node_modules/lunar-javascript");
const births=JSON.parse(fs.readFileSync(path.join(root,"web/src-tauri/test-data/shusuan-heluo-birth-original-oracle.json"),"utf8")).cases;
function sourceReport(c,method="tuWangKunGen",optsOverride={}){
  const {reading,daYun,solarTerm}=c.expected, four=c.expected.fourPillars;
  const st=method==="tuWangKunGen"?solarTerm:
    original.heluoSolarTermOfDate(c.request.date,c.request.zone,method);
  if(!st)throw Error("Missing original StarQue 24 terms for "+c.baziOracleIndex);
  const jg=original.judge(reading,four,four.month[1],st);
  const yearNaYin=LunarUtil.NAYIN[four.year];
  if(!yearNaYin)throw Error("Actual original baziLunarLocal.js source NaYin missing "+four.year);
  const opts={...c.request.opts,...optsOverride};
  const extras=original.chartExtras(reading,four,four.month[1],jg,{sanhou:st.houLabel,nayin:yearNaYin.slice(-1)});
  return original.buildSnapshotText(reading,jg,daYun,{
    season:extras.season,opts,
    detail:{fourPillars:four,monthZhi:four.month[1],st,nayin:yearNaYin,
      birthYear:c.sourceGanzhiYearBase,extras}
  });
}
const all=[];
for(const c of births){
 if(c.expected.analysisStatus!=="verified")continue;
 const base=sourceReport(c),alternate=sourceReport(c,"siFangBoOnly");
 const annual=sourceReport(c,"tuWangKunGen",{liuNianStep2:"sequential",liunianStep2:"sequential",huangdiOffset:2701});
 for(const [name,s] of Object.entries({base,alternate,annual})){
   for(const section of ["[起命]","[先天卦·元堂爻辞]","[后天卦·元堂爻辞]",
     "[命运篇]","[起卦详情]","[大限·岁运]","[流年·岁运]","[断验]"]){
       if(!s.includes(section))throw Error(c.baziOracleIndex+" "+name+" missing original "+section);
   }
   if(s.split("\n").filter(l=>l.startsWith("|")&&l.endsWith("|")).length<60)
     throw Error("Full-life yearly table missing "+c.baziOracleIndex+" "+name);
 }
 const elementExtras={};
 const jg=original.judge(c.expected.reading,c.expected.fourPillars,c.expected.fourPillars.month[1],c.expected.solarTerm);
 for(const element of ["金","木","水","火","土"]){
   elementExtras[element]=original.chartExtras(c.expected.reading,c.expected.fourPillars,
     c.expected.fourPillars.month[1],jg,{sanhou:c.expected.solarTerm.houLabel,nayin:element});
 }
 all.push({baziOracleIndex:c.baziOracleIndex,request:c.request,
   expected:{base,alternate,annual,sourceYearNaYin:LunarUtil.NAYIN[c.expected.fourPillars.year],
     elementExtras}});
}
if(all.length!==56)throw Error("Expected real source 56 verified seasonal births; got "+all.length);
const target=path.join(root,"web/src-tauri/test-data/shusuan-heluo-snapshot-original-oracle.json");
fs.writeFileSync(target,JSON.stringify({
   source:"Direct original StarQue heluoLocal.js buildSnapshotText + original baziLunarLocal year pillars",
   scope:"56 real births × normal, alternative huagong, sequential and Huangdi offset variants",
   cases:all
})+"\n");
const ui=all.find(c=>c.baziOracleIndex===9);
if(!ui)throw Error("Independent original UI snapshot #9 missing");
fs.writeFileSync(path.join(root,"web/tests/fixtures/heluo-full-snapshot-original-ui.json"),
 JSON.stringify(ui)+"\n");
const two=all.filter(c=>[485,486].includes(c.baziOracleIndex));
if(two.length!==2)throw Error("Actual original second-level Lichun snapshot boundary not found");
fs.writeFileSync(path.join(root,"web/tests/fixtures/heluo-full-snapshot-boundary-original-ui.json"),
  JSON.stringify(two)+"\n");
console.log("Original full-life snapshots",all.length,"triples",all.length*3,
  "source bytes",fs.statSync(target).size,
  "first lines",all[0].expected.base.split("\n").length);
