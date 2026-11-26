// Source-backed 金函日家奇门 oracle; Windows source function body remains untouched.
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const esbuild=require("../web/node_modules/esbuild"),ts=require("../web/node_modules/typescript"),Module=require("module");
const root=path.join(process.env.USERPROFILE,"Desktop","Horosa","Horosa-Web-App-comprehensively-improved-Windows","local","workspace","Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c","astrostudyui","src","components","dunjia");
const dataSrc=fs.readFileSync(path.join(root,"jinhanRiJia.js"),"utf8");
const calcFile=path.join(root,"DunJiaCalc.js"),calcSrc=fs.readFileSync(calcFile,"utf8");
const hash=buf=>crypto.createHash("sha256").update(buf).digest("hex");
const meta={originalFiles:{"jinhanRiJia.js":hash(dataSrc),"DunJiaCalc.js":hash(calcSrc)}};
const transformed=esbuild.transformSync(dataSrc,{loader:"js",format:"cjs",target:"node20"}).code;
const filename=path.join(root,"__source_jinhan.cjs");const mod=new Module(filename);
mod.filename=filename;mod.paths=module.paths;mod._compile(transformed,filename);
const {JINHAN_TABLE,JINHAN_DIRS,JINHAN_STAR_JI,JINHAN_DOOR_JI}=mod.exports;
const original=ts.createSourceFile(calcFile,calcSrc,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
function declaration(name){
 for(const node of original.statements){
  if(ts.isFunctionDeclaration(node)&&node.name?.text===name)
   return calcSrc.slice(node.getStart(original),node.getEnd()).replace(/^export\s+/,"");
  if(ts.isVariableStatement(node)){
   for(const decl of node.declarationList.declarations)
    if(decl.name.getText(original)===name&&decl.initializer)
     return calcSrc.slice(decl.initializer.getStart(original),decl.initializer.end);
  }
 }throw Error("Windows source declaration drift: "+name);
}
const vars=["PALACE_GRID","PALACE_NAME","JINHAN_DIR_TO_POS","JINHAN_MENPAI_OPTIONS"];
const globals=Object.fromEntries(vars.map(k=>[k,Function("return ("+declaration(k)+");")()]));
const fn=declaration("buildJinhanRiJiaPan");
const body=[
'const {JINHAN_TABLE,JINHAN_DIRS,JINHAN_STAR_JI,JINHAN_DOOR_JI,PALACE_GRID,PALACE_NAME,JINHAN_DIR_TO_POS,JINHAN_MENPAI_OPTIONS}=d;',
'const parseDateTime=(fields)=>({dateStr:fields.date.value,timeStr:fields.time.value});',
'const buildGanzhiForQimen=(_n,_d,opts)=>opts.verifiedGanzhi;',
'const resolveCurrentJieqi=(_n,_d,context)=>context.verifiedJieqi;',
'const dayJiaHalfYear=()=>null;',
'const isYangDunJieqi=(term)=>term==="冬至";',
'const getOptionLabel=(list,value)=>list.find(x=>x.value===value)?.label||"";',
fn,'return buildJinhanRiJiaPan;'].join("\n");
const sourceKernel=Function("d",body)({...mod.exports,...globals});
const GZ=Array.from({length:60},(_,i)=>"甲乙丙丁戊己庚辛壬癸"[i%10]+"子丑寅卯辰巳午未申酉戌亥"[i%12]);
for(const gz of GZ){
 const r=JINHAN_TABLE[gz];
 if(!r||r.yangDoors.length!==8||r.yinDoors.length!==8||r.yangStars.length!==8||r.yinStars.length!==8)
 throw Error("incomplete real Windows Jinhan 60x16 "+gz);
}
const cases=[];
for(const gz of GZ)for(const yang of [true,false])for(const menPai of ["book","shun"]){
 const options={verifiedGanzhi:{year:"甲子",month:"丙寅",day:gz,time:"戊午"},jinhanMenPai:menPai};
 const context={verifiedJieqi:yang?"冬至":"夏至"};
 const expected=sourceKernel({date:{value:"2026-01-01"},time:{value:"12:00:00"},zone:{value:"+08:00"}},null,options,context);
 if(!expected||expected.cells?.length!==9)throw Error("source fn invalid "+gz);
 cases.push({dayGz:gz,yang,menPai,expected});
}
const out=path.join(__dirname,"../web/src-tauri/test-data");
fs.writeFileSync(path.join(out,"qimen-jinhan-windows-original-source-tables.json"),
 JSON.stringify({meta,source:"unaltered original Windows jinhanRiJia.js",table:JINHAN_TABLE,dirs:JINHAN_DIRS,starJi:JINHAN_STAR_JI,doorJi:JINHAN_DOOR_JI}));
fs.writeFileSync(path.join(out,"qimen-jinhan-windows-original-function-oracle.json"),
 JSON.stringify({meta,source:"unaltered AST body buildJinhanRiJiaPan, controlled verified ganzhi/date/jieqi inputs",cases}));
console.log("original Windows Jinhan: "+cases.length+" real source function cases x 9 palaces, 60 day stems");
