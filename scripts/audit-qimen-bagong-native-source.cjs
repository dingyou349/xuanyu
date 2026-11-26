#!/usr/bin/env node
// Non-Cargo static source audit for candidate eight-palace Rust migration.
// Text dictionary exactness is checked by the sibling generation script.
// This is NOT equivalent to executing the Rust algorithms.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const js=fs.readFileSync(path.join(root,'web/src/platform/qimen/DunJiaBaGongRules.js'),'utf8');
const rs=fs.readFileSync(path.join(root,'web/src-tauri/src/qimen_bagong_native.rs'),'utf8');
const snapshots=require('node:zlib').gunzipSync(fs.readFileSync(path.join(root,'web/src-tauri/test-data/qimen-all-families-original-module-oracle.json.gz')));
const cases=JSON.parse(snapshots.toString('utf8')).cases;
const publicCases=cases.filter(c=>[0,1,2,3,4].includes(c.inputs?.options?.paiPanType));
const headings=['[起盘信息]','[全局速览]','[盘面要素]','[奇门演卦]',
 '[八宫详解]','[八宫克应]','[九宫方盘]','[旺相休囚死·月令能量]',
 '[六害总览]','[化解方案]','[八门化气大阵]','[用神分论]',
 '[财富七要]','[事业七要]','[恋爱姻缘]','[孤辰寡宿]'];
if(publicCases.length!==1650)throw Error('Unexpected public original sample count '+publicCases.length);
for(const [i,c] of publicCases.entries()){
 const text=c.snapshot;
 // Use whole physical heading lines. The source also contains an inline
 // reference "见[八宫详解]" *before* the actual [八宫详解] header.
 const lines=text.split('\n');
 const indices=headings.map(h=>lines.indexOf(h));
 if(indices.some((v,j)=>v<0||lines.lastIndexOf(headings[j])!==v)){
  throw Error('Missing/duplicated independent heading line '+i);
 }
 if(indices.some(v=>v<0)||indices.some((v,j)=>j>0&&v<=indices[j-1])){
  throw Error('Incomplete or misordered original 16-section snapshot '+i);
 }
}
const jsJi=js.split('function calcJiPatterns(')[1].split('function calcXiongPatterns(')[0];
const jsXiong=js.split('function calcXiongPatterns(')[1].split('function getFallbackText(')[0];
const rustRules=rs.split('pub fn patterns(')[1].split('pub struct PalaceDoctrines')[0];
const jsNames=t=>new Set([...t.matchAll(/addPattern\(out,\s*['"]([^'"]+)['"]\)/g)].map(x=>x[1]));
const rustNames=new Set([...rustRules.matchAll(/push\(&mut out,\s*["]([^"]+)["]\)/g)].map(x=>x[1]));
// Source xiong's six initial stem combinations are supplied via a loop in Rust.
const six=['青龙逃走','白虎猖狂','螣蛇夭矫','朱雀投江','太白火荧','荧入太白','年格','月格','日格','时格'];
for(const name of six){
 if(!rs.includes('"'+name+'"'))throw Error('Missing first-six negative pattern '+name);
 rustNames.add(name);
}
const missing=[...new Set([...jsNames(jsJi),...jsNames(jsXiong)])].filter(x=>!rustNames.has(x));
if(missing.length)throw Error('Source patterns not represented by native Rust '+missing.join(','));
console.log('Source original 16 DISTINCT HEADING LINES: '+publicCases.length+'/'+publicCases.length);
console.log('Windows Ji-pattern literal names='+jsNames(jsJi).size+', Xiong='+jsNames(jsXiong).size);
console.log('All source pattern names represented in Rust source: '+(missing.length===0?'yes':'no'));
console.log('No Rust build/test executed by this static audit.');
