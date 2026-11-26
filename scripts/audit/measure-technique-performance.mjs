import { parseArgs } from 'node:util';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { BrowserSession } from './lib/browser-session.mjs';
import { compareBrowserOracle, readBrowserOracle, validateBrowserOracle } from './lib/technique-browser-oracle.mjs';
import { classifyTechniqueCatalogue, compareCatalogueOracles } from './lib/technique-catalogue-coverage.mjs';

function numerology(label, field = '[aria-label="四柱"] strong') {
  const board = `[aria-label="${label}盘面"]`;
  return { label, family: 'shusuan', data: `${board} ${field}`, signature: board, signatureText: true };
}

const derivedPositions = '[aria-label="派生盘真实黄经"] tbody';
const returnMoment = '.direction-return-moment';
const targetMoment = { targetDate: '2026-06-15', targetTime: '12:30:25' };
const returnDateTime = '\\d{4}[/-]\\d{2}[/-]\\d{2} \\d{2}:\\d{2}:\\d{2}';
const partner = {
  secondDate: '1987-03-15', secondTime: '12:00:00', secondZone: '+08:00',
  secondLatitude: '26.066666666666666', secondLongitude: '119.31666666666666',
};
const secondGender = { key: 'secondGender', label: '第二人性别', value: 'female', option: '女' };
function relationship(label, data = `section[aria-label="${label}"] svg[role="img"]`) {
  return { label, family: 'relativechart', workbench: 'synastry', input: partner, choice: secondGender, data };
}

function election(label, data, text) {
  return { label, family: 'zeri', root: `[aria-label="${label}工作台"]`, data, text, independentInput: true };
}

function almanac(label, data, text) {
  return { label, family: 'calendar', workbench: 'calendar', data, text, signatureText: true };
}

function auxiliary(label, data, options = {}) {
  return { label, family: 'auxchart', workbench: 'germany', data, ...options };
}

function divination(label, data, options = {}) {
  return { label, family: 'cnyibu', data, ...options };
}

