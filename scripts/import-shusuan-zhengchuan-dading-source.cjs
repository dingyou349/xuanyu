/* Independent original StarQue zhengchuanDadingLocal.js execute-as-source truth.
 * No Rust computation is used to derive expected outputs. */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
const root=path.resolve(__dirname,"..");
const file=path.join(root,".data/pc-build-spike/src/utils/zhengchuanDadingLocal.js");
const code=esbuild.buildSync({entryPoints:[file],bundle:true,platform:"node",format:"cjs",
 nodePaths:[path.join(root,"web/node_modules")],write:false,logLevel:"silent"});
const mod=new Module(file,module);mod.filename=file;
mod.paths=Module._nodeModulePaths(path.dirname(file));
mod._compile(code.outputFiles[0].text,file);
const orig=mod.exports;
const stems="甲乙丙丁戊己庚辛壬癸".split(""),branches="子丑寅卯辰巳午未申酉戌亥".split("");
const jiazi=Array.from({length:60},(_,i)=>stems[i%10]+branches[i%12]);
const cases=[];
const push=(request,expected)=>cases.push({request,expected});
for(const gz of jiazi)push({operation:"ce",gz},orig.dadingCe(gz));
for(let i=0;i<60;i++)for(let j=0;j<60;j++){
 const birthGz=jiazi[i],candidateGz=jiazi[j];
 push({operation:"pair",birthGz,candidateGz},orig.dadingPairChain(birthGz,candidateGz));
}
for(let i=0;i<120;i++){
 const pillars=[jiazi[(i*7)%60],jiazi[(i*11+4)%60],jiazi[(i*13+18)%60],jiazi[(i*17+22)%60]];
 const dayun=jiazi[(i*19+21)%60],xiaoyun=jiazi[(i*23+17)%60],suijun=jiazi[(i*29+3)%60],age=(i*7)%110+1;
 push({operation:"year",pillars,dayun,xiaoyun,suijun,age},
  orig.dadingDeathYear({pillars,dayun,xiaoyun,suijun,age}));
}
for(const birthGz of jiazi){
 for(const yearGan of stems){
  push({operation:"month",birthGz,yearGan},orig.dadingDeathMonth(birthGz,yearGan));
 }
 for(const dayGan of stems){
  push({operation:"hour",birthGz,dayGan},orig.dadingDeathHour(birthGz,dayGan));
 }
}
for(const yearGan of stems)for(let month=1;month<=12;month++){
 push({operation:"monthGz",yearGan,month},orig.monthGzOf(yearGan,month));
}
for(const dayGan of stems)for(let zhiIndex=0;zhiIndex<12;zhiIndex++){
 push({operation:"hourGz",dayGan,zhiIndex},orig.hourGzOf(dayGan,zhiIndex));
}
const pathout=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-dading-source-oracle.json");
fs.writeFileSync(pathout,JSON.stringify({
 provenance:"Actually executed bundled original StarQue zhengchuanDadingLocal.js with its real tiebanFrameworkLocal and canpingLocal imports",
 note:"Deterministic numerology formulas, not medical prediction or proof of lifetime.",
 counts:{sixty:60,pairs:3600,years:120,months:600,hours:600,monthGz:120,hourGz:120},
 cases
})+"\n");
console.log("Exact source Dading cases",cases.length,"bytes",fs.statSync(pathout).size);
console.log("Source original example:",cases.find(x=>x.request.operation==="year").expected.steps.slice(0,3));
