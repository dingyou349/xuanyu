/**
 * Test-only execution of original UI calendar functions and locked
 * lunar-javascript 1.7.7. Production imports contain source coefficients
 * only; expected chart outputs in this file are never runtime inputs.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
if (!option('--reference-root')) throw new Error('--reference-root is required');
const reference = path.resolve(option('--reference-root'));
const modulePath = path.resolve(option('--lunar-module', 'web/node_modules/lunar-javascript'));
const output = path.resolve(option('--output', 'web/src-tauri/test-data/bazi-lunar-oracle.json'));
const resources = path.resolve(option('--resource-dir', 'rust/horosa-bazi/resources/bazi-lunar'));
for (const destination of [output, resources]) {
    if (destination === reference || destination.startsWith(reference + path.sep)) throw new Error('Outputs must be outside read-only reference');
}
const hash = (data) => crypto.createHash('sha256').update(data).digest('hex');
const pkg = JSON.parse(fs.readFileSync(path.join(modulePath, 'package.json'), 'utf8'));
const lock = JSON.parse(fs.readFileSync(path.join(reference, 'astrostudyui/package-lock.json'), 'utf8'));
const pinned = lock.packages['node_modules/lunar-javascript'];
if (pkg.version !== '1.7.7' || pinned.version !== pkg.version) throw new Error('Expected original locked lunar-javascript 1.7.7');
const require = createRequire(import.meta.url);
const lib = require(modulePath);
const esbuild=require('../web/node_modules/esbuild');
if(fs.existsSync(output)) throw new Error('Refusing to overwrite an existing source capture');
const { Solar, Lunar, LunarMonth, LunarYear, LunarUtil, EightChar, ShouXingUtil } = lib;
const sourceRecords = [];
function load(relative, exports, dependencies = {}) {
    const raw = fs.readFileSync(path.join(reference, relative));
    sourceRecords.push({file: relative, sha256: hash(raw)});
    const adapted = raw.toString('utf8').replace(/^import[^\r\n]+;\r?\n/gm, '')
        .replace(/export default \w+;/g, '').replace(/export function /g, 'function ')
        .replace(/export const /g, 'const ').replace(/^export \{[^\r\n]+\}(?: from [^\r\n;]+)?;\r?\n?/gm, '');
    return new Function(...Object.keys(dependencies), adapted + '\nreturn {' + exports.join(',') + '}')(...Object.values(dependencies));
}
function bundledOriginal(relative){
    const built=esbuild.buildSync({entryPoints:[path.join(reference,relative)],bundle:true,write:false,format:'cjs',platform:'node',metafile:true,logLevel:'silent'});
    for(const filename of Object.keys(built.metafile.inputs)) {
        const absolute=path.resolve(filename);const relative=path.relative(reference,absolute).replaceAll(path.sep,'/');
        if(!sourceRecords.some(source=>source.file===relative)) sourceRecords.push({file:relative,sha256:hash(fs.readFileSync(absolute))});
    }
    const module={exports:{}};new Function('module','exports',built.outputFiles[0].text)(module,module.exports);return module.exports;
}
const civil=bundledOriginal('astrostudyui/src/utils/civilCalendar.js');
const boundaries=bundledOriginal('astrostudyui/src/utils/dayBoundaryResolve.js');
const dates = load('astrostudyui/src/utils/dateStrSafe.js', ['parseDateParts'],civil);
const zones = load('astrostudyui/src/utils/beijingTimeShift.js', ['parseZoneHours','bjShiftMinutes','shiftSolarMinutes'], {Solar});
const domains = load('astrostudyui/src/utils/lunarDomainGuard.js', ['isLunarJsYearReliable','lunarDomainNotice']);
const functions = load('astrostudyui/src/utils/baziLunarLocal.js', [
    'parseDateTime','applyApparentSolarTime','solarFromParts','absoluteTimeLunar','isSouthLatitude',
    'ziweiLunarFor','buildNongli','formatStartLuck','computeOverrideTimeGan',
], {...lib, ...civil, ...boundaries, ...dates, ...zones, ...domains, NaYin:LunarUtil.NAYIN, SixtyJiaZi:LunarUtil.JIA_ZI,
    calcFourPillarShenSha:()=>({}),computeWuxingStrength:()=>({}),computeFenYe:()=>({}),
    computeGejuYongShen:()=>({}),computeMangPai:()=>({})});
const libraryBytes = fs.readFileSync(path.join(modulePath, 'lunar.js'));
sourceRecords.push({file:'lunar-javascript@1.7.7/lunar.js',sha256:hash(libraryBytes)});
const term = jq => jq ? {name:jq.getName(),jd:jq.getSolar().getJulianDay(),time:jq.getSolar().toYmdHms(),jie:jq.isJie(),qi:jq.isQi()} : null;
function calculate(params) {
    const rawParts = functions.parseDateTime(params);
    if (!Number.isFinite(rawParts.year) || !Number.isFinite(rawParts.month) || !Number.isFinite(rawParts.day)) throw new Error('invalid bazi date');
    if (!domains.isLunarJsYearReliable(rawParts.year)) throw new Error(domains.lunarDomainNotice(rawParts.year));
    const apparentParts = functions.applyApparentSolarTime(rawParts, params);
    const solar = functions.solarFromParts(apparentParts);
    const lunar = solar.getLunar();
    const south = params.southMonth === 'chong' && functions.isSouthLatitude(params);
    const hybrid = functions.absoluteTimeLunar(lunar, solar, params.zone, south);
    const eight = hybrid.getEightChar();
    const dayShift = boundaries.resolveAfter23NewDay(params.after23NewDay) === 1;
    eight.setSect(dayShift ? 1 : 2);
    const lateZi = boundaries.resolveLateZiHourUseNextDay(params.lateZiHourUseNextDay);
    const override = functions.computeOverrideTimeGan(eight, lateZi);
    const gender = Number(params.gender) === 0 ? 0 : 1;
    const yun = eight.getYun(gender);
    const zw = functions.ziweiLunarFor(lunar, solar, dayShift, apparentParts.hour);
    const nongli = functions.buildNongli(lunar, solar, solar, zw, hybrid);
    // Preserve the outer buildLocalBaziResult display-only formatting guard:
    // a clock failure omits both fields; a solar failure keeps clockTime.
    try {
        nongli.clockTime = functions.solarFromParts(rawParts).toYmdHms();
        nongli.solarTime = functions.solarFromParts(functions.applyApparentSolarTime(rawParts, {...params,timeAlg:0})).toYmdHms();
    } catch (error) { /* the original retains the already-built calendar */ }
    const prev = hybrid.getPrevJie();
    const next = hybrid.getNextJie();
    const table = Object.fromEntries(Object.entries(hybrid.getJieQiTable()).map(([key,value])=>[key,value.toYmdHms()]));
    const directions = yun.getDaYun(10).map(period=>({
        index:period.getIndex(),ganzi:period.getGanZhi(),startAge:period.getStartAge(),endAge:period.getEndAge(),
        startYear:period.getStartYear(),endYear:period.getEndYear(),
        liuNian:period.getLiuNian().map(row=>({index:row.getIndex(),year:row.getYear(),age:row.getAge(),ganzi:row.getGanZhi()})),
        xiaoYun:period.getXiaoYun().map(row=>({index:row.getIndex(),year:row.getYear(),age:row.getAge(),ganzi:row.getGanZhi()})),
    }));
    return {rawParts,apparentParts,jd:solar.getJulianDay(),lunar:{year:lunar.getYear(),month:lunar.getMonth(),day:lunar.getDay()},
        nongli,pillars:{year:eight.getYear(),month:eight.getMonth(),day:eight.getDay(),hour:override ? override.gan+override.zhi : eight.getTime()},
        eightChar:{taiYuan:eight.getTaiYuan(),taiXi:eight.getTaiXi(),mingGong:eight.getMingGong(),shenGong:eight.getShenGong()},
        gender:gender===1?'Male':'Female',dayPillarShift:dayShift,lateZiHourUseNextDay:lateZi,
        prevJie:term(prev),nextJie:term(next),prevJieQi:term(hybrid.getPrevJieQi(false)),nextJieQi:term(hybrid.getNextJieQi(false)),
        daysAfterJie:solar.getJulianDay()-prev.getSolar().getJulianDay(),jieQiTable:table,
        yun:{forward:yun.isForward(),startYear:yun.getStartYear(),startMonth:yun.getStartMonth(),startDay:yun.getStartDay(),startHour:yun.getStartHour(),
            startSolar:yun.getStartSolar().toYmdHms(),directInfo:functions.formatStartLuck(yun,params.dayunPrecision),
            directions}};
}
const base={date:'1990-05-18',time:'23:30:00',zone:'+08:00',lon:'118e27',lat:'31n38',timeAlg:1,gender:1};
const cases=[];
function add(id,params){ try { cases.push({id,params,expected:calculate(params)}); } catch(error) { cases.push({id,params,error:error.message}); } }
for(const alg of [0,1,2,3]) for(const after of [0,1]) for(const late of [0,1]) for(const gender of [0,1])
    add(`late-zi-${alg}-${after}-${late}-${gender}`,{...base,timeAlg:alg,after23NewDay:after,lateZiHourUseNextDay:late,gender});
