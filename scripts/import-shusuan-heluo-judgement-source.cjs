/** Real source-derived, not Rust output. Maps captured by exporting original JS constants. */
const fs=require("fs"),path=require("path"),esbuild=require("../web/node_modules/esbuild"),Module=require("module");
const root=path.resolve(__dirname,"..");
const original=path.join(root,".data/pc-build-spike/src/utils/heluoLocal.js");
const text=fs.readFileSync(original,"utf8");
const keys=["GAN_YUAN","ZHI_YUAN","GAN_FAN","ZHI_FAN","MONTH_HG","MONTH_FH",
 "NAJIA","MONTH_GUA","DAY_TI","XIAOXI_GUA","MONTH_NUM","SEASON",
 "GUA_WUXING","ERSHU_GRID","SEASON_RANGE","WANGSHUAI_TABLE"];
const built=esbuild.buildSync({
 stdin:{contents:text+"\nexport const __originalJudgementTables={"+keys.join(",")+"};",
   resolveDir:path.dirname(original),sourcefile:original,loader:"js"},
 platform:"node",format:"cjs",bundle:true,write:false,logLevel:"silent",
 nodePaths:[path.join(root,"web/node_modules")]
});
const mod=new Module(original,module);mod.filename=original;mod.paths=module.paths;
mod._compile(built.outputFiles[0].text,original);
const src=mod.exports;
const prior=JSON.parse(fs.readFileSync(path.join(root,
 "web/src-tauri/test-data/shusuan-heluo-natal-original-oracle.json"),"utf8"));
const cases=[];
for(let i=0;i<prior.cases.length;i+=2){
 const {request}=prior.cases[i];
 const chart=src.calculate(request);
 const termMode=(i/2)%4;
 const override=termMode===0?null:termMode===1?
   {hg:["坤","艮"],fh:["乾","兌"]}:termMode===2?
   {hg:["離"],fh:["坎"]}:{hg:[],fh:[]};
 const jg=src.judge(chart,request.fourPillars,request.monthZhi,override);
 const opts={
   season:["","春","夏","秋","冬","四季"][Math.floor(i/2)%6],
   nayin:["","金","火","土","木","水"][Math.floor(i/6)%6],
   sanhou:"源测试三候"+i
 };
 const extras=src.chartExtras(chart,request.fourPillars,request.monthZhi,jg,opts);
 const dy=src.daYun(chart.xian,chart.hou,request.birthYear);
 const segments=[dy.xian[0],dy.xian[3],dy.hou[0]].map(seg=>{
  return {lines:seg.lines,energy:src.periodEnergies(seg.lines,jg),
   liShu:src.periodLiShu(seg.lines,jg),
   relations:src.guaRelations(seg.lines,chart)};
 });
 const offset=[undefined,0,2697,2698,-2697][Math.floor(i/2)%5];
 const jiOpts=offset===undefined?{}:{huangdiOffset:offset};
 const want={
   judge:jg,extras,
   classify:src.classifyErShu(chart.tian,chart.di),
   zhong:src.zhongZong(chart.xian.lines,chart.xian.yuan),
   shun:src.shunFanShu(chart.tian,chart.di,chart.yangLing),
   seasonFit:src.seasonFit(chart.tian,chart.di,opts.season),
   mingGe:src.mingGe(chart,jg),shiJi:src.shiJi(chart,jg),
   jiNian:src.jiNian(request.birthYear,jiOpts),
   wangX:src.wangShuai(chart.xian.name,opts.season),
   wangH:src.wangShuai(chart.hou.name,opts.season),
   segments
 };
 cases.push({request:{chart, fourPillars:request.fourPillars,
   monthZhi:request.monthZhi,override,opts,jiOpts,birthYear:request.birthYear},
   expected:want});
}
const dir=path.join(root,"web/src-tauri/test-data");
fs.writeFileSync(path.join(dir,"shusuan-heluo-judgement-source-tables.json"),
 JSON.stringify(src.__originalJudgementTables)+"\n");
fs.writeFileSync(path.join(dir,"shusuan-heluo-judgement-original-oracle.json"),
 JSON.stringify({source:"Actual original 星阙 heluoLocal.js exported judgement functions",cases})+"\n");
console.log("Original fully computed 河洛 judge/extras/mingGe/shiJi + 3 per-case period facts:",cases.length);