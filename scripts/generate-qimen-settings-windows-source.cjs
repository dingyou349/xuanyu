// Exact, independently executed originals from untouched Windows DunJiaCalc.js.
// Golden fixture consumes actual JS export functions; Rust is never used for expected output.
const fs=require("fs"),path=require("path"),crypto=require("crypto"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild");
const root=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows","local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const source=fs.readFileSync(path.join(root,"DunJiaCalc.js"),"utf8");
const hash=crypto.createHash("sha256").update(source).digest("hex");
const methods=["qijuMethodUsesJieqiFa","qijuMethodOptionsFor","qijuMethodSelectValue","panAnGan","anZhiOf",
"applyGodsPreset","resolveJiGong","buildQimenWangShuai","computeShuziYongShenGong",
"isKinqimenMode","qimenLocalOnlyOverrides","isQimenLocalRoute","needJieqiYearSeed",
"jieqiSeedYears","jieqiSeedSignature"];
const code='import * as orig from "./DunJiaCalc.js";module.exports=orig';
// Legacy network/UI modules are unrelated to the 15 pure original exports. Only imports are intercepted;
// the original DunJiaCalc.js method bodies, Fa and BaGong original modules remain completely unchanged.
const irrelevant=new Set(["../liureng/LRConst","../../utils/request","../../utils/constants",
 "../../integrations/kentang/serviceRoot","../../utils/kentangCache","../../utils/localNongliAdapter","../../utils/dateStrSafe"]);
const plugin={name:"offline-network-adapter",setup(build){build.onResolve({filter:/^.*/},args=>{
 if(irrelevant.has(args.path))return {path:args.path,namespace:"offline-deps"};
});build.onLoad({filter:/.*/,namespace:"offline-deps"},()=>({contents:`export default {};export const ServerRoot='';export const ResultKey='';export const buildKentangEndpoint=()=>'';export const cachedKentangFetch=()=>null;export const buildLocalJieqiYearSeed=()=>null;export const parseDateParts=()=>null;`,loader:"js"}));}};
async function run(){
const bundle=await esbuild.build({stdin:{contents:code,resolveDir:root,sourcefile:"original-qimen-parameters.js",loader:"js"},bundle:true,platform:"node",format:"cjs",write:false,
 nodePaths:[path.resolve(__dirname,"../web/node_modules")],external:["react","react-dom","antd"],plugins:[plugin]});
const mod=new Module(path.join(root,"oracle-parameters.cjs"));mod.filename=path.join(root,"oracle-parameters.cjs");mod.paths=module.paths;mod._compile(bundle.outputFiles[0].text,mod.filename);
const o=mod.exports;
for(const m of methods)if(typeof o[m]!=="function")throw Error("missing original exported function "+m);
const enums={};
for(const k of ["QIJU_METHOD_OPTIONS","QIJU_METHOD_NONSHI_OPTIONS","ANGAN_MODE_OPTIONS","GODS_PRESET_OPTIONS","JIGONG_MODE_OPTIONS","PAIPAN_OPTIONS"])enums[k]=o[k];
// Parse static source tables only (verbatim original constant expressions), never golden outputs.
const staticSource={};
for(const k of ["DOOR_HOME","BAJIE_JIGONG","SIWEI_JIGONG","STAR_WUXING","MEN_WUXING","GAN_WUXING",
 "PALACE_GUA_WUXING","BRANCH_WUXING","WANGSHUAI_BY_MONTH","SHUZI_GONG_INFO"]){
 const match=source.match(new RegExp("const "+k+" = ([\\s\\S]*?);(?:\\r?\\n|$)"));
 if(!match)throw Error("source constant missing "+k);
 staticSource[k]=Function("return ("+match[1]+")")();
}
const cases=[];function add(method,args){let output;try{output=o[method](...args);}catch(e){throw Error(method+" "+JSON.stringify(args).slice(0,200)+" "+e.message)}
 cases.push({method,args,expected:output===undefined?null:JSON.parse(JSON.stringify(output))});}
let state=0x8d234a;const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;}
const gan=Array.from("甲乙丙丁戊己庚辛壬癸");
const zhi=Array.from("子丑寅卯辰巳午未申酉戌亥");
const jiazi=Array.from({length:60},(_,i)=>gan[i%10]+zhi[i%12]);
const gong=["坎","坤","震","巽","中","乾","兑","艮","离"];
const outer=["坎","艮","震","巽","离","坤","兑","乾"];
const doors=["休","生","伤","杜","景","死","惊","开"];
const jieqi="立春雨水惊蛰春分清明谷雨立夏小满芒种夏至小暑大暑立秋处暑白露秋分寒露霜降立冬小雪大雪冬至小寒大寒".match(/../g);
const presets=["baihu_xuanwu","gouchen_zhuque","system","invalid",null];
const modes=["off","dipan","zhishi_fei","zhishi_zhuan","manpan_fei"];
const configs=["kun","gen","yang_gen_yin_kun","siwei","bajie","other"];
for(let i=0;i<220;i++){
 const t=[0,1,2,3,4,5,6,"3",null,-2][i%10],method=["zhirun","chaibu","maoshan","wurun","shuzi","",null][i%7];
 for(const m of ["qijuMethodUsesJieqiFa","qijuMethodOptionsFor"])add(m,[t]);
 add("qijuMethodSelectValue",[t,method]);
 const yy=i%2===0?"阳":"阴",jq=jieqi[i%24];
 const dipanGua=Object.fromEntries(gong.map((g,j)=>[g,gan[(i+j)%10]]));
 const menGua=Object.fromEntries(outer.map((g,j)=>[g,doors[(i+j)%8]]));
 const ctx={yy,shiGan:gan[i%10],zhishiGong:outer[(i*5)%8],jiGong:outer[i%8],dipanGua,menGua};
 for(const m of modes)add("panAnGan",[m,ctx]);
 add("anZhiOf",[gan[(i+2)%10],jiazi[i%60]]);
 add("applyGodsPreset",["符勾雀虎玄勾",presets[i%5]]);
 add("resolveJiGong",[configs[i%6],i%3===0?"阳遁":yy,i%4===0?jq+"节":jq]);
 const cells=gong.map((g,j)=>({palaceNum:j+1,palaceName:g,isCenter:j===4,tianGan:gan[(i+j)%10],diGan:gan[(i+j+4)%10],door:doors[(i+j)%8],tianXing:["蓬","任","冲","辅","英","芮","柱","心","禽"][j]}));
 add("buildQimenWangShuai",[{ganzhi:{month:gan[(i+1)%10]+zhi[(i+2)%12]},cells}]);
 add("computeShuziYongShenGong",[i%11===0?"":i%11===1?"abc":"18-".repeat(i%10+1)+i]);
 const options={paiPanType:t,school:["转盘","飞盘","混合",null][i%4],qijuMethod:method,
 zhiShiType:i%7,zhirunLeapDays:[8,9,10][i%3],godsPreset:presets[i%5],
 jiGongMode:configs[i%6],anGanMode:modes[i%5],kongMarkBoth:i%2===0,
 shiftPalace:i%9,shiftZhiFuMode:i%2===0?"recalc":"follow"};
 for(const m of ["qimenLocalOnlyOverrides","isQimenLocalRoute","needJieqiYearSeed"])add(m,[options]);
 add("isKinqimenMode",[t]);
 add("jieqiSeedYears",[options,2000+i]);
 add("jieqiSeedSignature",[{[String(2020+i)]:true,[String(2019+i)]:i%2===0,[String(2021+i)]:false}]);
}
for(const s of ["",null,"0","000","9","87654321","a9#7","０１２","9".repeat(35)])add("computeShuziYongShenGong",[s]);
for(const s of ["","abc",null,"甲子","己巳","甲申"])add("anZhiOf",["乙",s]);
for(const c of [null,{},{"menGua":{},"dipanGua":{},"shiGan":"甲","zhishiGong":"中","yy":"阳"}])for(const m of modes)add("panAnGan",[m,c]);
for(const a of [null,{},{ganzhi:{}},{ganzhi:{month:"乙丑"},cells:[]}])add("buildQimenWangShuai",[a]);
for(const m of configs)for(const q of ["","不存在","立春","夏至"])add("resolveJiGong",[m,"阴",q]);
for(const m of ["qimenLocalOnlyOverrides","isQimenLocalRoute","needJieqiYearSeed","jieqiSeedSignature"])add(m,[null]);
for(const year of [null,0,"",2026,-44])add("jieqiSeedYears",[{paiPanType:2},year]);
const out=path.resolve(__dirname,"../web/src-tauri/test-data");
fs.writeFileSync(path.join(out,"qimen-settings-source-windows-tables.json"),JSON.stringify({meta:{originalSourceSHA256:hash},data:{enums,staticSource}}));
fs.writeFileSync(path.join(out,"qimen-settings-source-windows-oracle.json"),JSON.stringify({meta:{originalSourceSHA256:hash,caseCount:cases.length,methods},cases}));
console.log("Original Windows untouched DunJiaCalc.js",methods.length,"exported functions",cases.length,"independent golden cases");
}
run().catch(err=>{console.error(err);process.exitCode=1});