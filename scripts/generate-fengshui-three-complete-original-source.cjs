// Real original Windows three standalone Fengshui schools, complete exported calculation methods.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const esbuild=require("../web/node_modules/esbuild"),Module=require("module");
const base=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows",
 "local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","fengshui");
const names=["bazhai.js","daxuankong.js","fengshuiSanheShuifa.js","fengshuiData.js","fengshuiLiqiDeepData.js","liqiCore.js"];
const hashes=Object.fromEntries(names.map(n=>[n,crypto.createHash("sha256").update(fs.readFileSync(path.join(base,n))).digest("hex")]));
const entry=[
 'import * as baz from "./bazhai.js";','import * as dx from "./daxuankong.js";',
 'import * as shui from "./fengshuiSanheShuifa.js";','import * as data from "./fengshuiData.js";',
 'import * as deep from "./fengshuiLiqiDeepData.js";','import * as liqi from "./liqiCore.js";',
 'module.exports={baz,dx,shui,data,deep,liqi};'
].join("\n");
const bundle=esbuild.buildSync({stdin:{contents:entry,resolveDir:base,sourcefile:"real-source-three-fengshui-techniques.js",loader:"js"},bundle:true,write:false,platform:"node",format:"cjs",target:"node20"});
const sourceFile=path.join(base,"__oracle.cjs");const mod=new Module(sourceFile);mod.filename=sourceFile;mod.paths=module.paths;mod._compile(bundle.outputFiles[0].text,sourceFile);
const {baz,dx,shui,data,deep,liqi}=mod.exports;
const originalConst=(file,k)=>{
 const content=fs.readFileSync(path.join(base,file),"utf8");
 const match=content.match(new RegExp("const "+k+" = ([\\s\\S]*?);\\r?\\n"));
 if(!match)throw Error("source constant "+file+"/"+k+" signature changed");
 return Function("return ("+match[1]+")")();
};
const constants={GUA_BIN:baz.GUA_BIN,BAZ_STAR_SEQ:originalConst("bazhai.js","STAR_SEQ"),
 BAZ_LIUSHI_ADVICE:originalConst("bazhai.js","LIUSHI_ADVICE"),
 BAZ_ZHAI_TYPE:originalConst("bazhai.js","ZHAI_TYPE"),
 SHUIFA_13_TPL:shui.SHUIFA_13_TPL, SHUIFA_13_HEAD:shui.SHUIFA_13_HEAD,
 SHUIFA_13_JI:shui.SHUIFA_13_JI,SHUIFA_13_XIANGFA_NOTE:shui.SHUIFA_13_XIANGFA_NOTE,
 SHUIFA_13_DERIVE_NOTE:shui.SHUIFA_13_DERIVE_NOTE};
for(const k of ["HOUTIAN_POS","POS_NAME","GONG_GUA","GONG_NAME","OPP_GONG","SHAN_24","YUN_YEARS"])
 constants[k]=data[k];
for(const k of ["DAXUANKONG_AISTAR_YANG","DAXUANKONG_AISTAR_YIN","DAXUANKONG_ZHENGLING",
 "DAXUANKONG_WUHUANG_NOTE","DAXUANKONG_YUAN_LABEL","DAXUANKONG_JU_TEXT",
 "DAXUANKONG_ENV_CN","DAXUANKONG_DUANYING","DAXUANKONG_NOTE"])constants[k]=deep[k];
const guas=Object.keys(baz.GUA_BIN),shan=Object.keys(data.SHAN_24);
const cases=[],add=(tech,method,args)=>{const got={bazhai:baz,daxuankong:dx,shuifa:shui}[tech][method](...args);
 cases.push({tech,method,args,expected:got===undefined?null:JSON.parse(JSON.stringify(got))});};
for(const g of guas){
 add("bazhai","dayouNian",[g]);
 for(const h of guas)add("bazhai","guaRelation",[g,h]);
 for(let j=0;j<100;j++){
  const o={zuoGua:g,mode:j%3===0?"ming":"zhai",
    doorGua:guas[j%8],mainGua:guas[(j+2)%8],stoveGua:guas[(j+5)%8],
    zhaiType:["jing","dong","bian","hua"][j%4],faMai:["zuoshan","menshang","sanyuan"][j%3],
    yun:j%9+1,lunMing:j%7!==0,ming:{year:1960+j,isMale:j%2===0}};
  add("bazhai","bazhai",[o]);
 }
}
for(const bad of ["",null,"不存在"])add("bazhai","bazhai",[{zuoGua:bad}]);
for(const y of [0,1,2,3,4,5,6,7,8,9,10])for(const half of ["first","second"])
 add("daxuankong","yuanOf",[y,half]);
for(const yuan of ["shang","xia","invalid"])
 for(let star=0;star<=10;star++)add("daxuankong","starNature",[star,yuan]);
for(let i=1;i<=9;i++)for(let g=1;g<=9;g++)for(const f of [true,false])
 add("daxuankong","palaceStar",[i,g,f]);
for(let i=0;i<shan.length;i++)for(let yun=1;yun<=9;yun++)for(const style of ["yang","yin"]){
 const envs={};if((i+yun)%2===0)for(const g of [1,2,3,4,6,7,8,9])envs[g]=["man","kong","lai","qu",""][((i+yun+g)%5)];
 add("daxuankong","daxuankong",[{zuoShan:shan[i],yun,zhaiType:style,wuYunHalf:i%2?"first":"second",
  envs,year:2025+i}]);
}
add("daxuankong","daxuankong",[{zuoShan:"伪山",yun:1}]);
const rings={};for(const ju of ["火局","金局","水局","木局"]){
 rings[ju]=liqi.sanheChangshengTable().map(r=>({shuangshan:r.shuangshan,zhi:r.zhi,stage:r[ju],jx:data.SANHE_STAGE_JX[r[ju]]}));
 const ring=rings[ju];
 add("shuifa","shuifa13",[ju,ring]);
 const table=shui.shuifa13(ju,ring);
 for(const z of ["辛","戌","乾","癸","丑","艮","乙","辰","巽","丁","未","坤","子","午","寅",""]){
  for(const flow of ["leftToRight","rightToLeft",""])add("shuifa","shuifa13Hit",[table,z,flow]);
 }
}
add("shuifa","shuifa13",[null,[]]);
const output=path.resolve(__dirname,"../web/src-tauri/test-data");
fs.writeFileSync(path.join(output,"fengshui-three-techniques-original-constants.json"),
 JSON.stringify({meta:{originalFiles:hashes},data:constants,rings}));
fs.writeFileSync(path.join(output,"fengshui-three-techniques-original-oracle.json"),
 JSON.stringify({meta:{originalFiles:hashes,cases:cases.length,
  methods:{bazhai:["dayouNian","guaRelation","bazhai"],daxuankong:["yuanOf","starNature","palaceStar","daxuankong"],shuifa:["shuifa13","shuifa13Hit"]}},cases}));
console.log("original Windows Fengshui: 3 schools, 9 complete original exported methods,",cases.length,"source cases");
