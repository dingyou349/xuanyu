// Capture full synthetic /liureng/runyear responses from the already-running
// reference Java service. Signature settings are used only in memory.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from '../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const reference = process.env.HOROSA_REFERENCE_ROOT || path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = '([^']*)'`).exec(constants)?.[1];
  if (!value) throw Error(`Missing reference setting ${name}`);
  return value;
};
const bundle = await build({ stdin: { contents: `export { decryptRSA } from ${JSON.stringify(path.join(ui, 'utils/rsahelper'))};`, resolveDir: ui, sourcefile: 'liureng-runyear-oracle.js' }, bundle: true, platform: 'node', format: 'cjs', write: false, logLevel: 'silent' });
const mod = new Module(path.join(root, 'liureng-runyear-oracle.cjs'));
mod.filename = path.join(root, 'liureng-runyear-oracle.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);

const base = {date:'1990-05-18',time:'16:30:25',zone:'+08:00',lat:'39n54',lon:'116e24',timeAlg:1};
const cases = [];
function add(id, changes = {}, omit = []) {
  const request = {...base,...changes};
  for (const key of omit) delete request[key];
  cases.push({id,request});
}
add('basic-male',{guaYearGanZi:'甲辰'});
add('basic-female',{guaYearGanZi:'甲辰',gender:false});
add('explicit-surrounding-text',{guaYearGanZi:'占年【甲辰】流年'});
add('explicit-traditional-punctuation',{guaYearGanZi:'甲辰年'});
add('first-valid-pair-takes-precedence',{guaYearGanZi:'甲辰与乙巳',guaDate:'2025-03-01'});
add('invalid-cycle-ganzi-normalized',{guaYearGanZi:'甲丑'});
add('invalid-cycle-ganzi-with-date',{guaYearGanZi:'甲丑',guaDate:'2024-05-01'});
add('invalid-text-with-date',{guaYearGanZi:'无效',guaDate:'2024-05-01'});
add('missing-ganzi-and-date');
add('automatic-gua-year',{guaDate:'2024-05-01'});
add('birth-before-lichun',{date:'1990-02-03',time:'12:00:00',guaDate:'2024-05-01'});
add('birth-after-lichun',{date:'1990-02-05',time:'12:00:00',guaDate:'2024-05-01'});
add('gua-before-lichun',{date:'1990-05-18',guaDate:'2024-02-04',guaTime:'15:00:00'});
add('gua-after-lichun',{date:'1990-05-18',guaDate:'2024-02-04',guaTime:'18:00:00'});
add('older-than-sixty',{date:'1940-05-18',guaDate:'2024-05-01'});
add('older-than-one-hundred-twenty',{date:'1890-05-18',guaDate:'2024-05-01'});
add('gua-before-birth',{date:'2024-05-18',guaDate:'1990-05-01'});
add('exact-half-cycle-tie',{date:'1990-05-18',guaDate:'2020-05-01',guaYearGanZi:'庚午'});
add('explicit-cycle-without-date',{date:'1990-05-18',guaYearGanZi:'庚午'});
add('bce-negative-dates',{date:'-300-07-05',guaDate:'-200-07-05',guaAd:-1});
add('bce-explicit-ad',{date:'300-07-05',ad:-1,guaDate:'200-07-05',guaAd:-1});
add('cross-era',{date:'-50-06-01',ad:-1,guaDate:'50-06-01',guaAd:1});
add('negative-gua-overridden-ad',{date:'1990-05-18',guaDate:'-2024-05-01',guaAd:1});
add('birth-realsolar-before-lichun',{date:'2024-02-04',time:'16:00:00',timeAlg:0,lon:'87e36',lat:'43n48',guaDate:'2024-05-01'});
add('birth-clock-before-lichun',{date:'2024-02-04',time:'16:00:00',timeAlg:1,lon:'87e36',lat:'43n48',guaDate:'2024-05-01'});
add('gua-realsolar-before-lichun',{guaDate:'2024-02-04',guaTime:'16:00:00',guaLon:'87e36',guaLat:'43n48',timeAlg:0});
add('gua-clock-before-lichun',{guaDate:'2024-02-04',guaTime:'16:00:00',guaLon:'87e36',guaLat:'43n48',timeAlg:1});
add('gua-zone-location-overrides',{guaDate:'2024-02-04',guaTime:'16:00:00',guaZone:'-05:00',guaLon:'74w00',guaLat:'40n42',timeAlg:1});
for (const after of [0,1]) for (const late of [0,1])
  add(`independent-zi-${after}-${late}`,{date:'1988-05-20',time:'23:30:00',guaDate:'2024-05-01',guaTime:'23:30:00',after23NewDay:after,guaAfter23NewDay:1-after,lateZiHourUseNextDay:late});
for (const alg of [0,1,2,3,9]) add(`time-algorithm-${alg}`,{guaDate:'2024-05-01',timeAlg:alg});
for (const gender of [0,1,'false','true','unknown']) add(`gender-${gender}`,{guaDate:'2024-05-01',gender});
for (const key of ['date','time','zone','lat','lon']) add(`missing-${key}`,{guaYearGanZi:'甲辰'},[key]);

const endpoint = process.env.HOROSA_REFERENCE_JAVA || 'http://127.0.0.1:9999';
for (const item of cases) {
  const body=JSON.stringify(item.request);
  const headers={'Content-Type':'application/json; charset=UTF-8',Token:'',ClientChannel:setting('ClientChannel'),ClientApp:setting('ClientApp'),ClientVer:setting('ClientVer')};
  headers.Signature=createHash('sha256').update(setting('SignatureKey')+headers.ClientChannel+headers.ClientApp+headers.ClientVer+body).digest('hex');
  const response=await fetch(`${endpoint}/liureng/runyear`,{method:'POST',headers,body,signal:AbortSignal.timeout(90000)});
  const raw=await response.text();
  const decoded=JSON.parse(response.headers.get('Encrypted')==='1'?mod.exports.decryptRSA(raw):raw);
  if (decoded.ResultCode===0) item.expected=decoded.Result;
  else item.error={code:decoded.ResultCode,message:decoded.Result};
}
const paths=[
 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/LiuRengController.java',
 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/LiuRengHelper.java',
 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CivilDateParts.java',
 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java',
 'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/constants/TimeZiAlg.java',
];
const hashes=Object.fromEntries(paths.map(file=>[file,createHash('sha256').update(readFileSync(path.join(reference,file))).digest('hex')]));
const artifact=process.env.HOROSA_REFERENCE_JAVA_ARTIFACT;
const runtimeArtifact=artifact?{file:path.basename(artifact),sha256:createHash('sha256').update(readFileSync(artifact)).digest('hex')}:null;
const output=path.join(root,'rust/horosa-cnyibu/test-data/backend-liureng-runyear-original.json');
writeFileSync(output,JSON.stringify({source:'Installed Java /liureng/runyear; complete synthetic responses',reference:path.basename(reference),sourceHashes:hashes,runtimeArtifact,cases},null,2)+'\n');
console.log(`Recorded ${cases.length} Java runyear cases to ${output}`);
