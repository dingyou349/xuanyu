// Extract literal UI option catalogs from the independently checked reference.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import path from 'node:path';
const directory=process.argv[2];
if(!directory)throw Error('Pass the v3.14 reference root');
const file=path.join(directory,'astrostudyui/src/utils/transformCharts.js');
const source=await readFile(file,'utf8');
const literal=name=>{
 const match=source.match(new RegExp(`export const ${name} = ([\\s\\S]*?);\\r?\\n`));
 if(!match)throw Error(`Missing ${name}`);
 return vm.runInNewContext(`(${match[1]})`,Object.create(null),{timeout:1000});
};
const groups=literal('TRANSFORM_GROUPS');
// The reference description says addition; its implemented formula subtracts.
groups.flatMap(group=>group.kinds).find(kind=>kind.value==='analogDeclinationBack').desc=
 '按黄经所在象限的基底减去 |赤纬|；基底依次为 180°、90°、360°、270°。';
const versions=literal('ZODIAC_VERSIONS');
if(groups.flatMap(group=>group.kinds).length!==33||versions.length!==19)throw Error('Unexpected reference catalog size');
const output=new URL('../../web/src/renderers/auxiliary/transform/transformCatalog.ts',import.meta.url);
await mkdir(new URL('.',output),{recursive:true});
await writeFile(output,`// v3.14.0 transformCharts.js SHA-256: ${createHash('sha256').update(source).digest('hex')}
// Labels and groups follow the reference; the declination-back description is
// corrected to match its subtraction formula. No runtime reference dependency.
export const TRANSFORM_GROUPS = ${JSON.stringify(groups,null,2)} as const;
export const ZODIAC_VERSIONS = ${JSON.stringify(versions,null,2)} as const;
`);
