/** Test-only exact execution of the original full UI Bazi functions. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';

const args=process.argv.slice(2);
const option=(name,fallback)=>{const index=args.indexOf(name);return index<0?fallback:args[index+1];};
if(!option('--reference-root')) throw new Error('--reference-root is required');
const reference=path.resolve(option('--reference-root'));
const output=path.resolve(option('--output','web/src-tauri/test-data/bazi-ui-oracle.json'));
const resources=path.resolve(option('--resource-dir','rust/horosa-bazi/resources/bazi-ui'));
if(fs.existsSync(output)) throw new Error('Refusing to overwrite an existing source capture');
for(const destination of [output,resources]) if(destination===reference||destination.startsWith(reference+path.sep)) throw new Error('Outputs must be outside the read-only reference');
const lunarPath=path.resolve(option('--lunar-module','web/node_modules/lunar-javascript'));
const require=createRequire(import.meta.url);
const lunar=require(lunarPath);
const esbuild=require('../web/node_modules/esbuild');
const lock=JSON.parse(fs.readFileSync(path.join(reference,'astrostudyui/package-lock.json'),'utf8')).packages['node_modules/lunar-javascript'];
if(lock.version!=='1.7.7'||JSON.parse(fs.readFileSync(path.join(lunarPath,'package.json'),'utf8')).version!==lock.version) throw new Error('Expected exact original lunar-javascript1.7.7');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const sources=[];
function read(relative){const bytes=fs.readFileSync(path.join(reference,relative));sources.push({file:relative,sha256:hash(bytes)});return bytes.toString('utf8');}
function factory(relative,exports,constants=[],dependencies={}) {
    const text=read(relative).replace(/^import[^\r\n]+;\r?\n/gm,'').replace(/export default \w+;/g,'').replace(/export (function|const|let) /g,'$1 ').replace(/^export \{[^\r\n]+\}(?: from [^\r\n;]+)?;\r?\n?/gm,'');
    const fn=new Function(...Object.keys(dependencies),text+'\nreturn {'+exports.join(',')+',constants:{'+constants.join(',')+'}};');
    return ()=>fn(...Object.values(dependencies));
}
const utils=(name,exports,constants=[],dependencies={})=>factory('astrostudyui/src/utils/'+name+'.js',exports,constants,dependencies)();
// Execute transitive source modules unchanged in an empty browser-storage environment.
function bundledOriginal(relative){
    const filename=path.join(reference,relative);
    const built=esbuild.buildSync({entryPoints:[filename],bundle:true,write:false,format:'cjs',platform:'node',metafile:true,logLevel:'silent'});
    for(const filename of Object.keys(built.metafile.inputs)){
        const absolute=path.resolve(filename);const relative=path.relative(reference,absolute).replaceAll(path.sep,'/');
        if(!sources.some(source=>source.file===relative)) sources.push({file:relative,sha256:hash(fs.readFileSync(absolute))});
    }
    const module={exports:{}};new Function('module','exports',built.outputFiles[0].text)(module,module.exports);return module.exports;
}
const civil=bundledOriginal('astrostudyui/src/utils/civilCalendar.js');
const boundaries=bundledOriginal('astrostudyui/src/utils/dayBoundaryResolve.js');
const dates=utils('dateStrSafe',['parseDateParts'],[],civil);
const zones=utils('beijingTimeShift',['parseZoneHours','bjShiftMinutes','shiftSolarMinutes'],[],{Solar:lunar.Solar});
const domains=utils('lunarDomainGuard',['isLunarJsYearReliable','lunarDomainNotice']);
const tiao=utils('baziTiaoHou',['computeTiaoHou']);
const za=utils('baziZaGe',['computeZaGe']);
const wx=utils('baziWuxing',['computeWuxingStrength']);
const fen=utils('baziFenYe',['computeFenYe']);
const ge=utils('baziGejuYongShen',['computeGejuYongShen'],[],{computeTiaoHou:tiao.computeTiaoHou,computeZaGe:za.computeZaGe});
const mang=utils('baziMangPai',['computeMangPai'],['EL','GEN','KE','TI_GODS','YONG_GODS']);
const shenText=read('astrostudyui/src/utils/baziShenShaLocal.js');
const shenNames=[...shenText.matchAll(/^(?:export )?const (\w+)\s*=/gm)].map(match=>match[1]);
const shenFunction=new Function(shenText.replace(/export (function|const) /g,'$1 ')+'\nreturn {calcFourPillarShenSha,calcFlowShenSha,calcPillarShenSha,constants:{'+shenNames.join(',')+'}};');
const shen=shenFunction();
const zwText=read('astrostudyui/src/constants/ZWConst.js');
function zwConstant(name,end){const marker='export const '+name+' = ';const from=zwText.indexOf(marker)+marker.length;const to=zwText.indexOf(end,from);if(from<marker.length||to<0)throw new Error('Original constant missing '+name);return new Function('return '+zwText.slice(from,to+1))();}
const NaYin=zwConstant('NaYin','};'),SixtyJiaZi=zwConstant('SixtyJiaZi','];');
let currentYear=2026;
class OriginalClock extends Date {constructor(...parts){super(...(parts.length?parts:[Date.UTC(currentYear,5,15,12)]));}}
const mainConstants=['NAYIN_PHASE','CHANG_SHENG_SEQ','SHUITU_EARTH_OFFSET','YIN_YANG_PAIR','GAN_ELEMENT','ZHI_ELEMENT','SHI_SHEN_SHORT','GAN_HE_RULES','GAN_CONG_RULES','ZHI_HE6_RULES','ZHI_HE3_RULES','ZHI_HUI_RULES','ZHI_CONG_RULES','ZHI_XING_RULES','ZHI_CUAN_RULES','ZHI_PO_RULES','TRIGRAMS','GAN_GUA','ZHI_GUA'];
const mainFactory=factory('astrostudyui/src/utils/baziLunarLocal.js',[
    'buildLocalBaziResult','buildLocalNongliLite','buildBaziCore','buildFourColumns','buildFlowDays','buildFlowHours','buildFlowMonthsByYear',
    'buildStarChargerForYear','changShengOf','getSelfZuo','hiddenStemsOf','xunKongOf','resolveDiShiByPhaseType',
],mainConstants,{...lunar,...dates,...zones,...domains,NaYin,SixtyJiaZi,Date:OriginalClock,
    ...civil,...boundaries,calcFourPillarShenSha:shen.calcFourPillarShenSha,computeWuxingStrength:wx.computeWuxingStrength,computeFenYe:fen.computeFenYe,
    computeGejuYongShen:ge.computeGejuYongShen,computeMangPai:mang.computeMangPai});
const libraryBytes=fs.readFileSync(path.join(lunarPath,'lunar.js'));
sources.push({file:'lunar-javascript@1.7.7/lunar.js',sha256:hash(libraryBytes)});

// Generic lossless JSON graph interning keeps repeated full direction/pillar
// objects compact. This representation is decoded only in Rust tests.
const nodes=[],seen=new Map();
function intern(value){
    const node=value===null||typeof value!=='object'?{atom:value}:Array.isArray(value)?{array:value.map(intern)}:{object:Object.entries(value).map(([key,item])=>[key,intern(item)])};
    const key=JSON.stringify(node);if(seen.has(key))return seen.get(key);const ref=nodes.length;nodes.push(node);seen.set(key,ref);return ref;
}
const cases=[],metadataCases=[],helperCases=[];
const limit=Number(option('--limit','0'));
function add(id,params,year=2026){
    if(limit>0&&cases.length>=limit)return;
    currentYear=year;
    try {const result=mainFactory().buildLocalBaziResult(params);const bytes=JSON.stringify(result);cases.push({id,params,currentYear,expectedRef:intern(JSON.parse(bytes)),sourceResultSha256:hash(bytes)});}
    catch(error){cases.push({id,params,currentYear,error:error.message});}
}
const base={date:'1990-05-18',time:'23:30:00',zone:'+08:00',lon:'118e27',lat:'31n38',timeAlg:1,gender:1};
add('baseline',base);
for(const [index,params] of [null,false,true,42,'',[],[{}]].entries())add('shape-'+index,params);
for(const alg of [0,1,2,3])for(const gender of [0,1])for(const after of [0,1])for(const late of [0,1])for(const phase of [0,1,2])for(const school of ['shufa','tongxing'])
    add(`option-${alg}-${gender}-${after}-${late}-${phase}-${school}`,{...base,timeAlg:alg,gender,after23NewDay:after,lateZiHourUseNextDay:late,phaseType:phase,minggongMethod:school});
for(let day=1;day<=10;day++)for(const godKeyPos of ['年','日','年日'])for(const fenyeVersion of ['common','fajue'])for(const cangVersion of ['common','fenye'])
    add(`derived-${day}-${godKeyPos}-${fenyeVersion}-${cangVersion}`,{...base,date:`2026-06-${String(day).padStart(2,'0')}`,time:'12:34:56',godKeyPos,fenyeVersion,cangVersion,phaseType:day%3,minggongMethod:day%2?'shufa':'tongxing'});
for(const date of ['0001-01-01','0001-02-04','0099-12-31','0689-01-01','0754-12-31','1582-10-04','1582-10-15','1800-03-01','1900-03-01','2000-02-29','2023-03-22','2023-04-20','2033-12-22','2034-01-19','9999-01-01','9999-12-31'])
    add('historical-'+date,{...base,date,time:'12:34:56',zone:'-05:00'});
for(const [id,params] of [
    ['defaults',{date:'2026/05/18'}],['south',{...base,date:'2026-07-07',zone:'+05:45',lat:'33s52',southMonth:'chong'}],
    ['gps-south',{...base,lon:undefined,lat:undefined,gpsLon:118.45,gpsLat:-33.86,southMonth:'chong',timeAlg:0}],
    ['raw-ad-zero',{...base,ad:0}],['clock-overflow',{...base,time:'24:00:00',timeAlg:0}],
    ['display-reform',{...base,date:'1582-10-15',time:'00:00:00',lon:0}],
    ['invalid-bce',{...base,date:'-0001-05-18'}],['invalid-zero',{...base,date:'0000-05-18'}],
    ['invalid-future',{...base,date:'10000-05-18'}],['invalid-reform',{...base,date:'1582-10-10'}],
    ['invalid-date',{...base,date:'bad'}],['invalid-time',{...base,time:'24:00:00'}],
])add(id,params);
for(const [index,options] of [
    {},{phaseType:null},{phaseType:false},{phaseType:''},{phaseType:[]},{phaseType:[0]},{phaseType:{}},
    {phaseType:'01'},{phaseType:' 1 '},{phaseType:9},{minggongMethod:null},{minggongMethod:'unknown'},
    {minggongMethod:['shufa']},{godKeyPos:null},{godKeyPos:'unknown'},{godKeyPos:['日']},
    {cangVersion:null},{cangVersion:['fenye']},{fenyeVersion:['fajue']},{dayunPrecision:'integer'},
    {gender:false,after23NewDay:true,lateZiHourUseNextDay:false},{time:'12.5:30:00'},
    {date:'\ufeff1990-05-18\ufeff'},{date:'\u00851990-05-18\u0085'},
    {zone:' +09:00',timeAlg:null},{lon:'bad',gpsLon:121.5,timeAlg:0},
    {weights:{tianGan:0},strongCut:0,weakCut:1},
].entries())add('coercion-'+index,{...base,...options});
for(const year of [1989,1990,1999,2000,2026,2099])add('current-year-'+year,base,year);
for(let month=1;month<=12;month++) {
    const year=2020+month%10;
    add(`season-hour-${year}-${month}`,{...base,date:`${year}-${String(month).padStart(2,'0')}-15`,time:`${String((month-1)*2).padStart(2,'0')}:34:56`,phaseType:month%3,minggongMethod:'shufa',godKeyPos:['年','日','年日'][month%3]});
}

if(!limit){
    // Metadata from actual birth-derived EightChar objects; no handcrafted
    // expected pillars and no Rust output feeds this oracle.
    for(let day=1;day<=10;day++) {
        const params={...base,date:`2026-05-${String(day).padStart(2,'0')}`,time:day%2?'23:30:00':'12:34:56',after23NewDay:day%2};
        const main=mainFactory(),core=main.buildBaziCore(params);
        for(const phaseType of [0,1,2])for(const minggongMethod of ['shufa','tongxing'])for(const godKeyPos of ['年','日','年日']) {
            const opts={phaseType,minggongMethod,godKeyPos,lateZiHourUseNextDay:day%2};
            metadataCases.push({id:`metadata-${day}-${phaseType}-${minggongMethod}-${godKeyPos}`,params,opts,expectedRef:intern(JSON.parse(JSON.stringify(main.buildFourColumns(core.eightChar,opts))))});
        }
    }
    // Span every civil month, every time branch and all five tiger year-stem
    // groups. These are additional actual birth-derived EightChar objects.
    for(let month=1;month<=12;month++) {
        const year=2020+month%10;
        const params={...base,date:`${year}-${String(month).padStart(2,'0')}-15`,time:`${String((month-1)*2).padStart(2,'0')}:34:56`};
        const main=mainFactory(),core=main.buildBaziCore(params);
        for(const phaseType of [0,1,2])for(const minggongMethod of ['shufa','tongxing'])for(const godKeyPos of ['年','日','年日']) {
            const opts={phaseType,minggongMethod,godKeyPos,lateZiHourUseNextDay:1};
            metadataCases.push({id:`season-metadata-${year}-${month}-${phaseType}-${minggongMethod}-${godKeyPos}`,params,opts,expectedRef:intern(JSON.parse(JSON.stringify(main.buildFourColumns(core.eightChar,opts))))});
        }
    }
    const main=mainFactory();
    function helper(id,method,params,call){try{helperCases.push({id,method,params,expectedRef:intern(JSON.parse(JSON.stringify(call())))});}catch(error){helperCases.push({id,method,params,error:error.message});}}
    for(const [year,month] of [[2023,2],[2024,2],[1500,2],[1582,10],[1,1],[9999,12],[2026,0],[2026,13]]) {
        const params={year,month,dayGan:'戊'};helper(`days-${year}-${month}`,'flowDays',params,()=>main.buildFlowDays(year,month,params.dayGan));
    }
    for(const [year,month,day] of [[2026,6,1],[2026,2,30],[1582,10,10],[1,1,1],[9999,12,31]]) {
        const params={year,month,day,dayGan:'己'};helper(`hours-${year}-${month}-${day}`,'flowHours',params,()=>main.buildFlowHours(year,month,day,params.dayGan));
    }
    for(const year of [1,1500,1582,1990,2026,9999])for(const birthMonth of [null,1,5,12]) {
        const params={year,birthMonth,birthDay:18,dayGan:'壬'};
        const birth=birthMonth===null?null:lunar.Solar.fromYmd(year,birthMonth,18);
        helper(`months-${year}-${birthMonth}`,'flowMonths',params,()=>main.buildFlowMonthsByYear(year,birth,params.dayGan));
    }
    for(const [year,birthMonth,birthDay] of [[2026,6,1],[2026,6,2],[2026,6,3],[2026,6,4],[2026,6,5],[2026,6,6],[2026,6,7],[1582,10,10],[2026,2,31],[1,1,1],[9999,12,31]]) {
        const params={year,birthMonth,birthDay};helper(`star-${year}-${birthMonth}-${birthDay}`,'starCharger',params,()=>main.buildStarChargerForYear(year,birthMonth,birthDay));
    }
}
const jsonify=(key,value)=>value instanceof Set?[...value]:value;
const tables={ui:mainFactory().constants,shen:shen.constants,mang:mang.constants,NaYin,SixtyJiaZi,
    lunar:Object.fromEntries(['ZHI_HIDE_GAN','SHI_SHEN','NAYIN','CHANG_SHENG_OFFSET','XIU','XIU_LUCK','XIU_SONG'].map(key=>[key,lunar.LunarUtil[key]]))};
const tableBytes=JSON.stringify(tables,jsonify)+'\n';
fs.mkdirSync(resources,{recursive:true});fs.writeFileSync(path.join(resources,'source-tables.json'),tableBytes);
const provenance={library:'lunar-javascript',version:lock.version,npm:lock,sources,sourceTable:{file:'source-tables.json',sha256:hash(tableBytes)},method:'Actual original UI source constants and original library dictionaries only. No birth, pillar, interpretation, flow or luck results are production data.'};
fs.writeFileSync(path.join(resources,'SOURCE.json'),JSON.stringify(provenance,null,2)+'\n');fs.copyFileSync(path.join(lunarPath,'LICENSE'),path.join(resources,'LICENSE'));
fs.mkdirSync(path.dirname(output),{recursive:true});
const data={generator:path.basename(import.meta.url),encoding:'json-value-graph-v1',version:lock.version,sources,clock:'Only no-argument Date is frozen to requested currentYear; original Date arithmetic and function bodies unchanged',cache:'A fresh original module instance per full birth request; cold-cache actual source output',cases,metadataCases,helperCases,nodes};
fs.writeFileSync(output,JSON.stringify(data)+'\n');
console.log(JSON.stringify({cases:cases.length,validCases:cases.filter(row=>row.expectedRef!==undefined).length,errors:cases.filter(row=>row.error).length,metadataCases:metadataCases.length,helperCases:helperCases.length,nodes:nodes.length,oracleBytes:fs.statSync(output).size,tableBytes:Buffer.byteLength(tableBytes)}));
