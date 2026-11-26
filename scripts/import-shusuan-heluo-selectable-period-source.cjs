/** Live original 星阙 js oracle: selected period/year/month/day, all native option branches. */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
const root=path.resolve(__dirname,"..");
const entry=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
if(!fs.existsSync(entry))throw Error("Original 星阙 heluoLocal.js missing");
const result=esbuild.buildSync({entryPoints:[entry],bundle:true,platform:"node",format:"cjs",
    nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const mod=new Module(entry,module);mod.filename=entry;mod.paths=module.paths;
mod._compile(result.outputFiles[0].text,entry);
const original=mod.exports;
const old=JSON.parse(fs.readFileSync(path.join(root,
    "web/src-tauri/test-data/shusuan-heluo-natal-original-oracle.json"),"utf8")).cases;
function compute(input,period){
 const r=original.calculate(input);
 const dy=original.daYun(r.xian,r.hou,input.birthYear);
 const seg=dy.all[period.segmentIndex];
 if(!seg)throw Error("No original segment "+period.segmentIndex);
 const opts=input.opts||{};
 const years=original.liuNian(seg,input.birthYear,{step2:opts.liuNianStep2||"ying"});
 const y=years[period.yearIndex];
 if(!y)throw Error("No original year "+period.yearIndex);
 const months=original.liuYue(y.lines,y.pos,{mode:opts.liuYueMode||"ying"});
 const m=months[period.month-1];
 const days=original.liuRi(m.lines,m.pos);
 const d=days[period.day-1];
 if(!m||!d)throw Error("No original month/day "+JSON.stringify(period));
 return {selection:{
     segmentIndex:period.segmentIndex,yearIndex:period.yearIndex,
     month:period.month,day:period.day,
     targetYear:y.year,targetAge:y.age,stage:period.segmentIndex<6?"xian":"hou"
   },segment:seg,years,year:y,months,month:m,days,day:d};
}
const cases=[];
function add(input,period,variant){
 const expected=compute(input,period);
 const request={...input,period};
 // Test explicit absolute year, virtual age, and index-based selection.
 if(variant==="byYear"){
    request.period={segmentIndex:period.segmentIndex,targetYear:expected.selection.targetYear,
      month:period.month,day:period.day};
 }else if(variant==="byAge"){
    request.period={segmentIndex:period.segmentIndex,targetAge:expected.selection.targetAge,
      month:period.month,day:period.day};
 }else if(variant==="both"){
    request.period={segmentIndex:period.segmentIndex,yearIndex:period.yearIndex,
       targetYear:expected.selection.targetYear,targetAge:expected.selection.targetAge,
       month:period.month,day:period.day};
 }
 cases.push({request,expected});
}
for(let i=0;i<old.length;i++){
 const input=old[i].request;
 const seg=original.daYun(
   original.calculate(input).xian,original.calculate(input).hou,input.birthYear
 ).all[i%12];
 const period={segmentIndex:i%12,yearIndex:(Math.floor(i/12)*3+1)%seg.years,
   month:(i*5)%12+1,day:(i*7)%30+1};
 add(input,period,["index","byYear","byAge","both"][i%4]);
}
// Exhaustive all 12 segments and all year positions for representative natal inputs.
for(let s=0;s<12;s++){
 for(let y=0;y<9;y++){
  for(const ni of [47,203]){
   const input=old[ni].request;
   const r=original.calculate(input),seg=original.daYun(r.xian,r.hou,input.birthYear).all[s];
   if(y>=seg.years)continue;
   add(input,{segmentIndex:s,yearIndex:y,month:y%12+1,day:(s*3+y*5)%30+1},
      ["index","byYear","byAge","both"][(s+y)%4]);
  }
 }
}
// Exhaustive each month and every schematic lunar day across selected years.
for(const ni of [65,366]){
 const input=old[ni].request;
 for(let s=0;s<12;s++){
   const yearIndex=s%5;
   for(let m=1;m<=12;m++){
     const day=((m*7+s*3)%30)+1;
     add(input,{segmentIndex:s,yearIndex,month:m,day},
        ["index","byYear","byAge","both"][m%4]);
   }
 }
}
for(let day=1;day<=30;day++)for(const ni of [12,333]){
 const input=old[ni].request;
 const s=(day+ni)%12;
 add(input,{segmentIndex:s,yearIndex:day%5,month:day%12+1,day},
    ["index","byYear","byAge","both"][day%4]);
}
const output={source:"Actual original 星阙 heluoLocal.js calculate+daYun+liuNian+liuYue+liuRi",
 cases};
const target=path.join(root,"web/src-tauri/test-data/shusuan-heluo-selectable-period-original-oracle.json");
fs.writeFileSync(target,JSON.stringify(output)+"\n","utf8");
const segments=new Set(cases.map(c=>c.expected.selection.segmentIndex));
const branches=new Set(cases.map(c=>c.request.opts.liuYueMode+":"+c.request.opts.liuNianStep2));
console.log("Authentic StarQue cases:",cases.length,"all segments:",segments.size,
    "algorithm pairs:",[...branches].sort(),"source:",entry);