// Independent real original Starque Windows JS execution; no Rust answers used.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const base=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows","local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components");
const files=["gua/GuaConst.js","guice/core/guiceConst.js","guice/core/guiceQiGua.js","guice/core/guiceEngine.js","guice/core/guiceDading.js","guice/core/guiceJiaziShu.js"];
const source=name=>fs.readFileSync(path.join(base,name),"utf8");
const hash=Object.fromEntries(files.map(f=>[f,crypto.createHash("sha256").update(source(f)).digest("hex")]));
const gua8=source(files[0]).match(/export const Gua8 = \[[\s\S]*?\n}\];/);
if(!gua8)throw Error("True Gua8 original table declaration changed");
const asUrl=x=>"data:text/javascript;base64,"+Buffer.from(x).toString("base64");
const constText=source(files[1]).replace("import { Gua8 } from '../../gua/GuaConst';",gua8[0].replace("export const","const")).replace("export { LIUSHIJIAZI_DINGSHU } from './guiceJiaziShu';","");
const qiText=source(files[2]).replace("import { Gua8 } from '../../gua/GuaConst';",gua8[0].replace("export const","const"));
const engineText=source(files[3]).replace("import { Gua8 } from '../../gua/GuaConst';",gua8[0].replace("export const","const"))
 .replace(/from '\.\/guiceConst';/, "from '"+asUrl(constText)+"';");
const dingText=source(files[4]).replace("from './guiceConst';","from '"+asUrl(constText)+"';")
 .replace("from './guiceJiaziShu';","from '"+asUrl(source(files[5]))+"';")
 .replace("from './guiceEngine';","from '"+asUrl(engineText)+"';");