for(const date of ['0001-01-01','0001-02-04','0037-12-30','0075-12-29','0094-12-01','0100-02-28','0221-01-03','0237-12-31',
    '0689-01-01','0700-02-28','0754-12-31','1642-12-31','1582-10-04','1582-10-15','1600-02-29','1700-03-01','1800-03-01',
    '1900-03-01','2000-02-29','2020-05-23','2020-06-20','2023-03-22','2023-04-20','2025-07-25','2025-08-22',
    '2033-12-22','2034-01-19','2099-12-31','9999-01-01','9999-12-31'])
    for(const zone of ['+08:00','-05:00','+05:45']) add(`historical-${date}-${zone}`,{...base,date,time:'12:34:56',zone});
for(const year of [1,99,1582,1800,2023,2026,2033,2200,9999]) {
    for(const jq of Object.values(Solar.fromYmd(year,6,1).getLunar().getJieQiTable())) {
        if(jq.getYear()!==year) continue;
        for(const delta of [-1,0,1]) {
            const solar=Solar.fromJulianDay(jq.getJulianDay()+delta/86400);
            add(`term-${year}-${jq.toYmdHms()}-${delta}`,{...base,date:solar.toYmd(),time:solar.toYmdHms().split(' ')[1]});
        }
    }
}
for(const zone of ['-14:00','-12:00','-05:30','-00:30','+00:00','+01:00','+05:30','+05:45','+12:45','+14:00',8,'+0530'])
    for(const date of ['2026-02-04','2026-07-07','2026-09-07'])
        for(const flip of ['none','chong']) add(`zone-south-${zone}-${date}-${flip}`,{...base,date,time:'12:00:00',zone,lat:'33s52',southMonth:flip});
