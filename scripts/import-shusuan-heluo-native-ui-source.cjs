/** Build small UI test snapshots strictly by executing real 星阙 sources. */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
const root=path.resolve(__dirname,"..");
const original=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
const real=esbuild.buildSync({entryPoints:[original],bundle:true,platform:"node",
 format:"cjs",write:false,logLevel:"silent",nodePaths:[path.join(root,"web/node_modules")]});
const mod=new Module(original,module);mod.filename=original;mod.paths=module.paths;
mod._compile(real.outputFiles[0].text,original);
const h=mod.exports;
const source=JSON.parse(fs.readFileSync(
 path.join(root,"web/src-tauri/test-data/shusuan-heluo-selectable-period-original-oracle.json"),"utf8"));
const base=source.cases[0].request;
const full=h.calculate(base);
const luck=h.daYun(full.xian,full.hou,base.birthYear);
const verse=JSON.parse(fs.readFileSync(
 path.join(root,".data/pc-build-spike/src/utils/data/heluoTiaowen.json"),"utf8"));
const positions=[[0,1,1,1],[0,1,2,1],[0,1,2,7],[1,0,1,1],[0,0,1,1]];
const snapshots=positions.map(([segmentIndex,yearIndex,month,day])=>{
 const segment=luck.all[segmentIndex];
 const years=h.liuNian(segment,base.birthYear,{step2:base.opts.liuNianStep2});
 const year=years[yearIndex];
 const months=h.liuYue(year.lines,year.pos,{mode:base.opts.liuYueMode});
 const mo=months[month-1];
 const days=h.liuRi(mo.lines,mo.pos),daily=days[day-1];
 const items={segment,year,month:mo,day:daily},texts={};
 for(const [level,v] of Object.entries(items)){
  const source=verse[v.gua];
  texts[level]={gua:v.gua,pos:v.pos,source,yao:source.yao[String(v.pos)]};
 }
 const selected={selection:{segmentIndex,yearIndex,month,day,
   targetYear:year.year,targetAge:year.age,stage:segmentIndex<6?"xian":"hou"},
   segment,years,year,months,month:mo,days,day:daily};
 return {request:{...base,period:{segmentIndex,yearIndex,month,day}},
   response:{ResultCode:0,Result:{reading:full,daYun:luck,selected,texts,
      completeShusuanReportAvailable:false}}};
});
const output=path.join(root,"web/tests/fixtures/heluo-native-period-original-ui.json");
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify({source:original,snapshots})+"\n");
console.log("True original source UI cases",snapshots.length,
 "bytes",fs.statSync(output).size);