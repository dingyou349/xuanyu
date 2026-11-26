/** Independent actual StarQue Bazi -> 六亲玄机 environment/hour golden.
 * Executes original JS; does not import or infer from Rust.
 */
const fs=require("fs"),path=require("path"),Module=require("module"),esbuild=require("../web/node_modules/esbuild");
(async()=>{
 const root=path.resolve(__dirname,".."),base=path.join(root,".data/pc-build-spike/src/utils");
 const opts={bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",
  nodePaths:[path.join(root,"web/node_modules")]};
 const facade={name:"isolate-unused-UI-only-facade",setup(build){
  build.onResolve({filter:/liuyaoFacade$/},()=>({path:"unused-ui-facade",namespace:"original-pure"}));
  build.onLoad({filter:/.*/,namespace:"original-pure"},()=>({
   contents:"export const guaFromLines=()=>{throw Error('unused facade')};export const analyzeLiuyao=guaFromLines;",loader:"js"}));
 }};
 async function original(file,plugins=[]){
  const full=path.join(base,file);
  const bundle=await esbuild.build({...opts,entryPoints:[full],plugins});
  const mod=new Module(full,module);mod.filename=full;mod.paths=Module._nodeModulePaths(path.dirname(full));
  mod._compile(bundle.outputFiles[0].text,full);
  return mod.exports;
 }
 const liuqin=await original("zhengchuanLiuqinLocal.js",[facade]);
 const bazi=await original("baziLunarLocal.js");
 const sourceBirths=JSON.parse(fs.readFileSync(path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-birth-source-oracle.json"),"utf8")).cases;
 const gan="甲乙丙丁戊己庚辛壬癸",zhi=[..."子丑寅卯辰巳午未申酉戌亥"];
 const cases=[];
 for(const row of sourceBirths){
  const natal=bazi.buildLocalBaziResult(row.birth).bazi;
  const pillars=["year","month","day","time"].map(k=>natal.fourColumns[k].ganzi);
  const yearZhi=pillars[0][1],hourZhi=pillars[3][1];
  const lunarMonth=Number(natal.nongli.monthNum),lunarDay=Number(natal.nongli.dayNum);
  const isLeapMonth=!!natal.nongli.leap;
  const yangYear=gan.indexOf(pillars[0][0])%2===0;
  if(!Number.isInteger(lunarMonth)||!Number.isInteger(lunarDay)||!pillars.every(x=>x.length===2))
   throw Error("Original StarQue natal calendar malformed "+row.id);
  for(const askHourZhi of zhi){
   const askIndex=zhi.indexOf(askHourZhi),isDay=askIndex>=3&&askIndex<=8;
   for(const env of isDay?["晴","陰","雨","雪"]:["明","晦","雨","雪"]){
    const input={yearZhi,lunarMonth,lunarDay,hourZhi,isLeapMonth,
      gender:row.birth.gender,yangYear,askHourZhi,env};
    const expected=liuqin.calcXuanjiDongyao(input);
    if(!expected||expected.askHourZhi!==askHourZhi||expected.env!==env)
      throw Error("Original xuanji unavailable "+row.id+" "+askHourZhi+" "+env);
    cases.push({id:row.id,birth:row.birth,birthPillars:pillars,lunarMonth,lunarDay,isLeapMonth,
      yangYear,askHourZhi,env,expected});
   }
  }
 }
 if(cases.length!==576)throw Error("Must cover 12 actual births × 12 ask hours × 4 environments");
 const out=path.join(root,"web/src-tauri/test-data/shusuan-zhengchuan-liuqin-xuanji-birth-source-oracle.json");
 fs.writeFileSync(out,JSON.stringify({source:"Unmodified original StarQue baziLunarLocal.js::buildLocalBaziResult and zhengchuanLiuqinLocal.js::calcXuanjiDongyao actually executed",
  natalCount:sourceBirths.length,askHourCount:12,envPerHour:4,cases})+"\n");
 const count={day:cases.filter(c=>c.expected.isDay).length,night:cases.filter(c=>!c.expected.isDay).length,
  leap:cases.filter(c=>c.isLeapMonth).length,unresolved:cases.filter(c=>!c.expected.sixiang||!c.expected.dongYao).length};
 console.log("Actual StarQue Bazi+玄机 source",cases.length,"branches",count,"bytes",fs.statSync(out).size);
})().catch(e=>{console.error(e);process.exitCode=1});
