// Record the JdnHelper path used internally by BaZi.setup. These are actual
// JDN HTTP responses, not complete BaZi final envelopes or native outputs.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const reference = path.resolve(root, '../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const inputPath = 'web/src-tauri/test-data/bazi-calendar-oracle.json';
const currentPath = 'web/src-tauri/test-data/native-base-current-source-oracle.json.gz';
const output = path.join(root, 'web/src-tauri/test-data/bazi-basis-jdn-source.json.gz');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const hashFile = file => sha(readFileSync(file));
const fixture = JSON.parse(readFileSync(path.join(root, inputPath), 'utf8'));
const current = JSON.parse(gunzipSync(readFileSync(path.join(root, currentPath))));
const ui = path.join(reference, 'astrostudyui/src');
const constants = readFileSync(path.join(ui, 'utils/constants.js'), 'utf8');
const setting = name => {
  const value = new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];
  if (!value) throw Error(`Missing ${name}`);
  return value;
};
const bundle = await build({stdin:{contents:`export { decryptRSA } from ${JSON.stringify(path.join(ui,'utils/rsahelper'))};`,resolveDir:ui,sourcefile:'bazi-jdn-recorder.js'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent'});
const mod = new Module(path.join(root, 'bazi-jdn-recorder.cjs'));
mod.filename = path.join(root, 'bazi-jdn-recorder.cjs');
mod.paths = Module._nodeModulePaths(root);
mod._compile(bundle.outputFiles[0].text, mod.filename);
const channel=setting('ClientChannel'), app=setting('ClientApp'), version=setting('ClientVer'), key=setting('SignatureKey');
async function request(endpoint, params) {
  const body=JSON.stringify(params);
  const response=await fetch('http://127.0.0.1:9999'+endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(90000),body,
    headers:{'Content-Type':'application/json; charset=UTF-8',Token:'',ClientChannel:channel,ClientApp:app,ClientVer:version,Signature:sha(Buffer.from(key+channel+app+version+body))}});
  const raw=Buffer.from(await response.arrayBuffer());
  const decodedText=response.headers.get('Encrypted')==='1'?mod.exports.decryptRSA(raw.toString('utf8')):raw.toString('utf8');
  const decoded=JSON.parse(decodedText);
  if(response.status!==200 || decoded.ResultCode!==0) throw Error(`${endpoint} failed: ${response.status} ${decoded.ResultCode}`);
  return {endpoint,request:params,requestText:body,httpStatus:response.status,rawBodyBase64:raw.toString('base64'),rawBodySha256:sha(raw),decodedText,decoded};
}
const cases=[];
for(const item of fixture.cases) {
  const source=current.bazi.find(row=>row.id===item.id);
  if(!source || JSON.stringify(source.request)!==JSON.stringify(item.params)) throw Error(`Input mismatch ${item.id}`);
  const p=item.params;
  let date=p.date.replaceAll('/','-');
  if((p.ad??1)!==1 && !date.startsWith('-')) date='-'+date;
  const clock=await request('/jdn/num',{date,time:p.time,zone:p.zone});
  const offset=source.resultCode===0?source.bazi.timeOffset:item.expected.timeOffset;
  const basis=await request('/jdn/date',{jdn:clock.decoded.Result.jdn+offset/3600/24,zone:p.zone});
  cases.push({id:item.id,params:p,offsetSeconds:offset,offsetSource:source.resultCode===0?'current-java-bazi-direct':'legacy-independent-offset-projection-source-bazi-rejected',clock,basis});
  console.log(`${item.id}: ${basis.decoded.Result.date}`);
}
const sourceFiles=['astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/model/BaZi.java','astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/JdnHelper.java','astrostudysrv/boundless/src/main/java/boundless/utility/DateTimeUtility.java','astropy/websrv/webjdn.py','flatlib-ctrad2/flatlib/datetime.py'];
const jars=String.raw`C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib`;
const data={scope:'Actual Java JDN helper chain for BaZi basis display, not a complete BaZi endpoint recording',sourceBuildVerified:false,createdUtc:new Date().toISOString(),inputSha256:hashFile(path.join(root,inputPath)),offsetRecordingSha256:hashFile(path.join(root,currentPath)),sourceHashes:Object.fromEntries(sourceFiles.map(file=>[file,hashFile(path.join(reference,file))])),runtimeJars:Object.fromEntries(['astrostudy-1.0.0.jar','astrostudycn-1.0.0.jar','boundless-1.2.1.2.jar'].map(file=>[file,hashFile(path.join(jars,file))])),recorderSha256:hashFile(fileURLToPath(import.meta.url)),cases};
writeFileSync(output,gzipSync(Buffer.from(JSON.stringify(data)+'\n'),{level:9,mtime:0}),{flag:'wx'});
console.log(`Recorded ${cases.length} independent helper chains`);
