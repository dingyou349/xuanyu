// Reproducible, reversible v3.14 ACG source adaptations. Does not touch user data.
// Usage: node scripts/audit/port-v314-acg-layers.mjs <reference-root>
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
if(!process.argv[2])throw Error('Pass the reference root');
const src=path.resolve(process.argv[2],'astrostudyui/src');
const dest=path.join(root,'web/src/platform/acg');
const old=JSON.parse(await fs.readFile(path.join(root,'web/tests/fixtures/acg-original-source-oracle.json'),'utf8')).meta;
const glass=JSON.parse(await fs.readFile(path.join(root,'web/tests/fixtures/acg-glassy-source-overrides.json'),'utf8'));
const sha=s=>createHash('sha256').update(s).digest('hex');
// Preserve existing Windows source ACLs rather than replacing/truncating on open.
async function writeText(file,text){
  if(process.platform==='win32'){
    execFileSync('python',['-X','utf8','-c',"import sys; from pathlib import Path; p=Path(sys.argv[1]); f=p.open('r+b' if p.exists() else 'xb'); b=sys.stdin.buffer.read(); f.write(b); f.truncate(); f.close()",file],{input:Buffer.from(text,'utf8')});
    return;
  }
  let handle;
  try{handle=await fs.open(file,'r+');}catch(error){if(error.code!=='ENOENT')throw error;handle=await fs.open(file,'wx');}
  try{const bytes=Buffer.from(text,'utf8');await handle.writeFile(bytes);await handle.truncate(bytes.length);}finally{await handle.close();}
}
const oldMap=await fs.readFile(path.join(dest,'AcgD3Map.jsx'),'utf8');
const theme=s=>s.slice(s.indexOf('const THEMES = {'),s.indexOf('\n};',s.indexOf('const THEMES = {'))+3);
// Preserve this project's existing business palette. Only the two new overlay
// roles consume the current application tokens; labels keep the text token.
const mapTheme=theme(oldMap).replaceAll('\r\n','\n')
  .replace(/paran: ('[^']*') \}/g,"paran: $1, eclipse: 'var(--xy-accent)', climes: 'var(--xy-gold)' }");
const names={
  'AstroAcg.jsx':'components/acg/AstroAcg.js',
  'AcgD3Map.jsx':'components/acg/AcgD3Map.js',
  'acgSnapshot.js':'utils/acgSnapshot.js',
  'acgLayers.js':'utils/acgLayers.js',
  'acgLabelClamp.js':'components/acg/acgLabelClamp.js',
  'deferredResizeObserver.js':'utils/deferredResizeObserver.js',
};
const files={};
const pending=[];
for(const [name,source] of Object.entries(names)){
  const original=await fs.readFile(path.join(src,source),'utf8');
  let body=original;
  const nl=original.includes('\r\n')?'\r\n':'\n';
  const ops=[];
  const sub=(from,to,count=1)=>{
    from=from.replaceAll('\r\n','\n').replaceAll('\n',nl);
    to=to.replaceAll('\r\n','\n').replaceAll('\n',nl);
    const actual=body.split(from).length-1;
    if(actual!==count)throw Error(`${name}: expected ${count}, found ${actual}: ${from.slice(0,90)}`);
    body=body.split(from).join(to);ops.push({op:'sub',from,to,count});
  };
  for(const op of old.files[name]?.normalizations||[])sub(op.from,op.to,op.count);
  if(name==='AstroAcg.jsx'){
    for(const op of glass.AstroAcg.normalizations)sub(op.from,op.to,op.count);
    sub("from '../../utils/civilMoment'","from './acgCivilMoment.js'");
    sub("from '../../utils/acgLayers'","from './acgLayers.js'");
    sub("import XQIcon from '../xq-icons';","import { Pause, Play } from 'lucide-react';\nimport AcgLayerData from './AcgLayerData.jsx';");
    sub('<XQIcon name="pause" />','<Pause size={14} aria-hidden="true" />');
    sub('<XQIcon name="play" />','<Play size={14} aria-hidden="true" />');
    sub('var(--horosa-text-secondary)','var(--xy-text-secondary)');
    sub('var(--horosa-surface, rgba(0,0,0,0.6))','var(--xy-surface)');
    sub('var(--horosa-accent, #b8860b)','var(--xy-accent)',2);
    sub("], (v) => this.setState({ climesObliquity: v }, this.syncSnapshotUi))) : null}",
      "], (v) => this.setState({ climesObliquity: v }, this.syncSnapshotUi))) : null}\n\t\t\t\t\t\t\t<AcgLayerData data={s.acgData} eclipseMode={s.eclipse} climes={s.climes} climesObliquity={s.climesObliquity}\n\t\t\t\t\t\t\t\tpending={s.mapPending || s.acgLoading} error={s.eclipseError || (s.eclipse !== 'off' && s.mapError ? `日食路径计算失败：${s.mapError}` : '')} onRetry={() => this.requestAcg(this.genParams())} />");
  }
  if(name==='AcgD3Map.jsx'){
    sub("from './acgLabelClamp'","from './acgLabelClamp.js'");
    sub("from '../../utils/deferredResizeObserver'","from './deferredResizeObserver.js'");
    sub("from '../../utils/acgLayers'","from './acgLayers.js'");
    sub(theme(original),mapTheme);
    sub(".attr('fill', th.geo.climes).style('stroke', 'none').style('font-weight', 600)",".attr('fill', 'var(--xy-text)').style('stroke', 'none').style('font-weight', 600)");
    sub('if (this.hostRef.current) this.ro.observe(this.hostRef.current);','if (this.ro && this.hostRef.current) this.ro.observe(this.hostRef.current);');
    sub('const obliquity = data && data.meta ? data.meta.obliquity : null;',
      "const obliquity = data && data.meta ? data.meta.obliquity : null;\n\t\tif (this.props.climesObliquity !== 'ptolemy' && !(Number.isFinite(obliquity) && obliquity > 0 && obliquity < 90)) return;");
    sub("\t\t\tconst lon = (row.band || 0) % 2 ? -172 : -112;\n\t\t\tconst xy = this.projection([lon, row.lat]);",
      "\t\t\tconst preferred = (row.band || 0) % 2 ? -172 : -112;\n\t\t\tconst center = this.projection.invert([this.size.w / 2, this.size.h / 2]);\n\t\t\tconst candidates = [preferred];\n\t\t\tif (center) { candidates.push(center[0] + ((row.band || 0) % 2 ? -35 : 20), center[0]); }\n\t\t\tconst lon = candidates.map(v => ((v + 540) % 360) - 180).find(v => this.path({ type: 'Point', coordinates: [v, row.lat] }));\n\t\t\tif (lon === undefined) return;\n\t\t\tconst xy = this.projection([lon, row.lat]);");
    sub("\t\tconst xy = this.projection([e.greatest.lon, e.greatest.lat]);\n\t\tif (xy && isFinite(xy[0]) && isFinite(xy[1])) {",
      "\t\tconst visible = this.path({ type: 'Point', coordinates: [e.greatest.lon, e.greatest.lat] });\n\t\tconst xy = visible && this.projection([e.greatest.lon, e.greatest.lat]);\n\t\tif (xy && isFinite(xy[0]) && isFinite(xy[1])) {");
  }
  if(name==='acgSnapshot.js')sub("from './acgLayers'","from './acgLayers.js'");
  if(name==='acgLayers.js')sub("from './astroClassicalDerived'","from '../../renderers/astroClassical/astroClassicalDerived.js'");
  const header=`/* [vendored-acg] 星阙 v3.14 地图图层\r\n * 原版路径: ${source}\r\n * 原版 sha256: ${sha(original)}\r\n * 本地主题、组件与可访问性适配逐条记录于 acg-v314-layers-source.json。\r\n */\r\n${old.bodyMark}`;
  const text=header+body;
  // Verify the exact inverse before writing anything.
  let reverse=body;
  for(const op of [...ops].reverse()){
    if(reverse.split(op.to).length-1!==op.count)throw Error(`${name}: inverse count ${op.to.slice(0,60)}`);
    reverse=reverse.split(op.to).join(op.from);
  }
  if(reverse!==original)throw Error(`${name}: inverse content differs`);
  files[name]={source,kind:name.endsWith('.jsx')?'jsx-normalized':'js',originalSha256:sha(original),vendoredSha256:sha(text),normalizations:ops};
  pending.push([path.join(dest,name),text]);
}
for(const [file,text] of pending)await writeText(file,text);
// v3.14 corrects the shared sixth climate's name. Keep one shared band table
// for the classical page and ACG rather than forking it inside the map.
const derivedFile=path.join(root,'web/src/renderers/astroClassical/astroClassicalDerived.js');
let derived=await fs.readFile(derivedFile,'utf8');
const oldCity="cityEn: 'Borysthenes', cityCn: '博里斯提尼斯(中本都)'";
const newCity="cityEn: 'Middle Pontus', cityCn: '中本都'";
if(derived.includes(oldCity)){
  if(derived.split(oldCity).length!==2)throw Error('Shared band city is ambiguous');
  derived=derived.replace(oldCity,newCity).replace('归一化 6 处声明变更','归一化 7 处声明变更');
  await writeText(derivedFile,derived);
}
if(!derived.includes(newCity))throw Error('Unexpected shared climate table');
const registryPath=path.join(root,'web/tests/fixtures/astro-classical-original-source-oracle.json');
const registry=await fs.readFile(registryPath,'utf8');
const parsed=JSON.parse(registry);
const entry=parsed.meta.files['astroClassicalDerived.js'];
if(!entry.normalizations.some(o=>o.from===oldCity))entry.normalizations.push({op:'sub',from:oldCity,to:newCity,count:1});
entry.vendoredSha256=sha(derived);
// Replace exactly one JSON entry, leaving the large independent oracle intact.
const marker='"astroClassicalDerived.js":';
const markerAt=registry.indexOf(marker);
if(markerAt<0||registry.indexOf(marker,markerAt+marker.length)>=0)throw Error('Shared source registry entry is ambiguous');
const start=registry.indexOf('{',markerAt+marker.length);
let depth=0,string=false,escaped=false,end=-1;
for(let i=start;i<registry.length;i++){
  const c=registry[i];
  if(string){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')string=false;}
  else if(c==='"')string=true;else if(c==='{')depth++;else if(c==='}'&&--depth===0){end=i+1;break;}
}
if(end<0)throw Error('Unclosed shared source registry');
const indent=registry.slice(registry.lastIndexOf('\n',markerAt)+1,markerAt);
const registryNl=registry.includes('\r\n')?'\r\n':'\n';
const serialized=JSON.stringify(entry,null,1).replaceAll('\n',registryNl+indent);
await writeText(registryPath,registry.slice(0,start)+serialized+registry.slice(end));
const shims={};
for(const name of ['acgCivilMoment.js','moment.js','AcgLayerData.jsx','acg-layer-data.css'])shims[name]={source:null,kind:'mobile-shim',originalSha256:null,
  sha256:sha(await fs.readFile(path.join(dest,name))),note:name.includes('LayerData')||name.endsWith('.css')?'Local keyboard-readable overlay data and non-color legend.':'Local historical date-control adapter, checked against untouched v3.14 civilMoment.'};
await writeText(path.join(root,'web/tests/fixtures/acg-v314-layers-source.json'),JSON.stringify({basis:'v3.14 source with reversible local UI/theme adaptations',files,shims},null,2)+'\n');
console.log(`Ported ${pending.length} files, all exact inverses verified.`);