// Each probe is inside the actual rendered chart, past the loading shell.
const scenarios = {
  astrology: { label: '占星', data: '.pc-astro-wheel-stage svg[role="img"], svg[aria-label="本命星盘，点击星曜查看判读"]' },
  bazi: { label: '八字', data: '[aria-label="四柱盘面"]', text: '天干[甲乙丙丁戊己庚辛壬癸]{4}地支[子丑寅卯辰巳午未申酉戌亥]{4}' },
  ziwei: { label: '紫微', data: '[aria-label="紫微盘面"] [data-capture-chart-only]', text: '命宫|命宮' },
  qizhengkin: { label: '七政', data: '.qizheng-wheel-viewport svg[viewBox]' },
  india: {
    label: '印占', data: '[aria-label="当前印占盘面"]', text: '^(当前显示|并列)：D\\d+',
    signature: '.horosa-vedic-chart-stage',
  },
  guazhan: { label: '六爻', data: '[data-testid="liuyao-hex-ben"] ol > li:nth-child(6)', signature: '[data-testid="liuyao-hexagram-board"]' },
  direction: {
    label: '星运', root: '[aria-label="星运推运"]',
    data: '[aria-label="主限推运数据表格"] tbody tr:first-child, [aria-label="主限推运事件流卡片"] article:first-child',
    text: '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}',
  },
  qimen: {
    label: '遁甲',
    data: '[aria-label="奇门九宫方阵盘"]:has(.horosa-dunjia-cell:nth-child(9))',
    text: '[开開休生伤傷杜景死惊驚]',
  },
  'liureng-gods': {
    label: '六壬',
    data: ':is([aria-label="六壬方盘"], [aria-label="大六壬天地盘十二宫方阵"]):has([aria-label^="地盘子，天盘"])',
  },
  taiyi: {
    label: '太乙',
    data: '[data-testid="taiyi-stage"]:has([data-testid="taiyi-backend-ok"]) svg[viewBox]',
  },
  sanshi: {
    label: '三式',
    data: '[aria-label="三式合一盘面"]:has([aria-label="三式星曜外圈"]):has(.sanshi-qimen-mark):has(.sanshi-four-lessons strong:not(:empty))',
    signature: '[aria-label="三式合一盘面"]',
    signatureText: true,
  },
  fenzhi: {
    label: '分至',
    data: '[aria-label="二十四节气交节时刻与四柱纳音"] .fenzhi-term-card:nth-child(24)',
    text: '\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}:\\d{2}[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]',
    independentInput: true,
  },
  quant: auxiliary('量化盘', 'svg[aria-label="量化盘星盘"]'),
  'aux-relocation': auxiliary('重置盘', '[aria-label="重置盘"] .aux-lab-wheel svg[role="img"]'),
  'aux-harmonic': auxiliary('调波盘', '[aria-label="调波盘"] .aux-lab-wheel svg[role="img"]'),
  'aux-dice': auxiliary('骰子', 'svg[aria-label="骰子星盘"]', {
    independentInput: true, action: ['见证奇迹', '投掷骰子'],
  }),
  horary: auxiliary('卜卦盘', 'svg[aria-label="卜卦星盘"]'),
  electional: auxiliary('择日盘', 'svg[aria-label="择日星盘"]'),
  mundane: auxiliary('世俗盘', '[aria-label="世俗盘面"][aria-busy="false"] svg[aria-label="世俗星盘"]:has([data-natal-point="Moon"])', {
    independentInput: true,
  }),
  babylonian: auxiliary('巴比伦', '[aria-label="巴比伦个人星盘"] .babylon-reference-wheel svg[role="img"]:has(text[fill="var(--babylon-planet-moon)"]):has(text[fill="var(--babylon-planet-sun)"])'),
  transformchart: auxiliary('变换盘', '.aux-lab-stage svg[role="img"]'),
  zodiacsystems: auxiliary('黄道制', 'svg.aux-zodiac-ring:has(.aux-zodiac-body)', { signatureText: true }),
  acg: {
    label: '占星地图', family: 'auxchart', workbench: 'germany',
    data: '[aria-label="占星地图"] svg:has(.acg-lines path[d])',
    signature: '.acg-lines',
  },
  chart13: {
    label: '十三分盘', family: 'auxchart', workbench: 'germany',
    data: '[aria-label="十三分形星盘"] .aux-divisional-wheel svg[role="img"]',
  },
  chart12: {
    label: '十二分盘', family: 'auxchart', workbench: 'germany',
    data: '[aria-label="十二分星盘"] .aux-divisional-wheel svg[role="img"]',
  },
  draconic: {
    label: '龙盘', family: 'auxchart', workbench: 'germany',
    data: '[aria-label="龙盘"] .aux-lab-wheel svg[role="img"]',
  },
  shaozi: numerology('邵子神数'),
  tieban: numerology('铁板神数'),
  fendjing: numerology('鬼谷分定经'),
  beiji: numerology('北极神数', '[aria-label="年时"] strong'),
  nanji: numerology('南极神数'),
  chunzi: numerology('蠢子数'),
  canping: numerology('邵子参评数', '[aria-label="参评大运表"] tbody tr'),
  heluo: {
    label: '河洛理数', family: 'shusuan',
    data: '[aria-label="河洛理数原生选运"] .heluo-gua-pair:has(.heluo-line:nth-child(6))',
    signatureText: true,
  },
  zhengchuan: numerology('神数正传', '[aria-label="本命推算流程"] tbody tr'),
  'cetian-yiyu': {
    label: '策天飞星', family: 'mingother', data: '[aria-label="策天十二宫"]:has([data-testid="cetian-palace"]:nth-child(12))',
    signatureText: true,
  },
  xianqin: {
    label: '演禽', family: 'mingother', data: '[aria-label="演禽十二宫"]:has([data-testid="xianqin-palace"]:nth-child(12))',
    signatureText: true,
  },
  yizhangjing: {
    label: '一掌经', family: 'mingother', data: '.yizhangjing-palace-grid:has([data-board-branch="亥"])',
    signatureText: true,
  },
  dongya: { label: '东亚', family: 'mingother', data: 'svg.arts-diagram:has([aria-label*="出生日八卦"])' },
  zhufang: { label: '诸方', family: 'mingother', data: 'svg.arts-diagram:has(text:nth-of-type(4))', text: '长历\\d+\\.\\d+\\.\\d+\\.\\d+\\.\\d+', signatureText: true },
  suzhan: divination('宿盘', '.suzhan-chart-canvas svg[width]'),
  jinkou: divination('金口诀', '[aria-label="金口诀课盘"]:has(.jinkou-circle):has([aria-label="金口诀四位"] tr:nth-child(4))', {
    signatureText: true,
  }),
  tongshefa: divination('统摄法', '[aria-label^="统摄盘·"] table tr:nth-child(2) td:nth-child(2) > div > div', {
    independentInput: true, signature: '[aria-label^="统摄盘·"]', signatureText: true,
  }),
  wangji: divination('皇极经世', '[data-testid="wangji-conclusion"]', { signatureText: true }),
  wuzhao: divination('五兆', '.wuzhao-board', { signatureText: true }),
  taixuan: divination('太玄', '.taixuan-board', { signatureText: true }),
  guice: divination('皇极轨策', '.guice-board', { action: ['起卦'], allowRestored: true, signatureText: true }),
  xiaoliuren: divination('小六壬', '.xlr-board', {
    action: ['起课'], allowRestored: true, signatureText: true,
  }),
  xiaochengtu: divination('小成图', 'table[aria-label="小成图九宫盘"]:has(td[aria-label*="天盘"]:not([aria-label$="—"]))', {
    action: ['起卦'], allowRestored: true, independentInput: true,
  }),
  feigong: divination('飞宫小奇门', 'svg.fg-wheel[aria-label*="青龙落"]', {
    action: ['定局'], allowRestored: true,
  }),
  jingjue: divination('荆诀', '[data-testid="jingjue-conclusion"]', { signatureText: true }),
  shenyishu: divination('神易数', '[data-testid="shenyishu-conclusion"]', { signatureText: true }),
  geomancy: divination('地占', '.xy-geomancy-shield:has(.xy-geomancy-cell strong)', {
    independentInput: true, signatureText: true,
  }),
  lingqijing: divination('灵棋经', '[aria-label="灵棋盘"]:not([aria-busy="true"]) .lingqi-board-result', {
    action: ['掷棋起卦', '掷棋'], independentInput: true, signatureText: true,
  }),
  analysis: { label: '占星综合分析', data: '[aria-label="分析盘结论"] dl dd', signature: '[aria-label="分析盘结论"]', signatureText: true },
  harmonic: { label: '谐波盘', data: `${derivedPositions} tr:nth-child(3)`, signature: derivedPositions, signatureText: true },
  'draconic-direct': { label: '龙首盘', workbench: 'draconic', data: `${derivedPositions} tr:nth-child(3)`, signature: derivedPositions, signatureText: true },
  relocation: {
    label: '重定位盘', input: { relocationLatitude: '-33.86666666666667', relocationLongitude: '151.2' },
    data: '[aria-label="重定位盘坐标"]', text: '迁移位置 33s52，151e12',
    signature: '[aria-label="派生盘和关系评分"] svg[role="img"]',
  },
  secondary: { label: '次限与进展', input: targetMoment, data: '[aria-label="推运星盘"] svg[role="img"]' },
  profection: { label: '小限', input: targetMoment, data: '.profection-wheel svg[role="img"]' },
  solararc: { label: '太阳弧', input: targetMoment, data: '[aria-label="太阳弧与本命双圈盘"] svg[role="img"]' },
  solarreturn: { label: '太阳返照', input: targetMoment, data: returnMoment, text: returnDateTime, signatureText: true },
  lunarreturn: { label: '月亮返照', input: targetMoment, data: returnMoment, text: returnDateTime, signatureText: true },
  planetaryarc: { label: '行星弧', input: targetMoment, data: '[aria-label="行星弧向运星盘"] svg[role="img"]' },
  composite: {
    label: '组合盘（独立计算）', input: partner, choice: secondGender,
    data: 'svg[aria-label="实际星盘实际黄经"]:has([data-natal-point="Moon"])',
  },
  zodiacalrelease: {
    label: '黄道释放', root: 'body',
    data: '[data-technique-kind="zodiacalrelease"]:not([hidden]) [data-zr-current="true"] [aria-label="黄道星释整宫盘"] svg[role="img"]',
  },
  tarot: {
    label: '塔罗', data: '[aria-label="牌阵视窗"]:not([aria-busy="true"]) .tarot-card-body',
    signature: '.tarot-cards-stage', signatureText: true,
  },
  fengshui: {
    label: '风水', data: '.horosa-fengshui-liqi-chart svg.horosa-fs-luoshu > g:nth-child(9)',
    independentInput: true,
    setup: [{ selector: '[aria-label="风水画布与理气流派"]' }, { selector: '[role="option"]', text: '八宅 · 大游年' }],
  },
  planetarium: {
    label: '天文馆', root: '.xy-planetarium-page',
    data: '.planetarium-stage:has(canvas) .planetarium-scene-readout:not(.planetarium-scene-readout-tr)',
    ready: { selector: '.planetarium-scene-readout-tr span:nth-child(6) > b', text: '^[1-9]\\d*ms$' },
    signatureText: true,
    independentInput: true,
  },
  chart3d: {
    label: '3D星盘', root: 'body',
    data: '[data-technique-kind="chart3d"]:not([hidden]) [aria-label="3D 星盘画布"] canvas',
    signature: '[data-technique-kind="chart3d"]:not([hidden]) .space-stage svg.space-view',
  },
  'auxiliary-guasym': {
    label: '八卦类象', family: 'cntradition', data: '[aria-label="所选卦取象"] h2', independentInput: true,
    setup: [{ selector: 'select[aria-label="上卦"]', value: '乾' }, { selector: 'select[aria-label="下卦"]', value: '兑' }],
  },
  'auxiliary-gong12': {
    label: '十二串宫', family: 'cntradition', data: '[role="tabpanel"] [aria-label="金镖门十二串宫"] button > strong',
    independentInput: true,
    setup: [
      { selector: '[role="tab"]', text: '查询' },
      { selector: '[aria-label="太岁基点"]' },
      { selector: '[role="option"]', text: '子' },
    ],
  },
  'auxiliary-pithy': {
    label: '八字规则', family: 'cntradition', data: '[aria-label="天干三字诀"] li:nth-child(10)',
    independentInput: true,
  },
  'relative-compare': relationship('比较盘', 'svg[role="img"][aria-label^="比较盘："]'),
  'relative-composite': relationship('组合盘'),
  'relative-influence': relationship('影响盘'),
  'relative-midpoint': relationship('时空中点盘'),
  'relative-marks': relationship('马克斯盘'),
  'relative-scoring': { ...relationship('关系量化', '.relative-score-summary .relative-score-number'), text: '^\\d+(?:\\.\\d+)?$', signatureText: true },
  'relative-ashtakoota': { ...relationship('八重合', '.relative-ashtakoota-summary .relative-score-number'), text: '^\\d+(?:\\.\\d+)? / 36$', signatureText: true },
  tianxing: election('天星择日', '.tianxing-wheel svg[role="img"]'),
  qimenzeri: election('奇门择日', '[aria-label="奇门九宫方阵盘"]:has(.horosa-dunjia-cell:nth-child(9))'),
  huanglizeri: election('黄历择日', '.calendar-p4-cell[aria-selected="true"] .calendar-p4-cell-gz', '^[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]$'),
  bazizeri: election('八字择日', '[aria-label="四柱盘面"]', '天干[甲乙丙丁戊己庚辛壬癸]{4}地支[子丑寅卯辰巳午未申酉戌亥]{4}'),
  taiyizeri: election('太乙择日', '[data-testid="taiyi-stage"]:has([data-testid="taiyi-backend-ok"]) svg[viewBox]'),
  ziweizeri: election('紫微择日', '[aria-label="紫微盘面"] [data-capture-chart-only]', '命宫|命宮'),
  liurengzeri: election('六壬择日', '.liureng-zeri-caption', '日 · 月将[子丑寅卯辰巳午未申酉戌亥]'),
  sanshizeri: election('三式择日', '[data-testid="sanshi-unified-board"]'),
  qizhengzeri: election('七政择日', '.qizheng-wheel-viewport svg[viewBox]'),
  indiazeri: election('印度择日', '[aria-label="当前印占盘面"]', '^(当前显示|并列)：D\\d+'),
  nongli: almanac('农历', '[aria-label="选中日农历详情"]', '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]日'),
  huangli: almanac('老黄历', '[aria-label="老黄历工作台"] .calendar-p4-cell[aria-selected="true"]', '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]'),
  tongshu: almanac('通书择日', '[aria-label="董公本月逐日"] [aria-pressed="true"], [aria-label="乌兔逐日值星"] tbody', '[甲乙丙丁戊己庚辛壬癸][子丑寅卯辰巳午未申酉戌亥]'),
  rizi: almanac('日子馆', '[aria-label="个性化吉日榜"] tbody tr:first-child:has(button)', '\\d{4}-\\d{2}-\\d{2}'),
};
const defaultProfiles = [
  { id: 'technique-perf-a', name: '性能样例甲', gender: 'male', date: '1990-05-18', time: '10:00:00', zone: '+08:00', latitude: 30.25, longitude: 120.16666666666667, cityName: '杭州', createdAt: 1, updatedAt: 1 },
  { id: 'technique-perf-b', name: '性能样例乙', gender: 'female', date: '1988-12-03', time: '20:15:00', zone: '-05:00', latitude: 40.71, longitude: -74, cityName: '纽约', createdAt: 2, updatedAt: 2 },
];

