/** Port the installed 3.13 129-year calculator with local civil-date adapters. */
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const source=process.env.HOROSA_ORIGINAL_SRC||path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const file=path.join(source,'utils/yearSystem129.js');
const replaceOnce=(body,from,to)=>{if(body.split(from).length!==2)throw new Error(`Expected one occurrence: ${from}`);return body.replace(from,to);};
let body=readFileSync(file,'utf8').replace(/\r\n/g,'\n');
body=replaceOnce(body,"import moment from 'moment';\nimport { birthMomentOfChart, civilDateOfMoment } from './civilMoment';",
 "import {civilBirthLocalDate,civilDateAfterLocalDays} from '../../../platform/calendar/civilBirthMoment';");
body=replaceOnce(body,"from '../constants/AstroConst'","from '../../../renderers/astroClassical/astroConst'");
body=replaceOnce(body,"from '../constants/AstroText'","from '../../../renderers/astroClassical/astroText'");
body=replaceOnce(body,'const birth = birthMomentOfChart(chartObj);','const birth = civilBirthLocalDate(chartObj);');
body=replaceOnce(body,"civilDateOfMoment(moment(birthMs).add(days, 'days'))",'civilDateAfterLocalDays(birthMs, days)');
const hash=createHash('sha256').update(readFileSync(file)).digest('hex');
const header=`// @ts-nocheck\n/**\n * 星阙 3.13 utils/yearSystem129.js；源文件 SHA-256 ${hash}。\n * 算法保持原版；常量、出生和民用日期改用本仓适配。\n * 重新生成：node scripts/ai-oracle/port-yearsystem129-v313.mjs\n */\n\n`;
writeFileSync(path.join(root,'web/src/ai/original/astro/yearSystem129.ts'),header+body);
console.log('Ported 129-year 3.13 source.');
