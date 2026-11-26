// Independent untouched Windows source execution: 荀爽法奇门盘面P1、孤寡、干支形象.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const esbuild=require("../web/node_modules/esbuild");const Module=require("module");
const base=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows",
 "local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const names=["DunJiaFaCalc.js","DunJiaFaDoc.js"];
const original=Object.fromEntries(names.map(f=>[f,fs.readFileSync(path.join(base,f),"utf8")]));
const hashes=Object.fromEntries(names.map(f=>[f,crypto.createHash("sha256").update(original[f]).digest("hex")]));
const code='import * as a from "./DunJiaFaCalc.js";import * as d from "./DunJiaFaDoc.js";module.exports={a,d}';
const bundle=esbuild.buildSync({stdin:{contents:code,resolveDir:base,sourcefile:"original-qimen-fa-runtime.js",loader:"js"},bundle:true,platform:"node",format:"cjs",write:false});
const mod=new Module(path.join(base,"oracle.cjs"));mod.filename=path.join(base,"oracle.cjs");mod.paths=module.paths;mod._compile(bundle.outputFiles[0].text,mod.filename);
const {a,d}=mod.exports;
const fromOriginal=(file,symbol)=>{
 const m=original[file].match(new RegExp("(?:export )?const "+symbol+" = ([\\s\\S]*?);(?:\\r?\\n|$)"));
 if(!m)throw Error("original source constant missing "+symbol);
 return Function("return ("+m[1]+")")();
};
const constants={};
for(const v of ["POS_GUA","POS_DIRECTION","DANGER_SEVERITY","WU_HE_PAIRS","WU_HE_MAP","DANGER_NOTE","DANGER_ONECHAR","BRANCH_POS"])
 constants[v]=fromOriginal("DunJiaFaCalc.js",v);
for(const v of ["GAN_XIANG","ZHI_ZODIAC","ZHI_LIUHE","ZHI_CHONG","POS_TO_BRANCHES","JI_XING_JIE","MU_KU","MEN_PO_JIE","PALACE_META","LUOSHU_NUM"])
 constants[v]=fromOriginal("DunJiaFaDoc.js",v);
constants.GAN_OBJ_EG=fromOriginal("DunJiaFaDoc.js","GAN_OBJ_EG");
const cases=[];
function add(f,m,args){let expected=(f==="calc"?a:d)[m](...args);
 cases.push({family:f,method:m,args,expected:expected===undefined?null:JSON.parse(JSON.stringify(expected))})}
let seed=0x12345678;
const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed};
const nums=[1,2,3,4,5,6,7,8,9],stem=Array.from("甲乙丙丁戊己庚辛壬癸");
const doors=Array.from("休生伤杜景死惊开"),gods=["符","蛇","阴","合","虎","玄","地","天","勾","雀"];
const stars=["蓬","任","冲","辅","英","芮","柱","心","禽"];
for(let i=0;i<440;i++){
 const cells=nums.map((p,j)=>({
  palaceNum:p,isCenter:p===5,tianGan:stem[(i+j*3)%10],diGan:stem[(i+j*7+2)%10],
  god:gods[(i+j*5)%gods.length],door:doors[(i+j)%doors.length],tianXing:stars[(i+2*j)%9]
 }));
 let pan={cells,
  jiXingPalaces:i%3===0?[1,9]:i%3===1?[3]:[],
  ruMuPalaces:i%5===0?[5,7]:i%5===1?[4]:[],
  menPo:{palaces:i%4===0?[2,6]:[]},
  kongWangPalaces:i%3===0?[8,1]:i%3===1?[5]:[],
  zhiFuPalace:7,zhiShi:"开门",zhiShiPalace:9,
  ganzhi:{year:"甲子",month:"乙丑",day:stem[i%10]+"寅",time:stem[(i+3)%10]+"卯"},
  faRelatedPeople:[{name:"亲属",yearGan:stem[(i+6)%10]}],options:{chartCategory:i%2?"ming":"shi"},
  tianPan:{},diPan:{},shenSha:{allItems:[
    {name:"孤辰",value:i%2===0?"寅":"未"},
    {name:"寡宿",value:i%7===0?"子":"戌"}]}
 };
 for(const c of cells){pan.tianPan[c.palaceNum]=c.tianGan;pan.diPan[c.palaceNum]=c.diGan}
 if(i%11===0)pan.tianPan={...pan.diPan};
 if(i%13===0)for(const j of [1,2,3,4,6,7,8,9])pan.tianPan[j]=pan.diPan[10-j];
 for(const m of ["readCells","computeDangers","computeWuHe","computePanType","computeGuGua","buildJieHua"])add("calc",m,[pan]);
 for(const ctx of [{topic:"wealth",chartCategory:"ming"},{topic:"career",chartCategory:"shi"},{topic:"romance"}])add("calc","computeProtect",[pan,ctx]);
}
for(const sym of [...stem,...Array.from("子丑寅卯辰巳午未申酉戌亥"),"未知",""]){
 for(const m of ["ganXiangText","ganObjText","zhiObjText"])add("doc",m,[sym]);
}
const baseout=path.resolve(__dirname,"../web/src-tauri/test-data");
fs.writeFileSync(path.join(baseout,"qimen-fa-p1-original-windows-tables.json"),JSON.stringify({meta:{originalSourceSHA256:hashes},data:constants}));
fs.writeFileSync(path.join(baseout,"qimen-fa-p1-original-windows-oracle.json"),JSON.stringify({meta:{originalSourceSHA256:hashes,caseCount:cases.length,functions:["readCells","computeDangers","computeWuHe","computePanType","computeGuGua","buildJieHua","computeProtect","ganXiangText","ganObjText","zhiObjText"]},cases}));
console.log("original unchanged Windows Qimen Fa P1/P2: 10 funcs",cases.length,"independent original AST JS outputs");
