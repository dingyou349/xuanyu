// Freeze source outputs from unmodified original Horosa Windows Guice logic (full interpretation+pan).
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const b=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows","local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components");
const source=x=>fs.readFileSync(path.join(b,x),"utf8");
const names=["gua/GuaConst.js","gua/LiuYaoConst.js",
"guice/core/guiceConst.js","guice/core/guiceGuaBian.js","guice/core/guiceEngine.js",
"guice/core/guiceDuanfa.js","guice/core/guiceShiYing.js","guice/core/guiceShiFang.js",
"guice/core/guicePan.js","guice/guiceSchools.js","guice/core/guiceLishi.js",
"guice/core/guiceDading.js","guice/core/guiceJiaziShu.js","guice/guiceSnapshot.js"];
const hash=Object.fromEntries(names.map(f=>[f,crypto.createHash("sha256").update(source(f)).digest("hex")]));
const url=t=>"data:text/javascript;base64,"+Buffer.from(t).toString("base64");
const extract=(file,reg)=>{const m=source(file).match(reg);if(!m)throw Error("Starque declaration signature changed "+file+" "+reg);return m[0]};
const qua=extract(names[0],/export const Gua8 = \[[\s\S]*?\n}\];/);
const gua64=extract(names[0],/export const Gua64 = \[[\s\S]*?\n\];/);
const guaDefs=qua+"\n"+gua64;
const sh=extract(names[1],/export const WUXING_SHENG = \{[^;]*;/);
const ke=extract(names[1],/export const WUXING_KE = \{[^;]*;/);
const constText=source(names[2]).replace("import { Gua8 } from '../../gua/GuaConst';",qua)
 .replace("export { LIUSHIJIAZI_DINGSHU } from './guiceJiaziShu';","");
const guaText=source(names[3]).replace("import { Gua8 } from '../../gua/GuaConst';",qua);
const eText=source(names[4]).replace("import { Gua8 } from '../../gua/GuaConst';",qua)
 .replace(/from '\.\/guiceConst';/,"from '"+url(constText)+"';");
const duanText=source(names[5]).replace("import { Gua8 } from '../../gua/GuaConst';",qua)
 .replace("import { WUXING_SHENG, WUXING_KE } from '../../gua/LiuYaoConst';",sh+"\n"+ke)
 .replace(/from '\.\/guiceConst';/,"from '"+url(constText)+"';")
 .replace("from './guiceGuaBian';","from '"+url(guaText)+"';");
const yingText=source(names[6]).replace("import { Gua8 } from '../../gua/GuaConst';",qua)
 .replace("from './guiceConst';","from '"+url(constText)+"';")
 .replace("from './guiceGuaBian';","from '"+url(guaText)+"';")
 .replace("from './guiceDuanfa';","from '"+url(duanText)+"';");
const fangText=source(names[7]).replace("from './guiceDuanfa';","from '"+url(duanText)+"';");
const jiaziText=source(names[12]);
const dingText=source(names[11]).replace("from './guiceConst';","from '"+url(constText)+"';")
 .replace("from './guiceJiaziShu';","from '"+url(jiaziText)+"';")
 .replace("from './guiceEngine';","from '"+url(eText)+"';");
const lishiText=source(names[10]).replace("from './guiceConst';","from '"+url(constText)+"';");
const qiFa=[{key:"time"},{key:"baoshu"},{key:"wushu"},{key:"shengyin"},{key:"zizhan"},
 {key:"zhangchi"},{key:"chicun"},{key:"weiren"},{key:"ziji"},{key:"dongwu"},{key:"jingwu"},{key:"duanfa"}];
const settingsText=source(names[9]).replace("from './core/guiceQiGua';","from '"+url("export const QI_GUA_FA="+JSON.stringify(qiFa)+";")+"';")
 .replace("from './core/guiceConst';","from '"+url(constText)+"';")
 .replace("from './core/guiceJiaziShu';","from '"+url(jiaziText)+"';");
const panText=source(names[8]).replace("from './guiceEngine';","from '"+url(eText)+"';")
 .replace("from './guiceGuaBian';","from '"+url(guaText)+"';")
 .replace("from './guiceDuanfa';","from '"+url(duanText)+"';")
 .replace("from './guiceShiYing';","from '"+url(yingText)+"';")
 .replace("from './guiceDading';","from '"+url(dingText)+"';")
 .replace("from './guiceLishi';","from '"+url(lishiText)+"';")
 .replace("from './guiceShiFang';","from '"+url(fangText)+"';")
 .replace("from '../guiceSchools';","from '"+url(settingsText)+"';")
 .replace("import { Gua64 } from '../../gua/GuaConst';",guaDefs);
const snapshotText=source("guice/guiceSnapshot.js").replace("from './guiceSchools';","from '"+url(settingsText)+"';");
const exec=async t=>import(url(t));
(async()=>{
 const [duan,ying,fang,pan,cn,gu,setting,snapshot]=await Promise.all(
  [duanText,yingText,fangText,panText,constText,guaText,settingsText,snapshotText].map(exec));
 let seed=0x20261012;
 const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296};
 const ri=(a,b)=>a+Math.floor(rnd()*(b-a+1));
 const guas=["乾","兑","离","震","巽","坎","艮","坤"];
 const months=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
 const methods={duanfa:["tiYongShengKe","guaQi","qingZhongCiXu","siweiShengKe","shuQuanKongQue","zhuKeSuan","duanfa"],
 shiying:["autoYing","shiYing"],shifang:["fangYing","shiFang"],pan:["buildGuicePan"],
 settings:["schoolNeeds","applyPreset","setOption","normalizeGuiceSettings","getGuiceOptionsKey","qiguaFaInputs"],
 snapshot:["buildGuiceSnapshotText"]};
 const modules={duanfa:duan,shiying:ying,shifang:fang,pan,settings:setting,snapshot};
 const cases=[];
 const add=(family,method,args)=>{
  const got=modules[family][method](...args);
  cases.push({family,method,args,expected:JSON.parse(JSON.stringify(got===undefined?null:got))});
 };
 const caseset=[
  {school:"default",qiguaFa:"time",yanshuFa:"ce",jiGongMode:"ganrou",qiguaShu:"xiantian",shenSha:false,shiFang:false,shuXi:"zhouyi",dadingTable:"xinyifawei",shiyingSet:"xinyifawei"},
  {school:"default",qiguaFa:"baoshu",yanshuFa:"gui",jiGongMode:"wuKun",qiguaShu:"houtian",shenSha:true,shiFang:true,shuXi:"zhouyi",dadingTable:"dading",shiyingSet:"rizhen"},
  {school:"dading",qiguaFa:"zizhan",yanshuFa:"gui",jiGongMode:"wuGen",qiguaShu:"jiuchou",shenSha:true,shiFang:true,shuXi:"zhouyi",dadingTable:"xinyifawei",shiyingSet:"meihua"},
  {school:"meihua",qiguaFa:"chicun",yanshuFa:"ce",jiGongMode:"ganrou",qiguaShu:"houtian",shenSha:true,shiFang:true,shuXi:"meihua",dadingTable:"dading",shiyingSet:"meihua"},
 ];
 const validPillars=[["丙申","丙申","癸亥","己未"],["甲子","乙丑","丙寅","丁卯"],["丁丑","壬子","乙亥","壬戌"]];
 for(let i=0;i<512;i++){
  const up=guas[i%8],lo=guas[(i*5+2)%8],dy=i%6+1,month=months[i%12];
  const siwei=["千","百","十","零"].map((wei,k)=>({wei,gua:guas[(k+i)%8],empty:(k+i)%7===0,borrowed:(k+i)%7===0?"无千借十":null}));
  const conf=caseset[i%caseset.length];
  const ctx={year:1991+i%72,monthZhi:month,dayGan:"甲",yearZhi:month,
    fangKey:["E","N","SE","NW","SW","S","W","NE",""][i%9],
    askEvent:"问事业",pillars:validPillars[i%3]};
  const gua={up,lo,dongYao:dy,fa:"time",steps:[{label:"上卦",value:up}]};
  const info={gua,ctx,settings:conf,shiyingInputs:i%3===0?{fang:"东",ri:"丙",wu:"门"}:{}};
  add("duanfa","tiYongShengKe",[up,lo]);
  add("duanfa","guaQi",[up,month]);
  add("duanfa","qingZhongCiXu",[up,lo,dy]);
  add("duanfa","siweiShengKe",[siwei]);
  add("duanfa","shuQuanKongQue",[siwei]);
  add("duanfa","zhuKeSuan",[up,lo,dy]);
  add("duanfa","duanfa",[{up,lo,dongYao:dy,monthZhi:month,siwei}]);
  add("shiying","autoYing",[up,lo,dy]);
  add("shiying","shiYing",[{up,lo,dongYao:dy,set:conf.shiyingSet,inputs:info.shiyingInputs}]);
  add("shifang","fangYing",[up,ctx.fangKey]);
  add("shifang","shiFang",[{tiGua:up,fangKey:ctx.fangKey,shuXi:conf.shuXi,shenSha:conf.shenSha}]);
  add("pan","buildGuicePan",[info]);
  if(i%8===0)add("snapshot","buildGuiceSnapshotText",[pan.buildGuicePan(info),{timeLines:["原始交节依据"]}]);
  if(i%6===0){
   add("settings","schoolNeeds",[conf]);
   add("settings","getGuiceOptionsKey",[conf]);
   add("settings","normalizeGuiceSettings",[conf]);
   add("settings","setOption",[conf,["shuXi","shiFang","shenSha","yanshuFa"][i%4],["meihua",true,false,"gui"][i%4]]);
   add("settings","applyPreset",[["meihua","dading","zhouyishu","default"][i%4],conf]);
   add("settings","qiguaFaInputs",[conf.qiguaFa]);
  }
 }
 for(const item of [null,{},{"school":"broken","yanshuFa":"wrong","qiguaShu":"invalid","shiyingSet":"unknown","addHour":true}, {shuXi:"meihua",shiFang:true,shenSha:true}]){add("settings","normalizeGuiceSettings",[item]);add("settings","schoolNeeds",[item]);add("settings","getGuiceOptionsKey",[item])}
 for(const method of ["time","baoshu","wushu","shengyin","zizhan","zhangchi","chicun","weiren","ziji","dongwu","jingwu","duanfa","unknown"]){add("settings","qiguaFaInputs",[method])}
 const sourceConst={
  guas:gu.Gua8||JSON.parse(JSON.stringify(guas.map((name,i)=>({name,elem:["金","金","火","木","木","水","土","土"][i]})))),
  Gua64:JSON.parse(JSON.stringify((await exec(guaDefs)).Gua64.map(x=>({name:x.name,value:x.value})))),
  WUXING_SHENG:(await exec(sh)).WUXING_SHENG,
  WUXING_KE:(await exec(ke)).WUXING_KE,
  TIYONG_SHENGKE:cn.TIYONG_SHENGKE,TIYONG_QINGZHONG:cn.TIYONG_QINGZHONG,
  GUA_QI_WANG:cn.GUA_QI_WANG,GUA_QI_SHUAI:cn.GUA_QI_SHUAI,SIJI_ZHI:cn.SIJI_ZHI,
  SIWEI_XIANG:cn.SIWEI_XIANG,SHIYING_SETS:cn.SHIYING_SETS,
  ZHEN_SHENG_ZHEN_KE:duan.ZHEN_SHENG_ZHEN_KE,ZHEN_SHENG_ZHEN_KE_ZE:duan.ZHEN_SHENG_ZHEN_KE_ZE,DONG_JING_ZE:duan.DONG_JING_ZE,
  FANG_WEI:fang.FANG_WEI,SHI_FANG_SHEN_SHA_NAMES:fang.SHI_FANG_SHEN_SHA_NAMES,
  DEFAULT_GUICE_SETTINGS:setting.DEFAULT_GUICE_SETTINGS,
  GUICE_PRESETS:setting.GUICE_PRESETS,
  QIGUA_FA_INPUTS:setting.QIGUA_FA_INPUTS
 };
 const out=path.resolve(__dirname,"../web/src-tauri/test-data");
 fs.writeFileSync(path.join(out,"guice-full-remainder-original-source-constants.json"),
  JSON.stringify({meta:{originalFiles:hash,kind:"unmodified original static constants, not precomputed function results"},data:sourceConst}));
 fs.writeFileSync(path.join(out,"guice-full-remainder-original-source-oracle.json"),
  JSON.stringify({meta:{originalFiles:hash,sourceExecuted:true,methods,methodCount:Object.values(methods).flat().length,cases:cases.length},cases}));
 console.log("Unmodified Windows Guice remainder source:",Object.values(methods).flat().length,"functions,",cases.length,"cases");
})().catch(e=>{console.error(e.stack);process.exitCode=1});
