/** Truly sourced StarQue year-column NaYin: baziLunarLocal.js makePillar
 * prioritizes lunar-javascript LunarUtil.NAYIN, falling back to ZWConst.NaYin.
 */
const fs=require("fs"),path=require("path"),Module=require("module");
const esbuild=require("../web/node_modules/esbuild");
const {LunarUtil}=require("../web/node_modules/lunar-javascript");
const root=path.resolve(__dirname,"..");
const file=path.join(root,".data/pc-build-spike/src/constants/ZWConst.js");
const code=esbuild.buildSync({entryPoints:[file],bundle:true,platform:"node",format:"cjs",write:false,logLevel:"silent"});
const mod=new Module(file,module);mod.filename=file;mod._compile(code.outputFiles[0].text,file);
const {NaYin}=mod.exports;
const gan="甲乙丙丁戊己庚辛壬癸".split("");
const zhi="子丑寅卯辰巳午未申酉戌亥".split("");
const entries=[],diff=[];
for(let i=0;i<60;i++){
 const gz=gan[i%10]+zhi[i%12];
 const original=LunarUtil.NAYIN?.[gz]||NaYin?.[gz]||"";
 if(!original||!"金木水火土".includes(original.slice(-1)))throw Error("Bad original naying "+gz);
 if(LunarUtil.NAYIN[gz]!==NaYin[gz])diff.push({yearPillar:gz,lunar:LunarUtil.NAYIN[gz],fallback:NaYin[gz]});
 entries.push({yearPillar:gz,nayin:original,element:original.slice(-1)});
}
const dest=path.join(root,"web/src-tauri/test-data/shusuan-heluo-year-nayin-original-source.json");
fs.writeFileSync(dest,JSON.stringify({provenance:"Exact original baziLunarLocal.js makePillar priority: lunar-javascript LunarUtil.NAYIN first, ZWConst.NaYin fallback",entries,differentSpellings:diff})+"\n");
console.log("Original StarQue year naying map",entries.length,"differs from fallback",diff.length,diff);
