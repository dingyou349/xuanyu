/** Generate independent actual original StarQue Zhengchuan Liuqin golden tests.
 * Loads unmodified JS and dependencies, never references Rust output.
 */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
(async()=>{
const root=path.resolve(__dirname,"..");
const file=path.join(root,".data/pc-build-spike/src/utils/zhengchuanLiuqinLocal.js");
const source=await esbuild.build({entryPoints:[file],bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",
  nodePaths:[path.join(root,"web/node_modules")],plugins:[{
 name:"exclude-unused-ui-facade",setup(build){
  build.onResolve({filter:/liuyaoFacade$/},()=>({path:"unused-ui-facade",namespace:"pure-original"}));
  build.onLoad({filter:/.*/,namespace:"pure-original"},()=>({
   contents:"export const guaFromLines=()=>{throw Error('unused UI-only function')};export const analyzeLiuyao=guaFromLines;",
   loader:"js"
  }));
 }
}]});
const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));
mod._compile(source.outputFiles[0].text,file);
const original=mod.exports;
const GAN="甲乙丙丁戊己庚辛壬癸".split("");
const ZHI="子丑寅卯辰巳午未申酉戌亥".split("");
const JIAZI=Array.from({length:60},(_,i)=>GAN[i%10]+ZHI[i%12]);
const baziFile=path.join(root,".data/pc-build-spike/src/utils/baziLunarLocal.js");
const builtBazi=await esbuild.build({entryPoints:[baziFile],bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",nodePaths:[path.join(root,"web/node_modules")]});
const baziModule=new Module(baziFile,module);baziModule.filename=baziFile;baziModule.paths=Module._nodeModulePaths(path.dirname(baziFile));
baziModule._compile(builtBazi.outputFiles[0].text,baziFile);
const natalSeed=JSON.parse(fs.readFileSync(path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-dading-year-from-birth-original-oracle.json"),"utf8"));
const distinctNatal=[...new Map(natalSeed.cases.map(x=>[x.id,x.params])).entries()].map(([id,params])=>({id,params}));
const natalSource=[];
for(const {id,params} of distinctNatal){
  const originalNatal=baziModule.exports.buildLocalBaziResult(params).bazi;
  const pillars=["year","month","day","time"].map(key=>originalNatal.fourColumns[key].ganzi);
  const lunarMonth=Number(originalNatal.nongli.monthNum);
  const expected=original.calcShengxiao({pillars,lunarMonth,gender:params.gender});
  if(!expected)throw Error("Source natal 六亲生肖 unavailable "+id);
  natalSource.push({id,birth:params,birthPillars:pillars,lunarMonth,isLeapMonth:!!originalNatal.nongli.leap,expected});
}
fs.writeFileSync(path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-birth-source-oracle.json"),
 JSON.stringify({provenance:"Actually executed original StarQue Bazi and original Zhengchuan Liuqin source",cases:natalSource})+"\n");
console.log("True source Bazi natal+Liuqin cases",natalSource.length);
const cases=[];
function add(request,expected){
 if(expected===undefined||expected===null)throw Error("Unexpected source null "+JSON.stringify(request));
 cases.push({request,expected});
}
for(const gz of JIAZI){
 add({operation:"xunOf",gz},original.xunOf(gz));
 add({operation:"xunDun",palaceGz:gz},original.xunDun(gz));
}
for(const yearGan of GAN)add({operation:"twelvePalaces",yearGan},original.twelvePalaces(yearGan));
for(const lunarMonth of Array.from({length:12},(_,i)=>i+1))
 for(const hourZhi of ZHI)add({operation:"mingGong",lunarMonth,hourZhi},original.mingGong({lunarMonth,hourZhi}));
for(const mingZhi of ZHI)for(const gender of [0,1])
 add({operation:"liuqinGong",mingZhi,gender},original.liuqinGong(mingZhi,gender));
for(let yi=0;yi<60;yi++)for(let hi=0;hi<12;hi++)for(const gender of [0,1]){
  const pillars=[JIAZI[yi],JIAZI[(yi*7+11)%60],JIAZI[(yi*9+25)%60],JIAZI[(hi*5+12)%60]];
  // Explicitly cover first-month through twelfth month, both gender branches.
  const lunarMonth=1+(yi+hi)%12;
  const request={operation:"shengxiao",pillars,gender,lunarMonth};
  add(request,original.calcShengxiao(request));
}
for(let y=0;y<12;y++)for(let i=0;i<12;i++)for(const gender of [0,1]){
  for(let b=0;b<3;b++){
   const lunarDay=[1,15,16,29,30][(y+i+b)%5];
   const isLeapMonth=b!==0;
   const yangYear=(y+b)%2===0;
   const hourZhi=ZHI[(i+b)%12];
   const askHourZhi=ZHI[(i*3+y+b)%12];
   const day=ZHI.indexOf(askHourZhi)>=3&&ZHI.indexOf(askHourZhi)<=8;
   const env=(day?["晴","陰","雨","雪"]:["明","晦","雨","雪"])[(y+i+b)%4];
   const request={operation:"xuanji",yearZhi:ZHI[y],lunarMonth:i+1,lunarDay,
       hourZhi,gender,yangYear,isLeapMonth,askHourZhi,env};
   add(request,original.calcXuanjiDongyao(request));
  }
}
for(const hourZhi of ZHI)add({operation:"xinFaSeq",hourZhi},original.xinFaSeq(hourZhi));
const dest=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-original-oracle.json");
fs.writeFileSync(dest,JSON.stringify({source:"Direct original StarQue zhengchuanLiuqinLocal.js ESBuild bundled including zhengchuanShaoziLocal.js and tables",
  counts:{xunOf:60,xunDun:60,twelvePalaces:10,mingGong:144,liuqinGong:24,shengxiao:1440,xuanji:864,xinFaSeq:12},
  cases})+"\n");
console.log("Actual StarQue Liuqin source cases",cases.length,"bytes",fs.statSync(dest).size);

})().catch(e=>{console.error(e);process.exitCode=1});
