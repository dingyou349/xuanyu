/** Copy the 3.13 reference Balbillus and year table with documented local adapters. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const source=process.env.HOROSA_ORIGINAL_SRC||path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const out=path.join(root,'web/src/ai/original/astro');
const read=rel=>readFileSync(path.join(source,rel),'utf8').replace(/\r\n/g,'\n');
const hash=rel=>createHash('sha256').update(readFileSync(path.join(source,rel))).digest('hex');
const replaceOnce=(text,oldValue,newValue)=>{
 if(text.split(oldValue).length!==2)throw new Error(`Expected one occurrence: ${oldValue}`);
 return text.replace(oldValue,newValue);
};
let body=read('utils/balbillus.js');
body=replaceOnce(body,"import moment from 'moment';\nimport { birthMomentOfChart, civilDateOfMoment } from './civilMoment';",
 "import {civilBirthLocalDate,civilDateAfterLocalDays} from '../../../platform/calendar/civilBirthMoment';");
body=replaceOnce(body,"from '../constants/AstroConst'","from '../../../renderers/astroClassical/astroConst'");
body=replaceOnce(body,"from '../constants/AstroText'","from '../../../renderers/astroClassical/astroText'");
body=replaceOnce(body,'return birthMomentOfChart(chartObj);','return civilBirthLocalDate(chartObj);');
body=replaceOnce(body,"return civilDateOfMoment(moment(ctx.birthMs).add(days, 'days'));   // 民用历日期标签(1582 以前儒略历)",
 'return civilDateAfterLocalDays(ctx.birthMs, days);   // 民用历日期标签(1582 以前儒略历)');
const header=`// @ts-nocheck\n/**\n * 星阙 3.13 utils/balbillus.js；源文件 SHA-256 ${hash('utils/balbillus.js')}。\n * 常量和算法保持原版；出生与日期标签改用本仓 civilBirthMoment，常量与快照助手改为本仓模块。\n * 重新生成：node scripts/ai-oracle/port-balbillus-v313.mjs\n */\n\n`;
writeFileSync(path.join(out,'balbillus.ts'),header+body);
let yearTable=read('utils/timeLordYears.js');
yearTable=replaceOnce(yearTable,'export function timeLordYearDays(key){','export function timeLordYearDays(key: string){');
yearTable=replaceOnce(yearTable,'TIME_LORD_YEAR_TYPES[key]','TIME_LORD_YEAR_TYPES[key as keyof typeof TIME_LORD_YEAR_TYPES]');
writeFileSync(path.join(out,'timeLordYears.ts'),`// 星阙 3.13 utils/timeLordYears.js，SHA-256 ${hash('utils/timeLordYears.js')}；仅补充 TypeScript 参数类型。\n`+yearTable);
console.log('Updated Balbillus 3.13 and the shared year table.');
