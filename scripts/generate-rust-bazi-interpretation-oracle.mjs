/**
 * Execute the original pure UI calculation modules as a test-only oracle.
 * Import/export syntax is adapted only for this local harness; function bodies
 * are read unchanged from the read-only reference. Rust never runs this file.
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const option = (name, fallback) => { const i = args.indexOf(name); return i < 0 ? fallback : args[i + 1]; };
const reference = path.resolve(option('--reference-root', ''));
if (!option('--reference-root')) throw new Error('--reference-root is required');
const columnsPath = path.resolve(option('--columns-oracle', 'rust/horosa-bazi/test-data/bazi-columns-oracle.json'));
const output = path.resolve(option('--output', 'rust/horosa-bazi/test-data/bazi-interpretation-oracle.json'));
const resources = path.resolve(option('--resource-dir', 'rust/horosa-bazi/resources/bazi'));
for (const destination of [output, resources]) {
    if (destination === reference || destination.startsWith(reference + path.sep)) throw new Error('Outputs must be outside the read-only reference');
}
const hash = data => crypto.createHash('sha256').update(data).digest('hex');
const sourceRecords = [];
function load(name, exports, constants, dependencies = {}) {
    const relative = 'astrostudyui/src/utils/' + name + '.js';
    const raw = fs.readFileSync(path.join(reference, relative));
    sourceRecords.push({file: relative, sha256: hash(raw)});
    const adapted = raw.toString('utf8')
        .replace(/^import[^\r\n]+;\r?\n/gm, '')
        .replace(/export default \w+;/g, '')
        .replace(/export function /g, 'function ');
    const returnValue = '{' + exports.join(',') + ', constants:{' + constants.join(',') + '}}';
    return new Function(...Object.keys(dependencies), adapted + '\nreturn ' + returnValue)(...Object.values(dependencies));
}
const tiao = load('baziTiaoHou', ['computeTiaoHou'], ['TIAOHOU','CLIMATE']);
const za = load('baziZaGe', ['computeZaGe'], ['RI_DE','RI_GUI','FU_DE_XIU','JIN_SHEN','PILLARS','ZHI_ORDER','LU_OF','GUI_OF','CHONG_OF']);
const wx = load('baziWuxing', ['computeWuxingStrength'], ['EL_KEYS','EL_LABEL','GEN_BY','DEFAULT_WEIGHTS','PILLARS','BRANCH_SEASON','SEASON_STATE','STATE_SCORE','LU_ZHI','REN_ZHI','CHANG_SHENG_ZHI','KU_ZHI','ROOT_SCORE','PILLAR_CN']);
const ge = load('baziGejuYongShen', ['computeGejuYongShen'], ['EL_LABEL','GEN','GEN_BY','KE','KE_BY','GE_NAME','WU_HE','ZHUAN_WANG','ZHI_CHONG','ZHI_XING','GAN_HE_PAIR','GE_JI'], {computeTiaoHou: tiao.computeTiaoHou, computeZaGe: za.computeZaGe});
const fen = load('baziFenYe', ['computeFenYe'], ['FENYE_COMMON','FENYE_FAJUE','VERSION_LABEL']);
function calculate(columns, params) {
    const fenYe = params.daysAfterJie != null ? fen.computeFenYe(columns.month.branch.cell, params.daysAfterJie, params.fenyeVersion) : null;
    const options = {...params, siLingGan: fenYe ? fenYe.ruler.gan : (params.siLingGan || '')};
    const wuxingStat = wx.computeWuxingStrength(columns, options);
    return {wuxingStat, gejuYongShen: ge.computeGejuYongShen(columns, wuxingStat), fenYe};
}
const columnsBytes = fs.readFileSync(columnsPath);
const data = JSON.parse(columnsBytes.toString('utf8'));
const cases = [];
function add(source, id, params = {}) {
    const expected = calculate(source.expected, params);
    cases.push({id, calendar: source.calendar, columnParams: source.params, params, expected});
}
for (const c of data.cases) add(c, c.id);
const selected = data.cases.filter(c => c.id.startsWith('cycle-') && c.params.phaseType === 0 && c.params.minggongMethod === 'shufa');
for (const c of selected) {
    for (const [name, options] of [
        ['fenye-explicit',{cangVersion:'fenye',siLingGan:c.expected.month.stemInBranch[0].cell}],
        ['fenye-fallback',{cangVersion:'fenye'}],
        ['custom-weights',{weights:{tianGan:80,cangBenQi:140,cangZhongQi:45,cangYuQi:12,monthMult:2.125}}],
        ['custom-thresholds',{strongCut:.7,weakCut:.3}],
        ['zero-weights',{weights:{tianGan:0,cangBenQi:0,cangZhongQi:0,cangYuQi:0,monthMult:0}}],
        ['negative-weights',{weights:{tianGan:-5,cangBenQi:60,cangZhongQi:12,cangYuQi:5,monthMult:.8}}],
    ]) add(c, c.id + '-' + name, options);
    const baseline = calculate(c.expected, {}).wuxingStat;
    const ratio = baseline.dayMaster.same / baseline.total;
    add(c, c.id + '-exact-cut', {strongCut:ratio,weakCut:ratio});
}
// Source-valid option conversion and IEEE values immediately below decimal
// rounding ties. These caught discrepancies during an independent review.
const coercionOptions = [
    {weights:{cangBenQi:null}}, {weights:{cangZhongQi:null}},
    {weights:{tianGan:true}}, {weights:{cangBenQi:'50'}}, {weights:{tianGan:'100'}},
    {strongCut:false}, {strongCut:''}, {strongCut:' 0.2 '}, {strongCut:'\u0085'},
    {cangVersion:'fenye',daysAfterJie:false}, {cangVersion:'fenye',daysAfterJie:''},
    {cangVersion:'fenye',daysAfterJie:'0x7'}, {weights:false},
    {weights:{tianGan:' '}}, {weights:{tianGan:'junk'}}, {weights:[]},
    {weights:{tianGan:0.049999999999999996,cangBenQi:0,cangZhongQi:0,cangYuQi:0,monthMult:1}},
];
for (const [index, options] of coercionOptions.entries()) add(selected[0], 'source-coercion-'+index, options);
// Obtain complete supplemental FourColumns from the same unchanged original
// Java metadata harness. These are independent input graphs, not handmade
// partial dictionaries, and cover rare source interpretation forms.
const supplemental = [
    {id:'rare-ziyaosi',pillars:['甲子','丁卯','甲子','甲子']},
    {id:'rare-chouyaosi-true',pillars:['壬申','癸丑','辛丑','己丑']},
    {id:'rare-chouyaosi-broken',pillars:['甲子','丁丑','辛丑','己丑']},
    {id:'rare-jinglancha-true',pillars:['壬子','戊申','庚辰','甲申']},
    {id:'rare-jinglancha-broken',pillars:['甲子','壬申','庚辰','丙子']},
    {id:'rare-gonglu-true',pillars:['乙酉','己卯','癸亥','癸丑']},
    {id:'rare-gonglu-broken',pillars:['甲子','丁卯','癸亥','癸丑']},
    {id:'rare-congshi',pillars:['甲申','庚午','甲戌','癸酉'],options:{weights:{tianGan:0}}},
];
const gans='甲乙丙丁戊己庚辛壬癸', zhis='子丑寅卯辰巳午未申酉戌亥';
for (let day=0;day<10;day++) {
    for (let month=0;month<12;month++) {
        const monthStem=(2+(month+10)%12)%10;
        supplemental.push({id:'day-month-'+gans[day]+'-'+zhis[month],pillars:['甲子',gans[monthStem]+zhis[month],gans[day]+zhis[day],gans[(day%5)*2]+'子']});
    }
}
const javaHarness = path.resolve(option('--java-harness','.data/bazi-columns-oracle-harness'));
const mavenRoot=path.join(process.env.USERPROFILE||process.env.HOME,'.m2','repository');
const jars=[['jackson-annotations','2.9.0'],['jackson-core','2.9.8'],['jackson-databind','2.9.8']].map(([name,v])=>path.join(mavenRoot,'com','fasterxml','jackson','core',name,v,name+'-'+v+'.jar'));
const drivers=supplemental.map(c=>JSON.stringify({phaseType:0,minggongMethod:'shufa',pillars:c.pillars})).join('\n')+'\n';
const compilerName=process.platform==='win32'?'javac.exe':'javac';
const compiler=(process.env.PATH||process.env.Path||'').split(path.delimiter).map(p=>path.join(p,compilerName)).find(p=>fs.existsSync(p));
const javaRuntime=option('--java',compiler?path.join(path.dirname(fs.realpathSync(compiler)),process.platform==='win32'?'java.exe':'java'):'java');
const javaResult=spawnSync(javaRuntime,['-cp',[path.join(javaHarness,'classes'),...jars].join(path.delimiter),'BaziColumnsOracle'],{input:drivers,encoding:'utf8',maxBuffer:32*1024*1024});
if (javaResult.status!==0) throw new Error('Supplemental original Java metadata failed: '+javaResult.stderr);
const javaLines=javaResult.stdout.trim().split(/\r?\n/);
if(javaLines.length!==supplemental.length)throw new Error('Wrong supplemental source record count');
for (const [i,c] of supplemental.entries()) {
    add({expected:JSON.parse(javaLines[i]),calendar:Object.fromEntries(['year','month','day','hour'].map((k,n)=>[k,{ganzi:c.pillars[n]}])),params:{phaseType:0,minggongMethod:'shufa'}},c.id,c.options||{});
}
const monthSamples = [];
for (const month of '子丑寅卯辰巳午未申酉戌亥') {
    const c = data.cases.find(c => c.params.phaseType === 0 && c.params.minggongMethod === 'shufa' && c.expected.month.branch.cell === month);
    if (!c) throw new Error('Missing original complete chart for month ' + month);
    monthSamples.push(c);
    for (const version of ['common','fajue']) {
        for (const day of [-1,0,6.999999,7,8.999999,9,9.999999,10,11.999999,12,12.999999,13,13.999999,14,29.999999,30,45]) {
            add(c, 'fenye-' + month + '-' + version + '-' + day, {cangVersion:'fenye',fenyeVersion:version,daysAfterJie:day});
        }
    }
}
fs.mkdirSync(resources, {recursive:true});
const replacer = (_, value) => value instanceof Set ? [...value] : value;
const tablesPath = path.join(resources, 'interpretation-source-tables.json');
const tables = {wuxing:wx.constants,geju:ge.constants,tiaohou:tiao.constants,zage:za.constants,fenye:fen.constants};
fs.writeFileSync(tablesPath, JSON.stringify(tables,replacer,2)+'\n','utf8');
fs.writeFileSync(path.join(resources,'interpretation-source-manifest.json'), JSON.stringify({method:'Static data constants evaluated from unchanged original UI modules. Calculation results live only in the test oracle.',sources:sourceRecords,tables:{file:path.basename(tablesPath),sha256:hash(fs.readFileSync(tablesPath))}},null,2)+'\n','utf8');
fs.mkdirSync(path.dirname(output),{recursive:true});
const coverage={geju:new Set(),bian:new Set(),za:new Set(),cheng:new Set(),roots:new Set(),schools:new Set()};
for(const c of cases){const g=c.expected.gejuYongShen;coverage.geju.add(g.geju.tenGod);coverage.cheng.add(g.chengBai.verdict);for(const s of g.schools||[])coverage.schools.add(s.school);for(const s of g.bianGe||[])coverage.bian.add(s.type);for(const s of g.zaGe||[])coverage.za.add(s.name);for(const s of c.expected.wuxingStat.dimensions.deDi.roots)coverage.roots.add(s.type);}
fs.writeFileSync(output,JSON.stringify({generator:path.basename(import.meta.filename),method:'Original pure JS function bodies executed with complete original Java FourColumns input, including 83 birthdate cases, 60 sexagenary day pillars, all phases/palace variants, custom weights/thresholds, all 120 day-stem/month TiaoHou pairs, rare miscellaneous/variant forms and FenYe segment boundaries.',sources:sourceRecords,columnsOracle:{file:path.basename(columnsPath),sha256:hash(columnsBytes)},supplementalColumns:{sourceDriverSha256:hash(fs.readFileSync(path.join(javaHarness,'src','BaziColumnsOracle.java'))),cases:supplemental.length},coverage:Object.fromEntries(Object.entries(coverage).map(([k,v])=>[k,[...v].sort()])),cases})+'\n','utf8');
console.log('Generated '+cases.length+' original UI interpretation cases; '+selected.length+' cycle charts, '+monthSamples.length+' month branches; source tables '+hash(fs.readFileSync(tablesPath)));
