const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
(async()=>{
const root=path.resolve(__dirname,"..");
const base=path.join(root,".data/pc-build-spike/src/utils");
const inputFile=path.join(base,"zhengchuanLiuqinLocal.js");
const plugin={name:"exclude-unused-ui-facade",setup(build){
 build.onResolve({filter:/liuyaoFacade$/},()=>({path:"unused-ui-facade",namespace:"pure-original"}));
 build.onLoad({filter:/.*/,namespace:"pure-original"},()=>({contents:"export const guaFromLines=()=>{throw Error('unused UI-only function')};export const analyzeLiuyao=guaFromLines;",loader:"js"}));
}};
const opts={bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",nodePaths:[path.join(root,"web/node_modules")],plugins:[plugin]};
function moduleLoad(file,compiled){const m=new Module(file,module);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));m._compile(compiled.outputFiles[0].text,file);return m.exports;}
const original=moduleLoad(inputFile,await esbuild.build({...opts,entryPoints:[inputFile]}));
const tables=JSON.parse(fs.readFileSync(path.join(base,"data/zhengchuanLiuqinTables.json"),"utf8"));
const liuqinSource=fs.readFileSync(inputFile,"utf8");
const radicalSection=liuqinSource.slice(liuqinSource.indexOf("const RADICAL = {"),liuqinSource.indexOf("export function radicalElement"));
const radicalEntries=[...radicalSection.matchAll(/([木火土金水]):\s*'([^']*)'/g)];
if(radicalEntries.length!==5)throw Error("Original StarQue radical data incomplete");
const RADICAL=Object.fromEntries(radicalEntries.map(x=>[x[1],x[2]]));
const shaoziSource=fs.readFileSync(path.join(base,"zhengchuanShaoziLocal.js"),"utf8");
const najiaSection=shaoziSource.slice(shaoziSource.indexOf("const NAJIA = {"),shaoziSource.indexOf("const TRI_BITS = {"));
const najiaEntries=[...najiaSection.matchAll(/([乾坤震巽坎離艮兌]):\s*\[([^\]]+)\]/g)];
if(najiaEntries.length!==8)throw Error("Original StarQue source NAJIA arrays incomplete");
const NAJIA=Object.fromEntries(najiaEntries.map(x=>[x[1],[...x[2].matchAll(/'([^']+)'/g)].map(y=>y[1])]));
if(Object.values(NAJIA).some(a=>a.length!==6))throw Error("Invalid original 6-line najia table");
const staticContent={
 provenance:"Copied without change from StarQue zhengchuanLiuqinLocal.js, zhengchuanShaoziLocal.js and data/zhengchuanLiuqinTables.json",
 xianTianNum:tables.xianTianNum,houTianNum:tables.houTianNum,lianshanGua:tables.lianshanGua,
 dunjiaXianTian:tables.dunjiaXianTian,dunjiaHouTian:tables.dunjiaHouTian,
 guaWuxing:tables.guaWuxing,houTianPair:tables.houTianPair,
 xingshiPu:tables.xingshiPu,ganWuxing:tables.ganWuxing,
 RADICAL,NAJIA
};
const staticFile=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-xingshi-original-static.json");
fs.writeFileSync(staticFile,JSON.stringify(staticContent)+"\n");
const baziFile=path.join(base,"baziLunarLocal.js");
const builtBazi=await esbuild.build({entryPoints:[baziFile],bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",nodePaths:[path.join(root,"web/node_modules")]});
const baziModule=moduleLoad(baziFile,builtBazi);
const seed=JSON.parse(fs.readFileSync(path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json"),"utf8"));
const births=[...new Map(seed.cases.map(x=>[x.id,x.params])).entries()].map(([id,params])=>({id,params}));
const natalCases=[];
for(const {id,params} of births){
 const bazi=baziModule.buildLocalBaziResult(params).bazi;
 const pillars=["year","month","day","time"].map(k=>bazi.fourColumns[k].ganzi);
 natalCases.push({id,birth:params,birthPillars:pillars,expected:original.calcQiziXingshi({pillars})});
}
fs.writeFileSync(path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-xingshi-birth-source-oracle.json"),
 JSON.stringify({provenance:"Actually executed original StarQue Bazi buildLocalBaziResult and Liuqin calcQiziXingshi",cases:natalCases})+"\n");
console.log("True StarQue Bazi→姓氏 12 natal source cases",natalCases.length);
const GAN="甲乙丙丁戊己庚辛壬癸".split(""),ZHI="子丑寅卯辰巳午未申酉戌亥".split("");
const JIAZI=Array.from({length:60},(_,i)=>GAN[i%10]+ZHI[i%12]);
const cases=[],seen={missing:0,full:0,unique:0};
function add(pillars,label){const expected=original.calcQiziXingshi({pillars});
 if(!expected)throw Error("Original StarQue generated null surname calculation "+label);
 if(expected.missing)seen.missing++;else{seen.full++;if(expected.xingshi)seen.unique++;}
 cases.push({label,request:{operation:"xingshi",pillars},expected});
}
add(["庚戌","庚辰","己未","丁卯"],"original-annotated-林-example");
for(let i=0;i<60;i++)for(let j=0;j<60;j++){
 const pillars=[JIAZI[i],JIAZI[(i*7+j*11)%60],JIAZI[(i*13+j*3)%60],JIAZI[(i*17+j*19)%60]];
 add(pillars,"all-cycle-"+i+"-"+j);
}
if(seen.missing===0||seen.full===0)throw Error("Oracle must include source-supported and unsupported branches");
const file=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-xingshi-original-oracle.json");
fs.writeFileSync(file,JSON.stringify({source:"Original StarQue calcQiziXingshi and najiaOf actually executed, with native tables",branchCounts:seen,cases})+"\n");
console.log("TRUE source surname cases",cases.length,"branches",seen,"golden bytes",fs.statSync(file).size,"source example",JSON.stringify(cases[0].expected).slice(-500));
})().catch(e=>{console.error(e);process.exitCode=1});