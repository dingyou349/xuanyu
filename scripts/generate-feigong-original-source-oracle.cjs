// Real original Windows FeiGong JS body executions, no Rust-generated fixtures.
const fs=require("node:fs"),path=require("node:path"),crypto=require("node:crypto");
const b=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows",
 "local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","feigong");
const files=["core/feigongConst.js","core/feigongJu.js","core/feigongDuan.js","FeiGongMain.js"];
const rd=x=>fs.readFileSync(path.join(b,x),"utf8");
const hashes=Object.fromEntries(files.map(x=>[x,crypto.createHash("sha256").update(rd(x)).digest("hex")]));
const url=x=>"data:text/javascript;base64,"+Buffer.from(x).toString("base64");
const sourceConst=rd(files[0]);
const modConst=url(sourceConst);
const convert=x=>rd(x).replace(/from '\.\/feigongConst';/,"from '"+modConst+"';");
const juText=convert(files[1]),duanText=convert(files[2]);
(async()=>{
 const [C,J,D]=await Promise.all([import(modConst),import(url(juText)),import(url(duanText))]);
 const main=rd(files[3]);
 const snapshotSource=main.split("export function buildFeiGongSnapshotText(ju, opts){")[1].split("/** 无头重算")[0];
 if(!snapshotSource||!snapshotSource.includes("return out.join('\\n').trim();"))
  throw Error("Windows snapshot function source changed");
 const snapshotFunctionText="function buildFeiGongSnapshotText(ju, opts){"+snapshotSource;
 const snapshot=new Function("GAN","GONG_GUA","FANG_WEI_RING","BA_MEN_JI_XIONG",
   "YUAN_SHEN_JI_XIONG","mingGong","zhuKe","gongDuan","menDuan","shenDuan",
   "xingDuan","liuNian","liuYue","wuXingOf","shengKeRel","xingShenSunYi",
   "yingQi","shiXiangKey",snapshotFunctionText+"\nreturn buildFeiGongSnapshotText;")
   (C.GAN,C.GONG_GUA,C.FANG_WEI_RING,C.BA_MEN_JI_XIONG,C.YUAN_SHEN_JI_XIONG,
    J.mingGong,D.zhuKe,D.gongDuan,D.menDuan,D.shenDuan,D.xingDuan,
    J.liuNian,J.liuYue,D.wuXingOf,D.shengKeRel,D.xingShenSunYi,D.yingQi,D.shiXiangKey);
 const methods={ju:["resolveQiZhi","yuanShenMap","jianXingZhi","tianXingMap","tianGanMap",
   "xiuMenGong","baMenMap","buildJu","liuNian","liuYue","mingGong"],
 duan:["wuXingOf","shengKeRel","xingShenSunYi","wangXiang","liuHeOf",
  "liuChongOf","menDuan","shenDuan","xingDuan","tuiDuanText","zhuKe",
  "yingQi","shiXiangKey","gongDuan"],snapshot:["buildFeiGongSnapshotText"]};
 const modules={ju:J,duan:D,snapshot:{buildFeiGongSnapshotText:snapshot}},cases=[];
 const add=(f,m,args)=>{
  const got=modules[f][m](...args);
  cases.push({family:f,method:m,args,expected:JSON.parse(JSON.stringify(got===undefined?null:got))});
 };
 const Z=C.ZHI, G=C.GAN, MEN=C.BA_MEN, SHEN=C.YUAN_SHEN,XING=C.TIAN_XING;
 for(let i=0;i<144;i++){
  const z=Z[i%12],g=G[i%10],day=Z[(i*7+4)%12],ju=J.buildJu({zhi:z,dayGan:g,dayZhi:day});
  add("ju","resolveQiZhi",[{mode:["hour","manualZhi","manualNum","yearZhi"][i%4],
   hourZhi:z,zhi:Z[(i+2)%12],num:i+1,yearZhi:Z[(i+6)%12]}]);
  for(const meth of ["yuanShenMap","jianXingZhi","tianXingMap","tianGanMap","xiuMenGong","baMenMap"])add("ju",meth,[z]);
  add("ju","buildJu",[{zhi:z,dayGan:g,dayZhi:day}]);
  add("ju","liuNian",[{ju,dayZhi:day,gender:i%2?"female":"male",maxAge:[1,6,12,35,120][i%5]}]);
  add("ju","liuYue",[{ju,monthNum:i%12+1}]);
  add("ju","mingGong",[{ju,age:i%85+1,gender:i%2?"female":"male"}]);
  add("duan","wuXingOf",[i%2?g:day]);
  add("duan","shengKeRel",[i%3?g:Z[(i+3)%12],i%4?MEN[i%8]:"木"]);
  add("duan","xingShenSunYi",[i%2?"吉":"凶",["生我","克我","比和","我生","我克"][i%5]]);
  add("duan","wangXiang",[["金","木","水","火","土"][i%5],["春","夏","秋","冬","四季末"][i%5]]);
  add("duan","liuHeOf",[day]);add("duan","liuChongOf",[day]);
  add("duan","menDuan",[MEN[i%8]]);add("duan","shenDuan",[SHEN[i%12]]);
  add("duan","xingDuan",[XING[(i*7)%12],i%2?"yi":"zheng"]);
  add("duan","tuiDuanText",[i%13]);add("duan","zhuKe",[ju]);add("duan","yingQi",[ju]);
  add("duan","shiXiangKey",[["问财运生意","女婚姻","男子嗣","官司词讼","失物盗贼","路过"][i%6],
    {heKuiKoujing:i%2?"yi":"zheng"}]);
  add("duan","gongDuan",[ju,C.FANG_WEI_RING[i%8]]);
  if(i%6===0)add("snapshot","buildFeiGongSnapshotText",[ju,{askEvent:"求财，婚姻",
    mingAge:i+8,mingGender:i%2?"female":"male",liuYueMonth:i%12+1,
    koujing:i%2?"yi":"zheng",timeLines:["实际地方历时依据"]}]);
 }
 for(const z of ["",null,"未知","辛"]){
  add("ju","buildJu",[{zhi:z,dayGan:"无",dayZhi:"无"}]);
  add("ju","yuanShenMap",[z]);add("ju","jianXingZhi",[z]);add("ju","baMenMap",[z]);
 }
 for(const n of [0,5,9,10,11,15,20,25,30,35,40,45,55,65,70,75,80,95,110]){
  const ju=J.buildJu({zhi:Z[n%12]});for(const sex of ["female","male"])
   add("ju","mingGong",[{age:n,gender:sex,ju}]);
 }
 for(const a of ["","失物","女问财","求财","官非","男人功名","求生意","问婚"]){
  add("duan","shiXiangKey",[a,{heKuiKoujing:"yi"}]);
 }
 for(const k of ["金","火","土","水","木","无"]){
  for(const v of ["金","火","土","水","木","无"])add("duan","shengKeRel",[k,v]);
 }
 const srcConstants={};
 for(const [k,v]of Object.entries(C)){
  if(k==="default")continue;
  srcConstants[k]=v;
 }
 const output=path.resolve(__dirname,"../web/src-tauri/test-data");
 fs.writeFileSync(path.join(output,"feigong-original-source-constants.json"),JSON.stringify({meta:{originalFiles:hashes},data:srcConstants}));
 fs.writeFileSync(path.join(output,"feigong-original-source-oracle.json"),
   JSON.stringify({meta:{originalFiles:hashes,methods,methodCount:26,cases:cases.length},cases}));
 console.log("Feigong actual original Windows JS:",Object.values(methods).flat().length,
   "original funcs;",cases.length,"exact cases");
})().catch(e=>{console.error(e.stack);process.exitCode=1});
