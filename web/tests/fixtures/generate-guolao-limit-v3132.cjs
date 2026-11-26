// Generate independent synthetic goldens from the checked v3.13.2 reference
// Java anchor fixture and the reference's actual limit facts and formatters.
const fs = require('fs');
const path = require('path');
const cp = require('child_process');
const { Solar } = require('lunar-javascript');
const ref = process.env.HOROSA_REFERENCE_ROOT || path.join(process.env.USERPROFILE, 'Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c');
const revision = 'af88b0de95796e3b3024ca9f7709bd5312a96f7e';
const files = ['astrostudyui/src/components/guolao/GuoLaoMoiraPanel.js', 'astrostudyui/src/components/guolao/main/snapshot.js',
  'astrostudyui/src/components/guolao/guolaoMoiraTables.js', 'astrostudyui/src/components/guolao/guolaoTransit.js',
  'astrostudyui/src/components/guolao/guolaoData.js', 'astrostudyui/src/components/guolao/GuoLaoMoiraWheel.js'];
cp.execFileSync('git', ['diff', '--exit-code', revision, '--', ...files], { cwd: ref, stdio: 'ignore' });
const [panel, snapshot, tables, transit, data, wheel] = files.map(f => fs.readFileSync(path.join(ref, f), 'utf8'));
function fn(src, name) {
  const start = src.indexOf(`function ${name}(`);
  if (start < 0) throw Error(`missing function ${name}`);
  const endLine = src.indexOf('\n', start);
  const first = src.slice(start, endLine).trimEnd();
  if (first.endsWith('}')) return first;
  const end = src.indexOf('\n}', start);
  if (end < 0) throw Error(`missing end ${name}`);
  return src.slice(start, end + 2);
}
function constant(src, name) {
  const start = src.indexOf(`const ${name} =`);
  if (start < 0) throw Error(`missing constant ${name}`);
  return src.slice(start, src.indexOf(';', start) + 1);
}
const declarations = [
  ...['SIGN_BRANCH', 'FLY_SEQ_YANG1', 'FLY_SEQ_YING1', 'FLY_SEQ_YANG2', 'FLY_SEQ_YING2', 'FLY_SEQ_HALF_SHIFT', 'CHILD_SEQ', 'LIMIT_SEQ'].map(x => constant(tables, x)),
  ...['smallLimitBranch', 'flyLimitBranches', 'childBaseOf', 'childAgeLimitYears', 'childYearsSpan', 'childLimitBranch', 'monthLimitBranch', 'lunarMonthNumFromBranch', 'limitDegreeSpan'].map(x => fn(tables, x)),
  ...['ZHI', 'PALACE_NAMES_REVERSE', 'TONGXIAN_PALACES'].map(x => constant(transit, x)), constant(data, 'DONGWEI_PALACE_YEARS'),
  ...['ziIndex', 'computeDongwei', 'computeXiaoxian', 'computeYuexian', 'computeTongxian'].map(x => fn(transit, x)),
  ...['safeMap', 'isEclipticDisplay', 'objectLon', 'getBazi', 'textFromBaziPole', 'readBaziPole', 'baziStemBranch', 'glZiChar', 'findObject'].map(x => fn(panel, x)),
  fn(wheel, 'norm'), fn(wheel, 'stemBranchForYear'), constant(wheel, 'STEM_BRANCHES'),
  ...['birthYearBasis', 'birthJdFromFields', 'chartZoneHours', 'localTermWallMs', 'solarTermBoundaryMs'].map(x => fn(wheel, x)),
  fn(wheel, 'limitSegments'), fn(wheel, 'buildGuolaoLimitTable'), fn(wheel, 'currentLimitIndex'),
  fn(snapshot, 'buildGuolaoLimitCalcSection'), fn(snapshot, 'buildGuolaoLimitSection'),
  `const GL_ZHI='子丑寅卯辰巳午未申酉戌亥';
   const HOUSE_BRANCH=['命宫','财帛','兄弟','田宅','男女','奴仆','夫妻','疾厄','迁移','官禄','福德','相貌'];
   const AstroConst={SUN:'Sun'}; const glDongwei=computeDongwei, glTongxian=computeTongxian, glXiaoxian=computeXiaoxian, glYuexian=computeYuexian;
   const buildLimitTable=buildGuolaoLimitTable;
   const findChartObject=(chart,id)=>chart.objects.find(o=>o.id===id);
   const lifeDegree=()=>globalThis.__guolaoStaticLife;
   const moiraBirthYearBasis=birthYearBasis;
   // These test dates are modern, where the reference civil wall axis is Date.UTC.
   // Its null-zone seed returns the lunar-javascript Beijing wall time unchanged.
   const civilWallMs=(y,m,d,h=0,mi=0,s=0)=>Date.UTC(y,m-1,d,h,mi,s);
   const buildLocalJieqiYearSeed=(y)=>{
     if(y<1||y>9999)return null;
     const table=globalThis.__guolaoSolar.fromYmd(y,7,1).getLunar().getJieQiTable();
     return Object.fromEntries(['立春','冬至'].filter(k=>table[k]).map(k=>[k,{time:table[k].toYmdHms()}]));
   };`,
].join('\n');
const from = panel.indexOf('// 飞限/童限/小限/月限/限度(照 Moira)');
const to = panel.indexOf('\n\treturn {', from);
if (from < 0 || to < 0) throw Error('missing reference limit facts');
const calculate = new Function(declarations + `
  return function(row) {
    const {rootValue, params, transitParams, transitRoot, life, display, fields} = row;
    const birthChart=rootValue.chart, birthYear=Number(params.date.split('/')[0]);
    const transitYear=Number(transitParams.date.split('/')[0]), age=transitYear-birthYear+1;
    const transitYearText=stemBranchForYear(transitYear), baziObj=getBazi(rootValue);
    const limitChildBase=Number(display.limitChildBase)===10?10:9;
    ${panel.slice(from, to)}
    return {calc:buildGuolaoLimitCalcSection({limits,runLaw}), table:buildGuolaoLimitSection(birthChart,fields,params,display.minorLimitType,display.tongxianBase,display)};
  };`)();