for(const date of ['2023-03-21','2023-03-22','2023-04-04','2023-04-05','2023-04-19','2023-04-20','2033-12-21','2033-12-22','2034-01-19','2034-01-20'])
    for(const after of [0,1]) add(`ziwei-${date}-${after}`,{...base,date,after23NewDay:after});
for(const [id, params] of [
    ['default-options',{date:'2026/05/18'}],['gps-only',{...base,lon:undefined,lat:undefined,gpsLon:118.45,gpsLat:-33.86,timeAlg:0,southMonth:'chong'}],
    ['ad-zero-positive-source',{...base,ad:0}],['ad-bc-positive-source',{...base,ad:-1}],
    ['dayun-integer',{...base,dayunPrecision:'integer'}],['missing-longitude',{...base,lon:undefined,timeAlg:0}],
    ['invalid-zone-source-fallback',{...base,zone:'garbage'}],['unknown-timeAlg-source',{...base,timeAlg:'bad'}],
    ['boolean-options',{...base,after23NewDay:true,lateZiHourUseNextDay:false,gender:false}],
    ['source-zone-prefix',{...base,zone:'+08:00extra'}],['january-solar-shift',{...base,date:'0001-01-01',time:'00:00:00',timeAlg:3,lon:-179,zone:14}],
    ['invalid-bce',{...base,date:'-0001-05-18'}],['invalid-zero',{...base,date:'0000-05-18'}],['invalid-late',{...base,date:'10000-05-18'}],
    ['invalid-reform',{...base,date:'1582-10-10'}],['invalid-date',{...base,date:'bad'}],['invalid-time',{...base,time:'24:00:00'}],
]) add(id,params);
const sourceProbes = [
    {zone:'  +09:00'}, {zone:'8.5'}, {zone:'UTC+08:00'}, {zone:'Z'}, {zone:'+09:00suffix'},
    {zone:'+00:30'}, {zone:'-0030'}, {zone:null}, {zone:false},
    {timeAlg:null}, {timeAlg:''}, {timeAlg:false}, {timeAlg:[]}, {timeAlg:['3']}, {timeAlg:{}},
    {lon:'bad',gpsLon:121.5,timeAlg:0}, {lon:'1e2',timeAlg:0}, {lon:'1E+2',timeAlg:0},
    {lon:'0x70',timeAlg:3}, {lon:false,gpsLon:120,timeAlg:3},
    {lat:'bad',gpsLat:-33.8,southMonth:'chong'}, {lat:' -33.8 ',southMonth:'chong'},
    {gender:null}, {gender:undefined}, {gender:'female'}, {gender:true}, {gender:'0'},
    {after23NewDay:'01'}, {after23NewDay:null}, {after23NewDay:true},
    {lateZiHourUseNextDay:'false'}, {lateZiHourUseNextDay:null}, {lateZiHourUseNextDay:false},
    {time:'1e1:0x2:30'}, {time:'not a time'}, {time:'12:30'}, {time:'12::'},
    {time:'12.5:30:00'}, {time:'01.5:30:00'}, {time:'12:30.5:00'}, {time:'12:30:30.5'},
    {time:'12.1:00.5:00.5'}, {time:'23.5:30:00'}, {time:'12:59.5:00'}, {time:'12:30:59.5'},
    {time:'01.5:30.5:30.5',timeAlg:0}, {date:'2026-02-30'}, {date:'2026-02-30',timeAlg:0},
    {date:'\ufeff1990-05-18\ufeff'}, {date:'\u00851990-05-18\u0085'},
    {date:'\u202f1990-05-18\u202f'}, {date:'\u180e1990-05-18\u180e'},
    {lon:'\u0085118\u0085',timeAlg:0}, {lat:'\u0085-33\u0085',southMonth:'chong'},
    {lon:'\u202f118\u202f',timeAlg:0}, {lon:'\ufeff118\ufeff',timeAlg:3},
    {time:'\u008512\u0085:30:00'}, {time:'\ufeff12\ufeff:30:00'}, {time:'\u180e12\u180e:30:00'},
    {timeAlg:'\ufeff0\ufeff'}, {timeAlg:'\u00850\u0085'},
    {date:' 1990/05/18 12:34:56 '}, {date:'+1990-05-18'}, {date:'1990-05-18\u00a0'},
    {time:'24:00:00',timeAlg:0}, {time:'24:00:00',timeAlg:3},
    {time:'12:60:00',timeAlg:0}, {time:'12:30:60',timeAlg:3},
    {date:'1582-10-15',time:'00:00:00',lon:0,timeAlg:1},
    {date:'1582-10-15',time:'00:00:00',lon:0,timeAlg:2},
    {time:'1e100:0:0',timeAlg:0}, {time:'-1e100:0:0',timeAlg:0}, {time:'1e20:0:0',timeAlg:0},
    {time:'1e100:0:0',timeAlg:3}, {time:'-1e100:0:0',timeAlg:3}, {time:'1e20:0:0',timeAlg:3},
    {time:'13:1e100:0',timeAlg:0}, {time:'13:21:1e100',timeAlg:0}, {time:'1e100:0:0',timeAlg:1},
    {time:'13:21:1e-7',timeAlg:1}, {time:'13:21:1e-6',timeAlg:1}, {time:'13:1e-7:0',timeAlg:1},
];
sourceProbes.forEach((probe,index)=>add(`probe-${index}`,{...base,...probe}));
const sourceText=libraryBytes.toString('utf8');
function literal(marker){const start=sourceText.indexOf(marker)+marker.length;const end=sourceText.indexOf('];',start);return new Function('return '+sourceText.slice(start,end+1))();}
const leaps11=literal('var _LEAP_11 = '),leaps12=literal('var _LEAP_12 = ');
const yearNumbers=[...new Set([1,2,3,99,100,221,237,689,700,1581,1582,1583,1600,1700,1800,1900,2000,2020,2023,2025,2026,2033,9998,9999,...leaps11,...leaps12,
    ...Array.from({length:Math.ceil(9999/53)},(_,i)=>i*53+1)])].filter(y=>y>=1&&y<=9999).sort((a,b)=>a-b);
