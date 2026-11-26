import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';

const root=resolve(process.argv[2]||'');
if(!process.argv[2])throw Error('Pass the independent reference root');
const sourcePath='astrostudyui/src/components/help/AuxchartHelpDoc.js';
const bytes=await readFile(resolve(root,sourcePath));
const source=bytes.toString('utf8').replace(/\r\n/g,'\n');
const fragment=(start,end)=>{const a=source.indexOf(start),b=source.indexOf(end,a);if(a<0||b<0)throw Error(`Missing ${start}`);return source.slice(a,b).trimEnd();};
const fragments=[
  fragment('function shellSection(){','// ───────────────────────────── 卜卦盘'),
  fragment('function renderMundane(){','// ───────────────────────────── 巴比伦'),
  fragment('function renderBabylon(){','// ───────────────────────────── 书'),
];
const replacements=[
  ['function renderMundane(){','export function renderMundaneHelpV314(){'],
  ['function renderBabylon(){','export function renderBabylonHelpV314(){'],
  ['建置时刻候选 · 多盘对比','建置时刻候选'],
  ['同一条只灌一次,之后手动调时不会被反复覆盖','同一条只灌一次,之后手动调时不会被反复覆盖;世俗案例同时恢复保存时的周期表选项与年份,不会覆盖全局页面偏好'],
  ['表上转圈并写「按新选项重算中」,旧表淡显','显示「计算中」,旧表隐藏;失败时显示原因,可点「重试周期表」手动重试'],
  ['点「存为事件盘」后可在 AI 分析里按事件挂载;世俗盘按存档快照直读,没有重算路径,齿轮只能勾选纳入内容,判读口径请在本页调整后重存。导出段按盘型与所算内容增减,主要有:各盘型主段(世俗入宫、新月图、满月图、日食图、月食图、地区盘、行星周期、恒星派入境、吠陀世运、世运卜卦)、世运周期表、世俗宫义、定局 · 年主 / 盘主、入境骨架、地理分野、地区盘推运、角化、年之九主、世运问判,以及右栏各卡(年盘概要、四季入境盘、各盘判读、食族、时刻校正、天气占星、会合指示星、木土纪元、大年时代、Barbault 聚散指数等)与星盘通用段。',
   '点「存为事件盘」后可在 AI 分析里按事件挂载。行星周期会按案例的时间、地点和选项重算所选周期表;案例中的周期表选项与年份随案保存。正文包含已取得的世俗宫义、定局 · 年主、入境骨架、世运恒星和世运周期表,页面上计算出的相位格局也会随当前快照导出。未取得的结果不写入正文。导出内容设置中的「世运周期表」可单独勾选;改变选项、时刻或地点后须等新结果完成再导出。'],
  ['挂载齿轮可调派系与纪元显示(页面派系不落档,齿轮是唯一的持久入口)。导出段:起盘信息、七曜按宫、分至天狼星、位三法、行星神性、数理星历、吉日历、年历预测、天象实算、微黄道,其中几页的候选段缺省不勾,需要时在导出设置里勾上。',
   '页面派系与逐项覆盖保存在本机,自动挂载按当前页面偏好重算;显式指定的派系与纪元设置优先生效。导出包含起盘信息、七曜按宫、分至天狼星、位三法、行星神性、数理星历、吉日历、年历预测、微黄道和「天象实算」。四组天象表按同一出生时地计算,可在导出内容设置里单独勾选「天象实算」。实算历象未取数时明确说明,不估算朔望、食或 NA·KUR。'],
];
let body=fragments.join('\n\n');
for(const [from,to] of replacements){if(!body.includes(from))throw Error(`Missing adaptation ${from.slice(0,40)}`);body=body.replace(from,to);}
const prelude=`// @ts-nocheck\n// Independent reference chapters; documented UI and export adaptations are reversible in the fixture.\nimport HelpBook from './HelpBook';\nimport {Lead,Section,Tip,OptionTable,p,ul,li,kv} from './helpBookParts';\n\n`;
const suffix=`\n\nconst mundaneBook={title:'世俗盘 · 操作手册',groups:[{key:'mundane',label:'世俗占星',chapters:[{key:'mundane',label:'世俗盘',render:renderMundaneHelpV314}]}]};\nconst babylonBook={title:'巴比伦 · 操作手册',groups:[{key:'babylon',label:'巴比伦占星',chapters:[{key:'babylon',label:'巴比伦',render:renderBabylonHelpV314}]}]};\nexport function MundaneHelpDocV314(){return <HelpBook book={mundaneBook}/>;}
Object.assign(MundaneHelpDocV314,{book:mundaneBook});\nexport function BabylonHelpDocV314(){return <HelpBook book={babylonBook}/>;}
Object.assign(BabylonHelpDocV314,{book:babylonBook});\n`;
const output=prelude+body+suffix;
const sha=value=>createHash('sha256').update(value).digest('hex');
await writeFile('web/src/renderers/help/MundaneBabylonHelpV314.tsx',output);
await writeFile('web/tests/fixtures/mundane-babylon-help-v314-source.json',JSON.stringify({sourcePath,sourceSha256:sha(bytes),fragments,replacements,prelude,suffix,vendoredSha256:sha(output)},null,2)+'\n');
console.log('Ported complete mundane and Babylon chapters with reversible UI adaptations.');