const anchors = JSON.parse(fs.readFileSync(path.join(__dirname, 'ai-guolao-masters-v3132-oracle.json'), 'utf8')).cases;
const chart = JSON.parse(fs.readFileSync(path.join(__dirname, 'ai-guolao-full-chart-synthetic.json'), 'utf8'));
globalThis.__guolaoSolar = Solar;
function staticLife(chart, mode) {
  const object = chart.objects.find(x => x.id === (mode === 'asc' ? 'Asc' : 'LifeMasterDeg74'));
  return chart.displayCoord === 'ecliptic' ? object.lon : object.ra;
}
const ages = [1, 5, 10, 14, 20, 36, 75, 80, 95, 107, 108, 41];
const modes = ['', 'dongwei', 'tong', 'minor', 'month'];
const transitMonthPole = Solar.fromYmdHms(2026, 9, 15, 12, 0, 0).getLunar().getEightChar().getMonth();
const cases = ages.map((age, i) => {
  const item = anchors[i + 3];
  const rootValue = structuredClone(chart);
  const birthYear = 2027 - age, date = `${birthYear}/07/15`;
  rootValue.params.birth = `${date.replaceAll('/', '-')} ${item.params.time}`;
  rootValue.params.guolaoLifeMode = item.params.guolaoLifeMode;
  rootValue.chart.displayCoord = item.coord;
  for (const [id, [lon, ra]] of Object.entries(item.positions)) Object.assign(rootValue.chart.objects.find(x => x.id === id), {lon,ra});
  const sun = rootValue.chart.objects.find(x => x.id === 'Sun');
  sun.lon = (112.43 + i * 7.17) % 360;
  sun.ra = (114.22 + i * 9.31) % 360;
  const minorLimitType = modes[i % modes.length], limitChildBase = i % 2 ? 10 : 9;
  const tongxianBase = ['tong10', 'gu9', 'xu11'][i % 3];
  const params = { date, time:item.params.time, guolaoLifeMode:item.params.guolaoLifeMode, guolaoBodyMode:item.params.guolaoBodyMode };
  rootValue.chart.params = {date, time:item.params.time, zone:'+08:00'};
  const transitParams = { date:'2026/09/15', time:'12:00:00' };
  const transitRoot = { nongli:{bazi:{month:{text:transitMonthPole}}} };
  const display = {minorLimitType,limitChildBase,tongxianBase,limitYearBoundary:'gregorian'};
  globalThis.__guolaoLife = item.anchors.life.longitude;
  globalThis.__guolaoStaticLife = staticLife(rootValue.chart, item.params.guolaoLifeMode);
  const result = calculate({rootValue,params,transitParams,transitRoot,life:item.anchors.life,display,fields:{}});
  return {id:`limit-${i}`, age, date, time:item.params.time, coord:item.coord, lifeMode:item.params.guolaoLifeMode,
    bodyMode:item.params.guolaoBodyMode, positions:item.positions, sun:{lon:sun.lon,ra:sun.ra},
    minorLimitType,limitChildBase,tongxianBase,transitMonthPole,...result};
});
const boundaryInputs = [
  ['lichun','1990/02/03','12:00:00','+08:00'],
  ['lichun','1990/02/05','12:00:00','+08:00'],
  ['dongzhi','1990/12/21','12:00:00','+08:00'],
  ['dongzhi','1990/12/23','12:00:00','+08:00'],
  ['lichun','1990/02/04','12:00:00','-05:30'],
  ['dongzhi','1990/12/22','12:00:00','+05:30'],
  // Explicit chart terms are local wall time; the reference truncates seconds.
  ['lichun','1990/02/04','12:00:30','+08:00','1990-02-04 12:00:59'],
  ['dongzhi','1990/12/22','12:00:30','+08:00','1990-12-22 12:00:59'],
  ['lichun','1990/02/04','00:00:00','-0530'],
  ['dongzhi','1990/12/22','10:00:00','+0530'],
  ['lichun','1990/02/04','00:00:30','+08:00','1990-02-04'],
];
const boundaryCases = boundaryInputs.map(([mode,date,time,zone,explicit], i) => {
  const item = anchors[i + 3], rootValue = structuredClone(chart);
  rootValue.chart.params = {date,time,zone};
  rootValue.chart.displayCoord = item.coord;
  for (const [id, [lon, ra]] of Object.entries(item.positions)) Object.assign(rootValue.chart.objects.find(x => x.id === id), {lon,ra});
  if (explicit) rootValue.chart.nongli.jieqi = {[mode]:explicit};
  const params = {date,time,guolaoLifeMode:item.params.guolaoLifeMode,guolaoBodyMode:item.params.guolaoBodyMode};
  const display = {minorLimitType:'',limitChildBase:i%2?10:9,tongxianBase:'tong10',limitYearBoundary:mode};
  globalThis.__guolaoLife = item.anchors.life.longitude;
  globalThis.__guolaoStaticLife = staticLife(rootValue.chart, item.params.guolaoLifeMode);
  const result = calculate({rootValue,params,transitParams:{date:'2026/09/15',time:'12:00:00'},
    transitRoot:{nongli:{bazi:{month:{text:transitMonthPole}}}},life:item.anchors.life,display,fields:{}});
  return {id:`boundary-${i}`,date,time,zone,mode,explicit,coord:item.coord,lifeMode:item.params.guolaoLifeMode,
    bodyMode:item.params.guolaoBodyMode,positions:item.positions,limitChildBase:display.limitChildBase,table:result.table};
});
const clockInputs = [
  ['2026-09-07T14:41:15Z','+08:00',480],
  ['2026-09-07T14:41:17Z','-05:30',-330],
  ['2026-12-31T17:00:00Z','+08:00',480],
  ['2026-12-31T17:00:00Z','-05:30',-330],
  ['2026-09-15T04:00:00Z','+08:00',480,'乙酉'],
];
const clockCases = clockInputs.map(([now,zone,offset,monthGanzi], i) => {
  const sample = cases[4], item = anchors[7], rootValue = structuredClone(chart);
  rootValue.params.birth = `${sample.date.replaceAll('/', '-')} ${sample.time}`;
  rootValue.chart.params = {date:sample.date,time:sample.time,zone};
  rootValue.chart.displayCoord = sample.coord;
  for (const [id, [lon, ra]] of Object.entries(sample.positions)) Object.assign(rootValue.chart.objects.find(x => x.id === id), {lon,ra});
  Object.assign(rootValue.chart.objects.find(x => x.id === 'Sun'), sample.sun);
  if (monthGanzi) rootValue.chart.nongli.bazi.month.ganzi = monthGanzi;
  const parts = d => [d.getUTCFullYear(),d.getUTCMonth()+1,d.getUTCDate(),d.getUTCHours(),d.getUTCMinutes(),d.getUTCSeconds()];
  const local = new Date(Date.parse(now)+Number(offset)*60000), bj = new Date(Date.parse(now)+480*60000);
  const localIso = local.toISOString();
  const transitParams = {date:localIso.slice(0,10).replaceAll('-','/'),time:localIso.slice(11,19)};
  const transitMonth = Solar.fromYmdHms(...parts(bj)).getLunar().getEightChar().getMonth();
  const transitRoot = {nongli:{bazi:{month:{text:transitMonth}}}};
  const params = {date:sample.date,time:sample.time,guolaoLifeMode:sample.lifeMode,guolaoBodyMode:sample.bodyMode};
  const display = {minorLimitType:'month',limitChildBase:sample.limitChildBase,tongxianBase:'tong10',limitYearBoundary:'gregorian'};
  globalThis.__guolaoLife = item.anchors.life.longitude;
  globalThis.__guolaoStaticLife = staticLife(rootValue.chart, sample.lifeMode);
  const {calc} = calculate({rootValue,params,transitParams,transitRoot,life:item.anchors.life,display,fields:{}});
  return {id:`clock-${i}`,now,zone,localDate:localIso.slice(0,10),localTime:localIso.slice(11,19),monthGanzi,calc};
});
// At this threshold the static wheel uses the full coordinate, while the
// Java rule-layer anchor supplied to the facts panel is rounded to four digits.
const precisionRoot = structuredClone(chart);
precisionRoot.chart.params = {date:'1990/01/01',time:'00:00:00',zone:'+08:00'};
precisionRoot.chart.displayCoord = 'ecliptic';
precisionRoot.chart.objects.find(x => x.id === 'Asc').lon = 91.49996;
const precisionLife = {longitude:91.5,zi:'未'};
globalThis.__guolaoStaticLife = 91.49996;
const precisionCase = calculate({rootValue:precisionRoot,params:{date:'1990/01/01',time:'00:00:00',guolaoLifeMode:'asc'},
  transitParams:{date:'2026/09/15',time:'12:00:00'},transitRoot:{nongli:{bazi:{month:{text:transitMonthPole}}}},
  life:precisionLife,display:{minorLimitType:'',limitChildBase:9,tongxianBase:'tong10',limitYearBoundary:'gregorian'},fields:{}});
fs.writeFileSync(path.join(__dirname,'ai-guolao-limit-v3132-oracle.json'),JSON.stringify({reference:`v3.13.2 ${revision}`, now:'2026-09-15T04:00:00Z', cases,boundaryCases,clockCases,precisionCase},null,2)+'\n');
console.log(`Generated ${cases.length} limit, ${boundaryCases.length} year-boundary and ${clockCases.length} transit-clock reference cases.`);
