const fs=require("fs"),path=require("path"),esbuild=require("../web/node_modules/esbuild");
const source=path.resolve(".data/pc-build-spike/src/utils/canpingLocal.js");
if(!fs.existsSync(source))throw new Error("星阙原始源码未挂载，拒绝生成模拟验收数据");
const buf=esbuild.buildSync({entryPoints:[source],bundle:true,write:false,platform:"node",format:"cjs",logLevel:"silent"});
const Module=require("module"),out=new Module("original-canping.js",module);out.filename=source;out.paths=module.paths;out._compile(buf.outputFiles[0].text,source);
const core=out.exports;
const stems=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"],branches=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const cases=[];
for(let i=0;i<96;i++){
  const yearGz=stems[i%10]+branches[i%12];
  const request={yearGz,monthBranch:branches[(i*7+3)%12],dayBranch:branches[(i*11+5)%12],
    hourBranch:branches[(i*9+8)%12],gender:i%2?"女":"男",method:i%3?"ming":"gu",
    dayunRule:["mingGongQiyun","mingGongOne","baziStyle"][i%3],
    qiyunAge:i%11+1,lunarMonth:i%12+1,lunarDay:i%29+1,
    liunianBranch:branches[(i*7)%12]};
  cases.push({request,expected:core.calculate(request)});
}
for(const yearGz of ["庚午","癸未","甲子","丙寅"]){
  const request={yearGz,monthBranch:"卯",dayBranch:"卯",hourBranch:"午",gender:"男",
    method:"ming",dayunRule:"baziStyle",qiyunAge:7,lunarMonth:2,lunarDay:19,
    baziYun:[{branch:"辰",ganzi:"甲辰",ageStart:8,ageEnd:17,startYear:1998,endYear:2007},
      {branch:"巳",ganzi:"乙巳",ageStart:18,ageEnd:27,startYear:2008,endYear:2017}]};
  cases.push({request,expected:core.calculate(request)});
}
const output=path.resolve("web/src-tauri/test-data/shusuan-canping-source-oracle.json");
fs.writeFileSync(output,JSON.stringify({source:"original 星阙 canpingLocal.js",cases},null,2)+"\n");
const annual=cases.slice(0,14).map(({request},i)=>{
 const opts={...request,birthYear:1980+i,startAge:1,endAge:36};
 return {request:opts,expected:core.liunianSeries(opts)};
});
fs.writeFileSync(path.resolve("web/src-tauri/test-data/shusuan-canping-annual-source-oracle.json"),
  JSON.stringify({source:"original 星阙 canpingLocal.js::liunianSeries",cases:annual},null,2)+"\n");console.log("Original JS oracle:",cases.length,"cases");