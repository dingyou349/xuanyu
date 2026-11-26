/** Generate authentic 星阙 河洛理数 source output, not a fixture synthesized from Rust. */
const fs=require("fs"),path=require("path"),esbuild=require("../web/node_modules/esbuild"),Module=require("module");
const root=path.resolve(__dirname,"..");
const originalPath=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
const tiaowenPath=path.join(root,".data/pc-build-spike/src/utils/data/heluoTiaowen.json");
for(const f of [originalPath,tiaowenPath])if(!fs.existsSync(f))throw Error("Missing 星阙 source "+f);
const built=esbuild.buildSync({entryPoints:[originalPath],bundle:true,
   nodePaths:[path.join(root,"web/node_modules")],platform:"node",format:"cjs",write:false,logLevel:"silent"});
const sourceMod=new Module(originalPath,module);
sourceMod.filename=originalPath;sourceMod.paths=module.paths;
sourceMod._compile(built.outputFiles[0].text,originalPath);
const original=sourceMod.exports;
const verses=JSON.parse(fs.readFileSync(tiaowenPath,"utf8"));
const GAN=["甲","乙","丙","丁","戊","己","庚","辛","壬","癸"];
const ZHI=["子","丑","寅","卯","辰","巳","午","未","申","酉","戌","亥"];
const gz=(n)=>GAN[((n%10)+10)%10]+ZHI[((n%12)+12)%12];
const bitNames={};
for(let x=0;x<64;x++){
    const bits=Array.from({length:6},(_,i)=>x>>i&1);
    const {name}=original.linesToGua(bits);
    if(!name||!verses[name])throw Error("source 64 gua incomplete: "+x);
    bitNames[bits.join("")]=name;
}
const sourceData={bitNames,tiaowen:verses};
const ncase=[];
function normalized(request){
    const output=original.calculate(request);
    const daYun=original.daYun(output.xian,output.hou,request.birthYear);
    const years=[
      ...original.liuNian(daYun.xian[0],request.birthYear),
      ...original.liuNian(daYun.hou[0],request.birthYear,{step2:request.opts.liuNianStep2||"ying"}),
    ];
    const months=original.liuYue(years[0].lines,years[0].pos,{mode:request.opts.liuYueMode||"ying"});
    const days=original.liuRi(months[0].lines,months[0].pos);
    return {reading:output,daYun,years,months,days};
}
const years=[1804,1834,1850,1863,1864,1900,1923,1964,1984,2000,2003,2026,2043,2044,2050,2100,2224];
for(let i=0;i<960;i++){
    const birthYear=years[Math.floor(i/16)%years.length]+Math.floor(i/272)*3;
    const monthGz=gz(i*11+3),hourGz=gz(i*17+21);
    const request={
      fourPillars:{year:original.yearGanzhi(birthYear),month:monthGz,day:gz(i*13+8),hour:hourGz},
      gender:Math.floor(i/3)%2===0?"男":"女",hourZhi:hourGz[1],
      birthYear,monthZhi:monthGz[1],
      ...(i%5===0?{monthYangLing:Math.floor(i/5)%2===0}:{}),
      opts:{
        ziShuMode:i%2===0?"pair":"single",
        jiGongMode:Math.floor(i/2)%2===0?"manualSanYuan":"legacy",
        zhiZunEnabled:Math.floor(i/4)%2===0,
        pureGanKunVariant:Math.floor(i/8)%2===0?"current":"alt",
        liuNianStep2:Math.floor(i/16)%2===0?"ying":"sequential",
        liuYueMode:Math.floor(i/32)%2===0?"ying":"legacy"
      }
    };
    ncase.push({request,expected:normalized(request)});
}
const transformCases=[],yuanCases=[];
for(let n=0;n<64;n++){
    const lines=Array.from({length:6},(_,i)=>(n>>i)&1),name=bitNames[lines.join("")];
    for(let pos=1;pos<=6;pos++)for(const yangLing of [false,true])
       for(const zhiZunEnabled of [false,true]){
          transformCases.push({lines,name,pos,yangLing,zhiZunEnabled,
            expected:original.transformHoutian(name,lines,pos,yangLing,{zhiZunEnabled})});
       }
    for(const hourZhi of ZHI)for(const male of [false,true])
       for(const variant of ["current","alt"]){
          const table=original.NAME_TO_TRI[name];
          yuanCases.push({lines,hourZhi,male,variant,expected:original.yuanTang(
             lines,hourZhi,male,{up:table.up,low:table.low,
                yangLing:ZHI.indexOf(hourZhi)<6,pureGanKunVariant:variant})});
       }
}
const output={source:"Original 星阙 utils/heluoLocal.js calculate + daYun + liuNian + liuYue + liuRi",cases:ncase,transformCases,yuanCases};
const dir=path.join(root,"web/src-tauri/test-data");
fs.writeFileSync(path.join(dir,"shusuan-heluo-natal-original-oracle.json"),JSON.stringify(output)+"\n","utf8");
fs.writeFileSync(path.join(dir,"shusuan-heluo-source-names-and-texts.json"),JSON.stringify(sourceData)+"\n","utf8");
console.log("Original source:",ncase.length,"full natal+dy+year/month/day; transforms:",transformCases.length,"yuantang:",yuanCases.length);