const { values } = parseArgs({ options: {
  origin: { type: 'string' },
  techniques: { type: 'string' },
  widths: { type: 'string', default: '1440,390' },
  samples: { type: 'string', default: '3' },
  'summary-only': { type: 'boolean' },
  oracle: { type: 'string' },
} });
const origin = new URL(values.origin ?? 'about:blank');
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port || origin.href !== `${origin.origin}/`) {
  throw Error('Pass --origin http://127.0.0.1:PORT for an isolated local web preview');
}
const oracleBytes = values.oracle ? readFileSync(values.oracle) : null;
const oracle = oracleBytes ? validateBrowserOracle(JSON.parse(oracleBytes)) : null;
const clockMs = oracle?.clock === undefined ? null : Date.parse(oracle.clock);
const profiles = oracle ? [{ ...defaultProfiles[0], ...oracle.profile }, defaultProfiles[1]] : defaultProfiles;
const kinds = values.techniques?.split(',') ?? Object.keys(oracle?.cases ?? scenarios);
const fullCatalogue = !oracle && !values.techniques;
const registeredOracles = fullCatalogue ? (() => {
  const manifest = JSON.parse(readFileSync(new URL('../reference-test-workflow/manifest.json', import.meta.url)));
  const suite = manifest.suites.find(item => item.id === 'reference-technique-browser');
  return suite.oracles.flatMap(path => Object.keys(validateBrowserOracle(JSON.parse(
    readFileSync(new URL(`../../${path}`, import.meta.url)),
  )).cases));
})() : null;
const widths = values.widths.split(',').map(Number);
const repetitions = Number(values.samples);
if (kinds.some(kind => !Object.hasOwn(scenarios, kind)) || new Set(kinds).size !== kinds.length) {
  throw Error(`--techniques must be unique values from ${Object.keys(scenarios).join(',')}`);
}
if (oracle && kinds.some(kind => !Object.hasOwn(oracle.cases, kind))) {
  throw Error('Each selected technique must have a recorded browser oracle case');
}
if (new Set(widths).size !== widths.length || widths.some(width => !Number.isInteger(width) || width < 320 || width > 1920) ||
    !Number.isInteger(repetitions) || repetitions < 1 || repetitions > 20) {
  throw Error('Use --widths from 320 to 1920 and --samples from 1 to 20');
}