const methods={
 qigua:["guaByNumber","yaoByNumber","zhiNum","qiGuaByTime","qiGuaByBaoShu","qiGuaByWuShu","qiGuaByShengYin","ziZhanSplit","qiGuaByZi","qiGuaByZhangChi","qiGuaByChiCun","qiGuaByWuFang","qiGuaByJingWu","qiGua"],
 yanshu:["bodyNumber","moveNumber","splitYuanHuiYunShi","jiGongOf","digitToGua","borrowEmptyDigits","yuanHuiYunShiOf","yanShu","buildGuiceTable"],
 dading:["guaCeShu","jiaziDingShu","yinYangJiaCe","keSuiShu","calcDading"]
};
let seed=0x20261013;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
(async()=>{
 const [qi,eng,ding,con,ji]=await Promise.all([import(asUrl(qiText)),import(asUrl(engineText)),import(asUrl(dingText)),import(asUrl(constText)),import(asUrl(source(files[5])))]);
 const modules={qigua:qi,yanshu:eng,dading:ding};
 const cases=[];
 const add=(family,method,args)=>{
  if(!methods[family].includes(method))throw Error("unregistered "+family+":"+method);
  const got=modules[family][method](...args);
  const cloned=JSON.parse(JSON.stringify(got===undefined?null:got));
  cases.push({family,method,args,expected:cloned});
 };
 const names=["乾","兑","离","震","巽","坎","艮","坤"];
 const zhi=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
 const gan=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
 const pairs=Object.keys(ji.LIUSHIJIAZI_DINGSHU.xinyifawei.table);
 const numbers=[-99999,-23456,-803,-81,-6,-1,0,1,2,3,4,5,6,7,8,9,10,11,12,17,25,60,127,188,256,1000,9999,10000,10789,999999];
 const optsList=[{},{"yanshuFa":"ce","qiguaShu":"xiantian"},{"yanshuFa":"gui","qiguaShu":"houtian","jiGongMode":"ganrou","dayGan":"乙"},{"yanshuFa":"ce","qiguaShu":"jiuchou"},{"yanshuFa":"gui","qiguaShu":"houtian","jiGongMode":"wuGen"},{"yanshuFa":"gui","qiguaShu":"houtian","jiGongMode":"wuKun"},{"yanshuFa":"ce","qiguaShu":"houtian","dayGan":"甲"}];
 const pillarsList=[["丙申","丙申","癸亥","己未"],["甲子","乙丑","丙寅","丁卯"],["乙丑","丁卯","己巳","辛未"],["壬申","甲戌","丙子","戊寅"],["癸亥","辛酉","己未","丁巳"],["甲子","甲子","甲子","甲子"]];
 for(let i=0;i<320;i++){
  const a=names[i%8],b=names[(i*3+3)%8],dong=i%6+1;
  add("yanshu","bodyNumber",[a,b,i%2?"gui":"ce"]);
  add("yanshu","moveNumber",[a,b,dong,i%2?"gui":"ce"]);
  add("yanshu","yanShu",[a,b,dong,optsList[i%optsList.length]]);
  add("dading","guaCeShu",[a,b]);
  let pil=pillarsList[i%pillarsList.length];
  if(i%11===0)pil=Array.from({length:4},()=>pairs[ri(0,pairs.length-1)]);
  add("dading","jiaziDingShu",[pil,i%2?"dading":"xinyifawei"]);
  add("dading","yinYangJiaCe",[pil]);
  add("dading","keSuiShu",[gan[i%10]]);
  add("dading","calcDading",[{pillars:pil,up:a,lo:b,dadingTable:i%2?"dading":"xinyifawei"}]);
 }
 for(const n of numbers){
  add("qigua","guaByNumber",[n]);add("qigua","yaoByNumber",[n]);
  add("yanshu","splitYuanHuiYunShi",[n]);
  add("yanshu","yuanHuiYunShiOf",[n]);
 }
 for(let n=0;n<=110;n++)add("qigua","ziZhanSplit",[n]);
 for(let i=0;i<160;i++){
  let n=ri(0,10),sys=["xiantian","houtian","jiuchou"][i%3];
  add("yanshu","digitToGua",[n,sys,optsList[i%optsList.length]]);
  add("yanshu","jiGongOf",[i%2?5:10,["ganrou","wuGen","wuKun"][i%3],gan[i%gan.length]]);
  const parts={qian:ri(0,9),bai:ri(0,9),shi:ri(0,9),ling:ri(0,9)};
  if(i%5===0){parts.qian=0;parts.shi=0}
  add("yanshu","borrowEmptyDigits",[parts]);
 }
 for(let i=0;i<300;i++){
  const input={yearZhi:zhi[i%12],lunarMonth:ri(1,12),lunarDay:ri(1,30),hourZhi:zhi[(i*7+2)%12],
   nums:i%2?[ri(1,200),ri(1,100)]:[ri(1,200)],
   wuShu:ri(1,100),shengShu:ri(1,100),
   text:"春风山月花灯水云天地人".slice(0,i%12+1),shu:i%5?"kai":"cao",
   tones:Array.from({length:i%12+1},()=>["平","上","去","入"][ri(0,3)]),
   zhang:ri(1,30),chi:ri(1,30),cun:ri(1,10),
   wuGuaNum:ri(1,8),fangGuaNum:ri(1,8),
   kind:i%37===0?"江河山石":"山水",shu2:ri(1,99),qu:"人品"};
  const inputZi={...input,tones:input.text.length===1?{leftStrokes:3,rightStrokes:5}:input.tones};
  add("qigua","zhiNum",[zhi[i%12]]);
  add("qigua","qiGuaByTime",[input]);
  add("qigua","qiGuaByBaoShu",[input]);
  add("qigua","qiGuaByWuShu",[input]);
  add("qigua","qiGuaByShengYin",[input]);
  add("qigua","qiGuaByZi",[inputZi]);
  add("qigua","qiGuaByZhangChi",[input]);
  add("qigua","qiGuaByChiCun",[input]);
  add("qigua","qiGuaByWuFang",[input]);
  add("qigua","qiGuaByJingWu",[input]);
  const fa=["time","baoshu","wushu","shengyin","zizhan","zhangchi","chicun","weiren","ziji","dongwu","jingwu","duanfa"][i%12];
  add("qigua","qiGua",[fa,fa==="zizhan"?inputZi:input]);
 }
 for(let i=0;i<14;i++)add("yanshu","buildGuiceTable",[i%2===0?"ce":"gui"]);
 const constants={
  qigua:{QI_GUA_FA:qi.QI_GUA_FA,PING_ZE:qi.PING_ZE,WEIREN_YUDUO:qi.WEIREN_YUDUO},
  engine:{
   XIANTIAN_NUM:con.XIANTIAN_NUM,HOUTIAN_NUM:con.HOUTIAN_NUM,
   CE_YANG:con.CE_YANG,CE_YIN:con.CE_YIN,GUI_YANG:con.GUI_YANG,GUI_YIN:con.GUI_YIN,
   WUXING_SHENGCHENG:con.WUXING_SHENGCHENG,JIUCHOU_BY_DIGIT:con.JIUCHOU_BY_DIGIT,JIUCHOU_BORROWED:con.JIUCHOU_BORROWED,
   JIEWEI_XIANGJIE:con.JIEWEI_XIANGJIE,YUAN_HUI_YUN_SHI:con.YUAN_HUI_YUN_SHI,GANG_GAN:con.GANG_GAN
  },
  dading:{DADING_GUA_CE:con.DADING_GUA_CE,YINYANG_CE:con.YINYANG_CE,YINYANG_CE_JIA:con.YINYANG_CE_JIA,
   KE_SUI_SHU:con.KE_SUI_SHU,LIUSHIJIAZI_DINGSHU:ji.LIUSHIJIAZI_DINGSHU}
 };
 const dir=path.resolve(__dirname,"../web/src-tauri/test-data");
 fs.writeFileSync(path.join(dir,"guice-qi-yanshu-dading-source-constants.json"),JSON.stringify({meta:{originalFilesSha256:hash,kind:"Original unmodified reference constants, not a precomputed function result table"},constants}));
 fs.writeFileSync(path.join(dir,"guice-qi-yanshu-dading-original-oracle.json"),JSON.stringify({
  meta:{originalFilesSha256:hash,methods,methodCount:Object.values(methods).flat().length,cases:cases.length,sourceModulesExecuted:true},cases}));
 console.log("ORIGINAL Windows Guice qi/yan/dading",Object.values(methods).flat().length,"functions",cases.length,"golden outputs");
})().catch(e=>{console.error(e);process.exitCode=1});
