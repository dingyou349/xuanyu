// 独立运行未修改的原版 Windows 奇门荀爽 P3 五个源码函数（非 Rust 反求预期）。
const fs=require("fs"),path=require("path"),crypto=require("crypto"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild");
const base=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows",
 "local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const names=["DunJiaFaCalc.js","DunJiaFaDoc.js"];
const original=Object.fromEntries(names.map(f=>[f,fs.readFileSync(path.join(base,f),"utf8")]));
const sha=Object.fromEntries(names.map(f=>[f,crypto.createHash("sha256").update(original[f]).digest("hex")]));
const code='import * as a from "./DunJiaFaCalc.js";module.exports=a';
const bundle=esbuild.buildSync({stdin:{contents:code,resolveDir:base,sourcefile:"original-qimen-fa-p3.js",loader:"js"},bundle:true,platform:"node",format:"cjs",write:false});
const mod=new Module(path.join(base,"oracle-p3.cjs"));mod.filename=path.join(base,"oracle-p3.cjs");mod.paths=module.paths;mod._compile(bundle.outputFiles[0].text,mod.filename);
const a=mod.exports;
const fromOriginal=(name)=>{
 const m=original["DunJiaFaCalc.js"].match(new RegExp("const "+name+" = ([\\s\\S]*?);(?:\\r?\\n|$)"));
 if(!m)throw Error("missing source P3 constant "+name);
 return Function("return ("+m[1]+")")();
};
const constants={};
for(const key of ["GAN_YINYANG","GAN_WUXING","GAN_KE","ZHI_WUXING","WX_SHENG","WX_KE","MUYU_ZHI","BRANCH_POS"])constants[key]=fromOriginal(key);
const empty={cells:[],ganzhi:{}};
const templates={wealth:a.computeWealth(empty),career:a.computeCareer(empty),romance:a.computeRomance(empty)};
const prev=JSON.parse(fs.readFileSync(path.join(__dirname,"../web/src-tauri/test-data/qimen-fa-p1-original-windows-oracle.json"),"utf8"));
const inputs=prev.cases.filter(c=>c.family==="calc"&&c.method==="readCells").map(c=>c.args[0]);
if(inputs.length!==440)throw Error("P1 original inputs changed: "+inputs.length);
const methods=["computeYongShen","computeWealth","computeCareer","computeRomance","buildFaQimenAnalysis"];
const cases=[];
function add(method,args){const expected=a[method](...args);
 cases.push({family:"calc",method,args,expected:expected===undefined?null:JSON.parse(JSON.stringify(expected))})}
for(const pan of inputs)for(const method of methods){
 if(["computeYongShen","buildFaQimenAnalysis"].includes(method))
  for(const ctx of [{topic:"wealth",chartCategory:"ming"},{topic:"career",chartCategory:"shi"},{topic:"romance"},{},null])add(method,[pan,ctx]);
 else add(method,[pan]);
}
for(const pan of [null,{cells:[],ganzhi:{}},{cells:[],ganzhi:{year:"戊辰",month:"庚申",day:"甲子",time:"辛卯"}},
 {cells:[],ganzhi:{year:"丁巳",month:"丙戌",day:"乙未",time:"癸酉"},kongWangPalaces:[3,7],jiXingPalaces:[3,7]}])
 for(const method of methods)add(method,[pan,{}]);
const target=path.resolve(__dirname,"../web/src-tauri/test-data");
fs.writeFileSync(path.join(target,"qimen-fa-p3-original-windows-tables.json"),JSON.stringify({meta:{originalSourceSHA256:sha},data:{constants,templates}}));
fs.writeFileSync(path.join(target,"qimen-fa-p3-original-windows-oracle.json"),JSON.stringify({meta:{originalSourceSHA256:sha,functions:methods,caseCount:cases.length},cases}));
console.log("Original Windows P3 functions",methods.length,"source cases",cases.length);