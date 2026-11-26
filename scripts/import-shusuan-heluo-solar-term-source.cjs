/** Authentic source-executed Helo 四立土用/节气/三候 golden, including timezone edges. */
const fs=require("fs"),path=require("path"),esbuild=require("../web/node_modules/esbuild"),Module=require("module");
const root=path.resolve(__dirname,"..");
const full=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
if(!fs.existsSync(full))throw Error("Original 星阙 source unavailable");
const built=esbuild.buildSync({entryPoints:[full],bundle:true,platform:"node",format:"cjs",
  nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const mod=new Module(full,module);mod.filename=full;mod.paths=module.paths;
mod._compile(built.outputFiles[0].text,full);
const real=mod.exports;
const cases=[];
const pad=n=>String(n).padStart(2,"0");
for(const year of [2023,2024,2025,2026,2027]){
 for(let month=1;month<=12;month++){
  for(const day of [1,3,5,6,7,9,11,14,16,17,18,19,20,21,22,23,24,26,28]){
   if(new Date(Date.UTC(year,month-1,day)).getUTCMonth()!==month-1)continue;
   for(const zone of ["+08:00","+00:00","-08:00","+05:30"]){
    const date=`${year}-${pad(month)}-${pad(day)}`;
    for(const method of ["tuWangKunGen","siFangBoOnly"]){
      const expected=real.heluoSolarTermOfDate(date,zone,method);
      if(!expected)throw Error("Original returned null on "+JSON.stringify({date,zone,method}));
      cases.push({date,zone,method,expected});
    }
   }
  }
 }
}
const pure=[];
for(const term of ["","无效","春分","穀雨","谷雨","夏至","白露","秋分","冬至","立春","立夏","立秋","立冬","小满","小滿","惊蛰","驚蟄"]){
 for(const tu of [false,true])for(const method of ["tuWangKunGen","siFangBoOnly"]){
  pure.push({term,tu,method,expected:real.solarTermHuagong(term,tu,{quHuaGong:method})});
 }
}
const natal=JSON.parse(fs.readFileSync(path.join(root,
  "web/src-tauri/test-data/shusuan-heluo-natal-original-oracle.json"),"utf8"));
const joint=[];
for(let i=0;i<cases.length;i+=160){
 const c=cases[i];
 const n=structuredClone(natal.cases[(i/160)%natal.cases.length].request);
 n.birthYear=Number(c.date.slice(0,4));
 n.fourPillars.year=real.yearGanzhi(n.birthYear);
 n.date=c.date;
 n.zone=c.zone;
 n.quHuaGong=c.method;
 const chart=real.calculate(n);
 const jg=real.judge(chart,n.fourPillars,n.monthZhi,c.expected);
 joint.push({request:n,expected:{solarTerm:c.expected,judge:jg}});
}
const out={origin:".data/pc-build-spike/src/utils/heluoLocal.js exact JS execution, 2023-2027",
 cases,pure,joint};
const dest=path.join(root,"web/src-tauri/test-data/shusuan-heluo-solar-term-original-oracle.json");
fs.writeFileSync(dest,JSON.stringify(out)+"\n");
console.log("Original real date calculations",cases.length,"solar term pure cases",pure.length,"full judge joint cases",joint.length);
console.log("Examples",JSON.stringify(cases.slice(0,3)),JSON.stringify(cases.find(c=>c.expected.tuyong)).slice(0,240));