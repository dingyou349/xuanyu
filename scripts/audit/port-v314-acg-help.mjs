// Extract the complete independent v3.14 map manual; preserve explicit, reviewable local adaptations.
import {readFile,open} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
if(!process.argv[2])throw Error('Pass the independent reference root');
const sourcePath='astrostudyui/src/components/help/AuxchartHelpDoc.js';
const bytes=await readFile(resolve(process.argv[2],sourcePath));
const source=bytes.toString('utf8').replaceAll('\r\n','\n');
const start=source.indexOf('function renderAcg(){'),end=source.indexOf('// ───────────────────────────── 重置盘',start);
if(start<0||end<0)throw Error('Missing map chapter');
const fragment=source.slice(start,end).trimEnd();
const replacements=[
  ['function renderAcg(){','export function renderAcgHelpV314(){'],
  ['左侧抽屉逐项勾选','抽屉逐项勾选'],
  ['右侧抽屉,查当前已选各线的含义','含义速查抽屉,查当前已选各线的含义'],
  ['<Section title="页面布局:顶栏(只放高频项)">','<Section title="页面布局:顶栏与手机操作栏">'],
  ['<Section title="表格与读数:落点分析">',`<Section title="数据表与缺失提示">
                <p style={p}>手机端底部操作栏提供「选线 / 图层 / 速查 / 更多」与地图缩放按钮,「更多」内保留投影、样式和宫制。图层抽屉中点「查看日食与气候带数据」可读食甚摘要、实线 / 虚线图例和气候带纬度表;表格可用键盘滚动,还可展开日食路径采样坐标。未取得有效路径时保留基础地图,明确提示缺失,并提供「重试日食路径」。隐藏地图页会暂停时间轴播放,不会在后台继续推进日期。</p>
            </Section>
            <Section title="表格与读数:落点分析">`],
  ['占星地图不能挂载到 AI 分析(没有可复算的文本快照)。在本页导出时,导出内容含本命盘各段与「占星地图」段:当前口径、已选各线、落点分析、日食与气候带摘要等,全部数字取自最近一次地图计算。',
   '占星地图不能挂载到 AI 分析。在本页导出时,导出内容含当前命盘参数、可取得的本命盘各段与「占星地图」段:当前口径、各行星角化线、落点分析、日食与气候带摘要等。全部数字取自当前命盘与最近一次地图计算;更换资料或计算未完成时不会导出旧图。'],
];
let body=fragment;
for(const [from,to] of replacements){if(body.split(from).length!==2)throw Error(`Ambiguous or missing adaptation ${from.slice(0,65)}`);body=body.replace(from,to);}
const prelude=`// @ts-nocheck
// Complete v3.14 reference chapter with declared local control and export adaptations.
import HelpBook from './HelpBook';
import {Lead,Section,Tip,OptionTable,p,ul,li,kv,card,ct} from './helpBookParts';

`;
const suffix=`

const book={title:'占星地图 · 操作手册',groups:[{key:'acg',label:'占星地图',chapters:[{key:'acg',label:'占星地图',render:renderAcgHelpV314}]}]};
export function AcgHelpDocV314(){return <HelpBook book={book}/>;}
Object.assign(AcgHelpDocV314,{book:book});
`;
const output=prelude+body+suffix;
const sha=value=>createHash('sha256').update(value).digest('hex');
async function write(file,text){let f;try{f=await open(file,'r+');}catch(e){if(e.code!=='ENOENT')throw e;f=await open(file,'wx');}try{const b=Buffer.from(text);await f.writeFile(b);await f.truncate(b.length);}finally{await f.close();}}
await write('web/src/renderers/help/AcgHelpV314.tsx',output);
await write('web/tests/fixtures/acg-help-v314-source.json',JSON.stringify({sourcePath,sourceSha256:sha(bytes),fragment,replacements,prelude,suffix,vendoredSha256:sha(output)},null,2)+'\n');
console.log('Ported the complete v3.14 map chapter with reversible UI adaptations.');
