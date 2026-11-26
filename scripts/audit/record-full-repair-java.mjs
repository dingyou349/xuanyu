// Capture actual Java final envelopes for reviewed, unchanged historical inputs.
// The retired outer Spring BFF is not executed. Source/build association stays unverified.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, openSync, closeSync, existsSync, realpathSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from '../../web/node_modules/esbuild/lib/main.js';
const root=realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../..'));
const argv=process.argv.slice(2);
if(argv.length!==4 || argv[0]!=='--manifest' || argv[2]!=='--output')throw Error('Usage: --manifest PLAN.json --output NEW.json.gz');
const planPath=path.resolve(root,argv[1]),output=path.resolve(root,argv[3]);
const relative=path.relative(root,output);
if(!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep)[0]==='.data' || existsSync(output))throw Error('Output must be a new workspace file outside user data');
const bytes=readFileSync(planPath),plan=JSON.parse(bytes);
if(plan.version!==1 || !Array.isArray(plan.cases) || !plan.cases.length)throw Error('Invalid manifest');
const sha=b=>createHash('sha256').update(b).digest('hex'),hashFile=p=>sha(readFileSync(p));
for(const [rel,hash] of Object.entries({...plan.inputs,...plan.mapperSources})){if(hashFile(path.join(root,rel))!==hash)throw Error('Input drift: '+rel)}
const reference=path.resolve(root,'../Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const origin='http://127.0.0.1:9999';
const sourcePaths=['astrostudyui/src/utils/constants.js','astrostudyui/src/utils/rsahelper.js',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/AstroExtraController.java',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/GermanyTechController.java',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/PredictiveController.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/ChartController.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/QizhengMoiraController.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/QizhengMoiraRuleService.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/service/MoiraPropRuleEngine.java',
'astrostudysrv/astrostudycn/src/main/resources/moira/moira_s.prop',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/controller/JdnController.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/controller/CalendarController.java',
'astrostudysrv/astrostudycn/src/main/java/spacex/astrostudycn/helper/CalendarHelper.java',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/NongliHelper.java',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/model/NongLi.java',
'astrostudysrv/astrostudy/src/main/java/spacex/astrostudy/helper/AstroHelper.java',
'astrostudysrv/boundless/src/main/java/boundless/spring/help/interceptor/TransData.java',
'astropy/websrv/webastroextrasrv.py','astropy/websrv/webpredictsrv.py','astropy/websrv/webchartsrv.py',
'astropy/astrostudy/perchart.py','astropy/astrostudy/thirteenthchart.py',
'astropy/astrostudy/astroextra_parts/relative.py','flatlib-ctrad2/flatlib/chart.py'];
const sourceHashes=Object.fromEntries(sourcePaths.map(p=>[p,hashFile(path.join(reference,p))]));
const jars=String.raw`C:\Users\mi\AppData\Local\HorosaDesktop\embedded-runtime\89b68dde9e3daaf4a90e12d1de049a94311cf225\rt\bundle\astrostudyboot-exploded\BOOT-INF\lib`;
const runtimeJars=Object.fromEntries(['astrostudy-1.0.0.jar','astrostudycn-1.0.0.jar','basecomm-1.1.1.jar','boundless-1.2.1.2.jar'].map(p=>[p,hashFile(path.join(jars,p))]));
const ui=path.join(reference,'astrostudyui/src'),constants=readFileSync(path.join(ui,'utils/constants.js'),'utf8');
const setting=name=>{const v=new RegExp(`export const ${name} = ['"]([^'"]+)`).exec(constants)?.[1];if(!v)throw Error('Missing reference setting');return v};
const bundle=await build({stdin:{contents:`export { decryptRSA } from ${JSON.stringify(path.join(ui,'utils/rsahelper'))};`,resolveDir:ui,sourcefile:'repair-final-recorder.js'},bundle:true,platform:'node',format:'cjs',write:false,logLevel:'silent'});
const mod=new Module(path.join(root,'repair-final-recorder.cjs'));mod.filename=path.join(root,'repair-final-recorder.cjs');mod.paths=Module._nodeModulePaths(root);mod._compile(bundle.outputFiles[0].text,mod.filename);
const channel=setting('ClientChannel'),app=setting('ClientApp'),version=setting('ClientVer'),key=setting('SignatureKey');
const seen=new Set();for(const c of plan.cases){const id=c.suite+'/'+(c.kind||'')+'/'+c.id;if(seen.has(id))throw Error('Duplicate case '+id);seen.add(id);if(!/^\/(?:chart$|jdn\/|germany\/|astroextra\/|predict\/|chart3d\/|planetarium\/|qizheng\/moira$|calendar\/month$)/.test(c.endpoint))throw Error('Unreviewed endpoint '+c.endpoint)}
const fd=openSync(output,'wx'),observations=[];let faults=0;const startedUtc=new Date().toISOString();
try{for(const c of plan.cases){const item={...c,requestText:JSON.stringify(c.request)};item.requestSha256=sha(Buffer.from(item.requestText));try{const response=await fetch(origin+c.endpoint,{method:'POST',redirect:'manual',signal:AbortSignal.timeout(120000),body:item.requestText,headers:{'Content-Type':'application/json; charset=UTF-8',Token:'',ClientChannel:channel,ClientApp:app,ClientVer:version,Signature:sha(Buffer.from(key+channel+app+version+item.requestText))}});const raw=Buffer.from(await response.arrayBuffer());item.httpStatus=response.status;item.responseHeaders=Object.fromEntries(['content-type','encrypted','date'].map(name=>[name,response.headers.get(name)]).filter(([,value])=>value!==null));item.rawBodyBase64=raw.toString('base64');item.rawBodySha256=sha(raw);item.encrypted=response.headers.get('Encrypted')==='1';item.decodedText=item.encrypted?mod.exports.decryptRSA(raw.toString('utf8')):raw.toString('utf8');item.decodedSha256=sha(Buffer.from(item.decodedText));item.decoded=JSON.parse(item.decodedText);if(typeof item.decoded.ResultCode!=='number')throw Error('Missing numeric ResultCode');console.log(c.suite+'/'+(c.kind||'')+'/'+c.id+': HTTP '+item.httpStatus+' ResultCode '+item.decoded.ResultCode)}catch(e){item.recordingError=String(e);faults++;console.log(c.suite+'/'+c.id+': recording-error')}observations.push(item)}}finally{const after=Object.fromEntries(sourcePaths.map(p=>[p,hashFile(path.join(reference,p))]));const sourceUnchanged=JSON.stringify(after)===JSON.stringify(sourceHashes);if(!sourceUnchanged)faults++;const runtimeAfter=Object.fromEntries(Object.keys(runtimeJars).map(p=>[p,hashFile(path.join(jars,p))]));const runtimeUnchanged=JSON.stringify(runtimeAfter)===JSON.stringify(runtimeJars);if(!runtimeUnchanged)faults++;const inputAfter=Object.fromEntries(Object.keys({...plan.inputs,...plan.mapperSources}).map(p=>[p,hashFile(path.join(root,p))]));const inputsUnchanged=Object.entries({...plan.inputs,...plan.mapperSources}).every(([p,h])=>inputAfter[p]===h);if(!inputsUnchanged)faults++;const data={meta:{scope:plan.scope,source:'java-direct',sourceBuildVerified:false,processArtifactIdentityVerified:false,note:'Java runtime jars and source checkout are hashed independently; their build association is unverified. Outer retired Spring BFF is not executed.',origin,startedUtc,finishedUtc:new Date().toISOString(),manifestSha256:sha(bytes),recorderSha256:hashFile(fileURLToPath(import.meta.url)),inputs:plan.inputs,mapperSources:plan.mapperSources,sourceHashes,sourceUnchanged,runtimeJarCandidates:runtimeJars,runtimeUnchanged,inputsUnchanged,complete:observations.length===plan.cases.length&&faults===0,http200:observations.filter(c=>c.httpStatus===200).length,successfulResults:observations.filter(c=>c.decoded?.ResultCode===0).length,caseCount:observations.length,planned:plan.cases.length,faults},cases:observations};writeFileSync(fd,gzipSync(Buffer.from(JSON.stringify(data)+'\n'),{level:9,mtime:0}));closeSync(fd)}
console.log('Recorded '+observations.length+'/'+plan.cases.length+' observations, '+faults+' transport/protocol faults');if(faults)process.exitCode=1;
