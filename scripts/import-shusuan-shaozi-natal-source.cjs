/** Regenerate genuine 星阙 Shaozi full natal chain oracles from original source code. */
const fs=require("fs"),path=require("path"),esbuild=require("../web/node_modules/esbuild"),Module=require("module");
const root=path.resolve(__dirname,".."),src=path.join(root,".data/pc-build-spike/src");
const originalPath=path.join(src,"utils/zhengchuanShaoziLocal.js");
if(!fs.existsSync(originalPath))throw Error("Missing original 星阙 source");
async function load(){
 const built=await esbuild.build({entryPoints:[originalPath],bundle:true,platform:"node",
  format:"cjs",write:false,logLevel:"silent",
  plugins:[{name:"replace-UI-facade-only",setup(build){
    build.onResolve({filter:/liuyaoFacade/},()=>({path:"liuyao",namespace:"source-adapter"}));
    build.onResolve({filter:/helper/},args=>
      (args.path.endsWith("/helper")||args.path.endsWith("/helper.js"))
      ?{path:"helper",namespace:"source-adapter"}:null);
    build.onLoad({filter:/.*/,namespace:"source-adapter"},args=>({
      resolveDir:path.join(src,"components/gua"),loader:"js",
      contents:args.path==="helper"
        ? 'export function littleEndian(bits){let n=0;for(let i=0;i<bits.length;i++){let v=bits[i];if(v<0)return -1;n=n|(v<<i);}return n;} export function randomNum(){throw Error("unneeded random");}'
        : 'import {getGua64} from "./GuaConst.js";import {analyzeGua} from "./LiuYaoEngine.js"; export function guaFromLines(bits){if(!Array.isArray(bits)||bits.length!==6)return null;return getGua64(bits.reduce((a,b,i)=>a|(b<<i),0));} export function analyzeLiuyao(gua,moves){return analyzeGua(gua,{movingPositions:moves});}',
    }));
  }}]});
 const mod=new Module(originalPath,module);mod.filename=originalPath;mod.paths=module.paths;
 mod._compile(built.outputFiles[0].text,originalPath);
 return mod.exports;
}
async function main(){
 const original=await load();
 const previous=JSON.parse(fs.readFileSync(
   path.join(root,"web/src-tauri/test-data/shusuan-shaozi-foundations-original-oracle.json"),"utf8"));
 const cases=previous.cases.map(({request},i)=>{
   const expected=original.calcShaozi(request);
   if(!expected || expected.school!=="shaozi")throw Error("Original Shaozi calc failed "+i);
   return {request,expected};
 });
 const fullSourcePath=path.join(src,"utils/data/zhengchuanShaoziTables.json");
 const tables=JSON.parse(fs.readFileSync(fullSourcePath,"utf8"));
 // Extract static original source definitions and derive palace-facts separately
 // from original executable analyzer, not hard-coded per-user readings.
 const guaBundle=await esbuild.build({entryPoints:[path.join(src,"components/gua/LiuYaoEngine.js")],
     bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",
     plugins:[{name:"no-browser-helper",setup(build){
       build.onResolve({filter:/helper/},args=>
         args.path.endsWith("/helper")||args.path.endsWith("/helper.js")
         ?{path:"helper",namespace:"source-adapter"}:null);
       build.onLoad({filter:/.*/,namespace:"source-adapter"},()=>
         ({loader:"js",contents:'export function littleEndian(bits){return bits.reduce((n,v,i)=>n|(v<<i),0);}export function randomNum(){throw Error("unused random");}'}));
     }}]});
 const analyzerMod=new Module("source-analyzer",module);
 analyzerMod.filename="source-analyzer";
 analyzerMod.paths=module.paths;analyzerMod._compile(guaBundle.outputFiles[0].text,"source-analyzer");
 const guaModuleBundle=await esbuild.build({entryPoints:[path.join(src,"components/gua/GuaConst.js")],
     bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent",
     plugins:[{name:"no-browser-helper",setup(build){
       build.onResolve({filter:/helper/},args=>
         args.path.endsWith("/helper")||args.path.endsWith("/helper.js")
         ?{path:"helper",namespace:"source-adapter"}:null);
       build.onLoad({filter:/.*/,namespace:"source-adapter"},()=>
         ({loader:"js",contents:'export function littleEndian(bits){return bits.reduce((n,v,i)=>n|(v<<i),0);}export function randomNum(){throw Error("unused random");}'}));
     }}]});
 const guaMod=new Module("source-gua",module);guaMod.filename="source-gua";
 guaMod.paths=module.paths;guaMod._compile(guaModuleBundle.outputFiles[0].text,"source-gua");
 const staticGua={};
 for(let i=0;i<64;i++){
   const gua=guaMod.exports.getGua64(i);
   if(!gua)throw Error("Source missing gua index "+i);
   const bits=gua.value.join("");
   const analyzed=analyzerMod.exports.analyzeGua(gua,{movingPositions:[]});
   staticGua[bits]={
     gua, palaceType:analyzed.palaceType,
     guaShen:analyzed.guaShen,
     fushen:analyzed.yaos.map(y=>y.fushen),
   };
 }
 const verses=JSON.parse(fs.readFileSync(path.join(src,"utils/data/zhengchuanShaoziVerses.json"),"utf8"));
 const dressCases=[];
 for(const item of Object.values(staticGua)){
   for(let moving=1;moving<=6;moving++){
     dressCases.push({lines:item.gua.value,moving,expected:original.dressGua(item.gua.value,moving)});
   }
 }
 const output={
    source:"Original 星阙 zhengchuanShaoziLocal.calcShaozi + LiuYaoEngine.analyzeGua",
    cases,dressCases,
 };
 const destination=path.join(root,"web/src-tauri/test-data");
 fs.writeFileSync(path.join(destination,"shusuan-shaozi-natal-original-oracle.json"),
    JSON.stringify(output)+"\n");
 fs.writeFileSync(path.join(destination,"shusuan-shaozi-natal-static-source.json"),
    JSON.stringify({tables,staticGua,verses})+"\n");
 const rich=cases.filter(x=>x.expected.benming&&x.expected.dress);
 console.log("Original source cases",cases.length,"dress",dressCases.length,"full",rich.length);
}
main().catch(e=>{console.error(e);process.exitCode=1;});