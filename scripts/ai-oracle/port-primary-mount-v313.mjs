// Port only the installed reference's primary mount formatter and its PD helpers.
import {readFileSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..');
const original=process.env.HOROSA_ORIGINAL_SRC || path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src');
const read=file=>readFileSync(path.join(original,file),'utf8').replace(/\r\n/g,'\n');
const write=(name,text)=>writeFileSync(path.join(root,'web/src/ai/original/astro',name),text,'utf8');
const sync=read('utils/primaryDirectionSync.js');
write('primaryMountDirectionSync.ts',`// @ts-nocheck\n// Installed Starque 3.13 primaryDirectionSync; helper import redirected locally.\n${sync.replace("from './helper'", "from './helperShim'")}`);
const direct=read('components/direction/AstroDirectMain.js');
const notes=read('utils/astroAiSnapshot.js');
const noteBlock=notes.slice(notes.indexOf('\tprimarydirect: ['),notes.indexOf('\n\tzodialrelease:',notes.indexOf('\tprimarydirect: [')));
let body=direct.slice(direct.indexOf('const AI_EXPORT_PLANET_INFO ='),direct.indexOf('function buildFirdariaSnapshotText'));
body=body.replace('function buildPrimaryDirectSnapshotText(chartObj)', 'export function buildPrimaryDirectMountSnapshotText(chartObj)');
const header=`// @ts-nocheck\n// Installed Starque 3.13 AstroDirectMain primary table formatter, ported for automatic mounts.\nimport * as AstroConst from '../../../renderers/astroClassical/astroConst';\nimport * as AstroText from '../../../renderers/astroClassical/astroText';\nimport {splitDegree} from './primaryDirectSnapshot';\nimport {appendPlanetHouseInfoById} from './planetHouseInfo';\nimport {buildCurrentMomentLines} from './astroAiSnapshot';\nimport {parseDateTimeMs} from '../../../platform/calendar/dateTimeParse';\nimport {civilJdnOfYmd,gregJdnOfYmd} from '../../../platform/calendar/civilCalendar';\nimport {getPdMethodLabel,getPdTimeKeyLabel,PD_FRAME_LABELS,PD_FRAMEWORK_LABELS,PD_TYPE_LABELS,normalizePdType,pdTypeBaselineNote,pdStarPointText,pdExtraSettingLines,PD_SIGNIFICATOR_OPTIONS,PD_PROMISSOR_TYPE_OPTIONS,pdExtensionLabels,pdProjectionLabelWithGeometry,pdDisplayMethod,isPdExtensionPromissorId} from './primaryMountDirectionSync';\nconst AstroHelper={splitDegree};\nconst safeHelperLines=(fn,...args)=>typeof fn==='function'?fn(...args):[];\nconst readPdSphereStamp=()=>null;\nfunction civilInstantMsOfStr(value){\n const ms=parseDateTimeMs(value),m=/^(-?\\d{1,5})-(\\d{1,2})-(\\d{1,2})/.exec(value);\n if(!m||!Number.isFinite(ms))return ms;\n const [y,mo,d]=m.slice(1).map(Number);\n return ms+(civilJdnOfYmd(y,mo,d)-gregJdnOfYmd(y,mo,d))*86400000;\n}\nconst primaryNotes={\n${noteBlock}\n};\nfunction buildMethodNoteLines(key){const a=primaryNotes[key];return Array.isArray(a)&&a.length?['[方法说明]',...a,'']:[];}\n`;
write('primaryDirectMountSnapshot.ts',header+body);