function visible(node) {
  return node?.getClientRects().length > 0 && getComputedStyle(node).visibility === 'visible';
}
function findButton(scope, label, actionOnly = false) {
  return Array.from(document.querySelectorAll(`:is(${scope}) button`)).find(button =>
    visible(button) && !button.disabled && button.getAttribute('aria-disabled') !== 'true' &&
    (!actionOnly || !button.hasAttribute('aria-expanded')) &&
    (button.getAttribute('aria-label') || button.textContent.trim()) === label);
}
function entry({ label, family }) {
  if (family) return findButton(`[data-catalog-entry="${family}"] .xy-menu-subtabs`, label);
  return findButton('[aria-label="常用技法"]', label) || findButton('[aria-label="术数技法列表"]', label);
}

function catalogueEntries() {
  const list = document.querySelector('[aria-label="术数技法列表"]');
  return Array.from(list?.querySelectorAll('[data-catalog-entry]') ?? []).map(card => ({
    id: card.getAttribute('data-catalog-entry'),
    label: card.querySelector('.tile-name-label')?.textContent.trim(),
    children: Array.from(card.querySelectorAll('.xy-menu-subtabs button'), button => button.textContent.trim()),
  }));
}
function workbenchSelector(kind, scenario) {
  return scenario.root ?? `[data-technique-kind="${scenario.workbench ?? kind}"]:not([hidden])`;
}
function resultSignature(kind, scenario) {
  const workbench = document.querySelector(workbenchSelector(kind, scenario));
  if (scenario.ready) {
    const status = workbench?.querySelector(scenario.ready.selector)?.textContent ?? '';
    if (!new RegExp(scenario.ready.text).test(status)) return null;
  }
  const result = Array.from(workbench?.querySelectorAll(scenario.data) ?? []).find(visible);
  if (!result || (scenario.text && !new RegExp(scenario.text).test(result.textContent))) return null;
  const signature = scenario.signature ? workbench.querySelector(scenario.signature) : result;
  return (scenario.signatureText ? signature?.textContent : signature?.outerHTML) ?? null;
}

