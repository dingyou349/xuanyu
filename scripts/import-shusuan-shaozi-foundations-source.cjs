/**
 * Obtain the exact, real 星阙 pure JS Shaozi foundations, without copying
 * prior test snapshots. Generate a separate source data corpus and oracle.
 */
const fs = require("fs");
const path = require("path");
const esbuild = require("../web/node_modules/esbuild");
const Module = require("module");
const root = path.resolve(__dirname, "..");
const source = path.join(root, ".data/pc-build-spike/src");
async function sourceModule(file) {
  const full=path.join(source,file);
  if(!fs.existsSync(full))throw new Error("星阙 source unavailable: "+full);
  const built=await esbuild.build({entryPoints:[full],bundle:true,
    plugins:[{name:"isolate-unused-UI-imports",setup(build){
      build.onResolve({filter:/liuyaoFacade/},()=>({path:"facade",namespace:"isolated"}));
      build.onResolve({filter:/helper/},args=>(args.path.endsWith("/helper") || args.path.endsWith("/helper.js")) ? ({path:"helper",namespace:"isolated"}) : null);
      build.onLoad({filter:/.*/,namespace:"isolated"},args=>({loader:"js",resolveDir:path.join(source,"components/gua"),contents:args.path==="helper"
        ? `export function littleEndian(bits){let n=0;for(let i=0;i<bits.length;i++){let v=bits[i];if(v<0)return -1;n=n|(v<<i);}return n;} export function randomNum(){throw Error("unused randomNum in oracle");}`
        : `import {getGua64} from "${"./GuaConst.js"}"; export function guaFromLines(lines){if(!Array.isArray(lines)||lines.length!==6)return null;return getGua64(lines.reduce((n,v,i)=>n|(v<<i),0));} export function analyzeLiuyao(){throw Error("full dress not used by foundation oracle");}`}));
    }}],
    platform:"node",format:"cjs",write:false,logLevel:"silent"});
  const mod=new Module(full,module);
  mod.filename=full;
  mod.paths=module.paths;
  mod._compile(built.outputFiles[0].text,full);
  return mod.exports;
}
async function main() {
const original = await sourceModule("utils/zhengchuanShaoziLocal.js");
const gua = await sourceModule("components/gua/GuaConst.js");
const tables=JSON.parse(fs.readFileSync(path.join(source,"utils/data/zhengchuanShaoziTables.json"),"utf8"));
const keys=["ganNum","zhiNum","heluoGua","lianshanGua",
  "birthMonthGua","birthDaySound","gua64Num","qi96Num"];
const TRIS={
  "乾":[1,1,1],"兌":[1,1,0],"離":[1,0,1],"震":[1,0,0],
  "巽":[0,1,1],"坎":[0,1,0],"艮":[0,0,1],"坤":[0,0,0],
};
const guaByBits={};
const najiaByBits={};
for(const lo of Object.values(TRIS))for(const up of Object.values(TRIS)){
  const bits=lo.concat(up);
  const g=gua.getGua64(bits.reduce((n,b,i)=>n|(b<<i),0));
  if(!g?.name)throw Error("Source missing 64 hexagram "+bits.join(""));
  guaByBits[bits.join("")]=g.name;
  najiaByBits[bits.join("")]=original.najiaOf(bits);
}
const sourceData=Object.fromEntries(keys.map(k=>[k,tables[k]]));
sourceData.guaByBits=guaByBits;
sourceData.najiaByBits=najiaByBits;
const save=(name,x)=>fs.writeFileSync(path.join(root,"web/src-tauri/test-data",name),
  JSON.stringify(x)+"\n","utf8");
save("shusuan-shaozi-foundations-source-data.json",sourceData);
const GAN=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const gz=(n)=>GAN[n%10]+ZHI[n%12];
function normalized(input) {
  const {pillars,gender,yuan,fatherAge,motherAge,lunarMonth,lunarDay,isLeapMonth}=input;
  const x=original.xianTianMingGua({pillars,gender,yuan});
  const t=original.tianMingShu(fatherAge);
  const d=original.diMingShu(motherAge);
  const r=original.renMingShu({lunarMonth,lunarDay,isLeapMonth});
  const h=r.num==null?null:original.houTianMingGua({
    tianMing:t.num,diMing:d.num,renMing:r.num,tian:x.tian,di:x.di,groupA:x.groupA,
  });
  return {
    xianTian:{...x,gua:x.gua?.name||null},
    tianMing:t,diMing:d,renMing:r,
    houTian:h?{...h,gua:h.gua?.name||null,bianGua:h.bianGua?.name||null}:null,
    najia:h?original.najiaOf(h.lines):null,
    completeReportAvailable:false,
  };
}
const inputs=[];
inputs.push({pillars:["癸巳","戊午","乙巳","辛巳"],gender:"男",fatherAge:27,
  motherAge:26,lunarMonth:5,lunarDay:13,isLeapMonth:false,yuan:"zhong"});
// 1200 deterministic, diverse authentic combinations. Avoid an invalid sexagenary GZ.
for(let i=0;i<1200;i++){
  inputs.push({
    pillars:[gz((i*7)%60),gz((i*11+3)%60),gz((i*13+18)%60),gz((i*17+21)%60)],
    gender:Math.floor(i/5)%2?"女":"男",
    yuan:["shang","zhong","xia"][Math.floor(i/2)%3],
    fatherAge:[12,24,36,27,33,47,58,60,71,83,96,108][i%12],
    motherAge:[24,36,48,26,29,37,49,60,72,84,96,108][Math.floor(i/12)%12],
    lunarMonth:i%12+1,
    lunarDay:i%30+1,
    isLeapMonth:Math.floor(i/3)%2===0,
  });
}
const cases=inputs.map(input=>({request:input,expected:normalized(input)}));
if(new Set(cases.map(c=>c.expected.xianTian.groupA)).size!==2)throw Error("Both 阴阳男女先天卦方向 must be covered");
save("shusuan-shaozi-foundations-original-oracle.json",{
  source:"original 星阙 utils/zhengchuanShaoziLocal.js and components/gua/liuyaoFacade.js",
  cases,
});
console.log("original 64 hexagrams:",Object.keys(guaByBits).length,
  "authentic source cases:",cases.length,
  "null HouTian:",cases.filter(x=>!x.expected.houTian).length);

}
main().catch(e=>{console.error(e);process.exitCode=1;});