const yearCases=yearNumbers.map(year=>{const ly=LunarYear.fromYear(year);return {year,months:ly.getMonths().map(month=>({year:month.getYear(),month:month.getMonth(),dayCount:month.getDayCount(),firstJd:month.getFirstJulianDay(),index:month.getIndex()})),jieQiJd:ly.getJieQiJulianDays()};});
fs.mkdirSync(resources,{recursive:true});
const tables=Object.fromEntries(['NUT_B','DT_AT','XL0','XL1','QI_KB','QB','SHUO_KB','SB'].map(name=>[name,ShouXingUtil[name]]));
Object.assign(tables,{LEAP_11:leaps11,LEAP_12:leaps12,NUMBER:LunarUtil.NUMBER,MONTH:LunarUtil.MONTH,DAY:LunarUtil.DAY,SHENGXIAO:LunarUtil.SHENGXIAO,JIE_QI_IN_USE:LunarUtil.JIE_QI_IN_USE});
const tablesBytes=Buffer.from(JSON.stringify(tables)+'\n');
fs.writeFileSync(path.join(resources,'source-coefficients.json'),tablesBytes);
fs.copyFileSync(path.join(modulePath,'LICENSE'),path.join(resources,'LICENSE'));
const manifest={library:'lunar-javascript',version:pkg.version,npm:pinned,sources:sourceRecords,sourceTable:{file:'source-coefficients.json',sha256:hash(tablesBytes)},method:'Only original immutable numerical and naming tables. No computed date, pillar, lunar-year or luck result is imported into production.'};
fs.writeFileSync(path.join(resources,'SOURCE.json'),JSON.stringify(manifest,null,2)+'\n');
fs.mkdirSync(path.dirname(output),{recursive:true});
fs.writeFileSync(output,JSON.stringify({generator:path.basename(import.meta.url),version:pkg.version,sources:sourceRecords,cases,yearCases},null,0)+'\n');
console.log(JSON.stringify({cases:cases.length,validCases:cases.filter(c=>c.expected).length,rejectedCases:cases.filter(c=>c.error).length,yearCases:yearCases.length,sourceTableBytes:tablesBytes.length,oracleBytes:fs.statSync(output).size}));