function formChoiceReady(form, choice) {
  if (!choice || form.elements.namedItem(`option.${choice.key}`)?.value === choice.value) return true;
  const control = Array.from(form.querySelectorAll('[role="combobox"]')).find(node =>
    node.getAttribute('aria-label') === choice.label || Array.from(node.labels ?? []).some(label => label.textContent.trim() === choice.label));
  if (!visible(control)) return false;
  if (control.getAttribute('aria-expanded') !== 'true') control.click();
  const option = Array.from(document.querySelectorAll('[role="option"]')).find(node =>
    visible(node) && node.textContent.trim() === choice.option);
  option?.click();
  return false;
}

function applySetupStep({ selector, value, text, label }) {
  const controls = Array.from(document.querySelectorAll(selector)).filter(control =>
    visible(control) &&
    (text === undefined || control.textContent.replace(/\s+/gu, ' ').trim() === text) &&
    (label === undefined || control.getAttribute('aria-label') === label ||
      Array.from(control.labels ?? []).some(node => node.textContent.trim() === label)));
  if (controls.length !== 1) return false;
  const [control] = controls;
  if (control.disabled || control.getAttribute('aria-disabled') === 'true') return false;
  if (value === undefined && control instanceof HTMLElement) {
    const selectedTab = control.getAttribute('role') === 'tab' && control.getAttribute('aria-selected') === 'true';
    const alreadyActive = ['aria-checked', 'aria-pressed', 'aria-expanded'].some(name => control.getAttribute(name) === 'true');
    if (!alreadyActive && !selectedTab) control.click();
    return true;
  }
  if (control instanceof HTMLSelectElement) {
    if (!Array.from(control.options).some(option => option.value === value && !option.disabled)) return false;
    control.value = value;
  } else if (control instanceof HTMLInputElement && !control.readOnly) {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(control, value);
  } else return false;
  control.dispatchEvent(new Event('input', { bubbles: true }));
  control.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function clickWithRandomDraws(button, draws) {
  if (!draws) { button.click(); return; }
  const random = Math.random;
  let count = 0;
  try {
    Math.random = () => draws[count++] ?? random();
    button.click();
  } finally { Math.random = random; }
  if (count !== draws.length) throw Error(`Expected ${draws.length} action random draws, received ${count}`);
}

function measure(kind, scenario, changeProfile, expected) {
  const previous = changeProfile ? resultSignature(kind, scenario) : null;
  if (changeProfile && !previous) throw Error('Expected the previous profile result before switching');
  if (!changeProfile && resultSignature(kind, scenario)) throw Error('Result already visible on the catalogue');
  const button = changeProfile
    ? Array.from(document.querySelectorAll('.profile-card-item')).find(card =>
      card.querySelector('.profile-name')?.textContent.trim() === changeProfile)?.querySelector('.profile-switch-btn')
    : entry(scenario);
  if (!visible(button) || button.disabled) throw Error('Expected an actionable technique or profile button');
  const start = performance.now();
  button.click();
  return new Promise((resolve, reject) => {
    const setup = (scenario.setup ?? []).filter(step => !step.mobileOnly || matchMedia('(max-width: 767px)').matches);
    let nextStep = 0;
    let submittedAt = null;
    const resultDeadlineMs = 25000;
    const timeout = setTimeout(() => {
      const workbench = document.querySelector(workbenchSelector(kind, scenario));
      const message = workbench?.querySelector('[role="alert"], .planetarium-status.is-error')?.textContent.trim();
      const detail = setup[nextStep] ? ` waiting for ${setup[nextStep].selector}` : message ? ` (${message})` : '';
      reject(Error(`Expected visible ${kind} result${detail}`));
    }, resultDeadlineMs);
    let beforeAction = null;
    let resultDisappearedAfterAction = false;
    let readySignature = null;
    let readyAt = 0;
    function check() {
      if (performance.now() - start >= resultDeadlineMs) return;
      if (nextStep < setup.length) {
        if (applySetupStep(setup[nextStep])) nextStep++;
        requestAnimationFrame(check);
        return;
      }
      const restored = scenario.allowRestored && !changeProfile && submittedAt === null && resultSignature(kind, scenario);
      if (scenario.input && submittedAt === null) {
        const action = findButton(workbenchSelector(kind, scenario), '开始排盘');
        const fields = Object.entries(scenario.input).map(([key, value]) => [action?.form?.elements.namedItem(`option.${key}`), value]);
        if (action && fields.every(([field]) => field instanceof HTMLInputElement && visible(field)) &&
            formChoiceReady(action.form, scenario.choice)) {
          for (const [field, value] of fields) {
            field.value = value;
            field.dispatchEvent(new Event('input', { bubbles: true }));
            field.dispatchEvent(new Event('change', { bubbles: true }));
          }
          submittedAt = performance.now();
          action.click();
        }
      } else if (scenario.action && submittedAt === null && !restored) {
        const action = scenario.action.map(label => findButton(workbenchSelector(kind, scenario), label, true) ||
          findButton('[role="dialog"]', label, true)).find(Boolean);
        if (action) {
          beforeAction = resultSignature(kind, scenario);
          submittedAt = performance.now();
          try { clickWithRandomDraws(action, expected?.randomDraws); }
          catch (error) { clearTimeout(timeout); reject(error); return; }
        }
      }
      const current = resultSignature(kind, scenario);
      if (scenario.action && submittedAt !== null && !current) resultDisappearedAfterAction = true;
      if (((scenario.action || (scenario.input && !changeProfile)) && submittedAt === null && !restored) ||
          !current || (current === previous && (!scenario.action || !resultDisappearedAfterAction)) ||
          (current === beforeAction && !resultDisappearedAfterAction)) {
        readySignature = null;
        requestAnimationFrame(check);
        return;
      }
      if (current !== readySignature) {
        readySignature = current;
        readyAt = performance.now();
        requestAnimationFrame(check);
        return;
      }
      clearTimeout(timeout);
      const elapsedMs = Math.round(readyAt - start);
      const sinceClick = performance.getEntriesByType('resource').filter(resource => resource.startTime >= start);
      const assets = { scripts: 0, scriptBytes: 0, stylesheets: 0, stylesheetBytes: 0 };
      const resources = sinceClick.flatMap(resource => {
        const pathname = new URL(resource.name).pathname;
        if (pathname.startsWith('/assets/')) {
          if (/\.m?js$/.test(pathname)) {
            assets.scripts++;
            assets.scriptBytes += resource.encodedBodySize;
          } else if (pathname.endsWith('.css')) {
            assets.stylesheets++;
            assets.stylesheetBytes += resource.encodedBodySize;
          }
        }
        const interesting = /^\/api\/v1\/(?:charts\/calculate|calculate|chart-rpc|pc\/operations|predict\/native)\b/.test(pathname) ||
          /\/(?:ResultPanel|ModuleResults|AstroResultStudio|AstroDirectBoard|BaZiResultSection|ZiWeiStudio|QiZhengStudio|VedicStudio|LiuYaoNativeBoard|AuxiliaryChartBoard|AcgPanel|AcgReferenceWorkbench|ShuSuanBoard|AstroOriginalDerivedPanel|AstroSwissOriginalPanels|AstroProfectionOriginalPanel|AstroTrueSolarArcTransitPanel|AstroPlanetaryArcNativePanel|AstroSolarLunarReturnOriginalPanel|RelativeWorkbench|ZeriBoard|[A-Z][a-z]+Zeri(?:Workspace|Panel)|CetianWorkbench|XianQinWorkbench|YiZhangJingPanel|EastAsiaPanel|ZhufangPanel|SuZhanPanel|JinKouBoard|TongSheFaPanel|WangJiBoard|WuZhaoBoard|TaiXuanBoard|GuiceBoard|XiaoLiuRenBoard|XiaoChengTuPanel|FeiGongBoard|JingJueBoard|ShenYiShuBoard|GeoMancyBoard|LingQiJingBoard|AstroZodiacalReleaseOriginalPanel|SpaceChartWorkspace|PlanetariumMain|PlanetariumBabylon|TarotSpread|babylon)[.-]/i.test(pathname);
        return interesting ? [{ path: pathname, status: resource.responseStatus,
          startMs: Math.round(resource.startTime - start), endMs: Math.round(resource.responseEnd - start) }] : [];
      });
      const formTiming = submittedAt === null ? {} : {
        submittedAtMs: Math.round(submittedAt - start),
        submitToResultMs: Math.round(readyAt - submittedAt),
      };
      try {
        const actual = expected ? readBrowserOracle(workbenchSelector(kind, scenario), expected) : undefined;
        resolve({ elapsedMs, ...formTiming, assets, resources, actual });
      } catch (error) { reject(error); }
    }
    requestAnimationFrame(check);
  });
}

const frame = (fn, ...args) => `(${fn})(${args.map(arg => JSON.stringify(arg)).join(',')})`;
const browserFunctions = [visible, findButton, entry, workbenchSelector, resultSignature, formChoiceReady,
  applySetupStep, clickWithRandomDraws, readBrowserOracle, measure].map(fn => fn.toString()).join('\n');
const browser = await new BrowserSession().open();
const records = [];
const failures = [];
const referenceChecks = [];
let backendVersion = null;
let catalogue = [];
try {
  const response = await fetch(new URL('/api/v1/version', origin), { signal: AbortSignal.timeout(5000) });
  if (response.ok) backendVersion = await response.json();
} catch { /* Frontend-only results can still be measured. */ }
try {
  const { product } = await browser.send('Browser.getVersion');
  await browser.send('Network.setCacheDisabled', { cacheDisabled: true });
  await browser.send('Page.addScriptToEvaluateOnNewDocument', { source: `
    if (location.origin === ${JSON.stringify(origin.origin)}) {
      const clockMs = ${JSON.stringify(clockMs)};
      if (clockMs !== null) {
        const RealDate = Date;
        const instant = new RealDate(clockMs);
        window.Date = new Proxy(RealDate, {
          construct(target, args, newTarget) {
            return Reflect.construct(target, args.length ? args : [clockMs], newTarget);
          },
          apply() { return instant.toString(); },
          get(target, key, receiver) {
            return key === 'now' ? () => clockMs : Reflect.get(target, key, receiver);
          },
        });
      }
      localStorage.setItem('horosa.user_profiles', ${JSON.stringify(JSON.stringify(profiles))});
      localStorage.setItem('horosa.active_profile_id', ${JSON.stringify(profiles[0].id)});
      for (const [key, value] of Object.entries(${JSON.stringify(oracle?.preferences ?? {})})) {
        localStorage.setItem(key, JSON.stringify(value));
      }
      performance.setResourceTimingBufferSize(4000);
      ${browserFunctions}
    }
  ` });
  for (const width of widths) {
    const height = width < 768 ? 844 : 960;
    await browser.resize(width, height);
    for (const kind of kinds) for (let sample = 1; sample <= repetitions; sample++) {
      const scenario = scenarios[kind];
      let phase = 'first';
      try {
        // A real document navigation resets the module graph and in-memory result caches.
        await browser.navigate('about:blank', 'true');
        await browser.navigate(`${origin.origin}/#techniques`, `!!${frame(entry, scenario)}`);
        if (!catalogue.length) {
          catalogue = await browser.evaluate(frame(catalogueEntries));
          if (!catalogue.length) throw Error('Expected the full 万象 technique catalogue');
        }
        const run = async (changeProfile = null) => {
          const expected = changeProfile ? null : oracle?.cases[kind] ?? null;
          const runScenario = {
            ...scenario,
            ...(expected?.setup ? { setup: [...(scenario.setup ?? []), ...expected.setup] } : {}),
            ...(expected?.action ? { action: expected.action } : {}),
          };
          const { actual, ...data } = await browser.evaluate(frame(measure, kind, runScenario, changeProfile, expected));
          records.push({ kind, width, height, sample, phase, ...data });
          if (expected) {
            const fields = compareBrowserOracle(expected.fields, actual);
            referenceChecks.push({ kind, width, sample, phase, fields });
            if (fields.some(field => !field.passed)) {
              failures.push({ kind, width, sample, phase, error: 'Visible result differs from the browser oracle' });
            }
          }
        };
        await run();
        phase = 'revisit';
        await browser.evaluate(`(() => {
          const catalogue = findButton('nav', '万象');
          if (catalogue) catalogue.click();
          else location.hash = '#techniques';
        })()`);
        await browser.waitFor(`location.hash === '#techniques' && !!${frame(entry, scenario)}`, { label: 'return to 万象' });
        await run();
        if (scenario.independentInput || oracle) continue;
        phase = 'profile-change';
        if (width < 768) {
          await browser.evaluate(`findButton('[aria-label="顶栏动作"]', '页面操作')?.click()`);
          await browser.waitFor(`!!findButton('[role="dialog"]', '切换档案')`, { label: 'mobile profile action', timeout: 3000 });
          await browser.evaluate(`findButton('[role="dialog"]', '切换档案').click()`);
        } else {
          await browser.evaluate(`findButton('[aria-label="工作台动作"]', '切换档案')?.click()`);
        }
        await browser.waitFor(`!!document.querySelector('.profile-switch-btn')`, { label: 'profile list', timeout: 3000 });
        await run(profiles[1].name);
      } catch (error) {
        failures.push({ kind, width, sample, phase, error: error.message });
        console.error(`${kind} ${width}px #${sample} ${phase}: ${error.message}`);
      }
    }
  }
  const summary = [];
  for (const kind of kinds) for (const width of widths) for (const phase of ['first', 'revisit', 'profile-change']) {
    const times = records.filter(row => row.kind === kind && row.width === width && row.phase === phase)
      .map(row => row.elapsedMs).sort((a, b) => a - b);
    if (!times.length) continue;
    const middle = Math.floor(times.length / 2);
    const medianMs = times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
    summary.push({ kind, width, phase, succeeded: times.length, medianMs, minMs: times[0], maxMs: times.at(-1) });
  }
  const { entries: browserCoverage, ...catalogueCoverage } =
    classifyTechniqueCatalogue(catalogue, scenarios, summary, widths, repetitions, fullCatalogue);
  const visibleReferenceCoverage = registeredOracles ? compareCatalogueOracles(browserCoverage, registeredOracles) : null;
  console.log(JSON.stringify({ version: 1, origin: origin.origin, product, backendVersion, repetitions, profiles, summary, failures,
    ...(oracle?.clock ? { clock: oracle.clock } : {}),
    browserCoverage, catalogueCoverage,
    ...(visibleReferenceCoverage ? { visibleReferenceCoverage } : {}),
    ...(oracle ? { reference: oracle.reference, oracleSha256: createHash('sha256').update(oracleBytes).digest('hex'), referenceChecks } : {}),
    ...(values['summary-only'] ? {} : { records }) }, null, 2));
  if (failures.length || (fullCatalogue && (catalogueCoverage.errors.length ||
      visibleReferenceCoverage.unknown.length || visibleReferenceCoverage.missing.length))) {
    process.exitCode = 1;
  }
} finally { await browser.close(); }
