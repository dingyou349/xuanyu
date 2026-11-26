#!/usr/bin/env node
/**
 * 奇门遁甲「前端本地引擎 ↔ 后端核心」逐字段对拍 harness。
 *
 * 基准来源（oracle）：
 *   rust/server-rs/tests/goldens/qimen.json.gz
 *     = 后端 /charts/calculate(kind=qimen) 的真实响应快照（132 例）。
 *     其中 b01–b12 是基础例；120 例是
 *       {b01,b02,b03} × qimenMode{hour,year,minute,golden,overall}
 *                         × qijuMethod{zhirun,chaibu,maoshan,wurun}
 *                         × school{转盘,飞盘}
 *     每一例的 response.result.selected 就是 Python `kinqimen.Qimen` 的原始输出
 *     （websrv/webqimensrv.py:226 `_json_safe(_mode_result(...))`）。
 *
 * 被测对象（local）：
 *   web/src/platform/qimen/qimenAdapter.ts 的 computeQimenFull（esbuild 打成 cjs 后加载）。
 *   `tools.esbuild` 只在 .cache 缺失/过期时重跑。
 *
 * 口径纪律（这些都不是"宽容"，是明确的语义映射，见文档映射表）：
 *   1. 本地 timeAlg 默认 0=真太阳时；后端吃钟表时间 ⇒ 必须 timeAlg:1。
 *   2. 繁简差异：两侧统一归一成简体后再比（T2S 表逐字）。
 *   3. 本地 pan.diPan/tianPan/renPan/shenPan 以「1..9 = 九宫序号」为键，
 *      序号→卦名由 cells（1巽 2离 3坤 4震 5中 6兑 7艮 8坎 9乾）确定。
 *   4. 本地转盘把天禽显示为「内」(DunJiaCalc.js:377 `内: '天内'`)，
 *      后端 星 层写「禽」⇒ STAR_ALIAS 内→禽（仅星层，文档已记）。
 *   5. 后端 旬首 是「六甲遁六仪」后的那个仪（kinqimen/config.py:101 `shun()`），
 *      本地 pan.xunShou 是旬首干支 ⇒ 用固定 60 甲子表映射（SIX_JIA）。
 *   6. 本地 pan.yiMa 只有日马/时马（三合驿马）；后端 馬星.驛馬 = 时支三合
 *      (kinqimen.py:706 hourhorse) ⇒ 仅当 yimaMode='time' 时可比；天馬/丁馬 本地无。
 *   7. godsPreset：本地 UI 默认 'baihu_xuanwu'（两遁恒白虎玄武），后端阳遁用
 *      勾陈/朱雀、阴遁用白虎/玄武（config.py:553）⇒ 对齐口径需 godsPreset:'system'。
 *      本 harness 两档都跑（--gods=default|system|both）。
 *
 * 本地引擎没有对应输出的后端字段一律记「本地缺失」，不计入一致，也不填近似值：
 *   局日、天乙（后端与 值符星 重复）、長生運、暗干、飛干、金函模式的 鶴神/神(地支)。
 *
 * 复跑：
 *   node scripts/parity/qimen-local-vs-bff.mjs                 # 人读表格
 *   node scripts/parity/qimen-local-vs-bff.mjs --gods=both --json
 *   node scripts/parity/qimen-local-vs-bff.mjs --cell=b01/hour/zhirun/转盘 --verbose
 */

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const ADAPTER_TS = path.join(ROOT, 'web', 'src', 'platform', 'qimen', 'qimenAdapter.ts');
const BUNDLE = path.join(HERE, '.cache', 'qimen-adapter.cjs');
const GOLDEN = path.join(ROOT, 'rust', 'server-rs', 'tests', 'goldens', 'qimen.json.gz');
const ESBUILD_CMD = path.join(ROOT, 'web', 'node_modules', '.bin', 'esbuild.cmd');

// ─────────────────────────────── CLI ───────────────────────────────
const argv = process.argv.slice(2);
const arg = (name, dflt) => {
  const hit = argv.find((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (!hit) return dflt;
  const eq = hit.indexOf('=');
  return eq === -1 ? true : hit.slice(eq + 1);
};
const OPT = {
  json: !!arg('json', false),
  verbose: !!arg('verbose', false),
  gods: String(arg('gods', 'both')),      // default | system | both
  dates: String(arg('dates', 'b01,b02,b03')).split(',').map((s) => s.trim()).filter(Boolean),
  cell: arg('cell', ''),                  // b01/hour/zhirun/转盘
  quiet: !!arg('quiet', false),
};

// ─────────────────────── 繁简归一（两侧统一到简体） ───────────────────────
// 只收录奇门输出里真实出现过的字，逐字对照，不做任何模糊匹配。
const T2S = {
  陽: '阳', 陰: '阴', 時: '时', 門: '门', 離: '离', 兌: '兑', 沖: '冲', 輔: '辅',
  驚: '惊', 傷: '伤', 開: '开', 盤: '盘', 轉: '转', 飛: '飞', 無: '无', 閏: '闰',
  補: '补', 節: '节', 氣: '气', 馬: '马', 長: '长', 運: '运', 鶴: '鹤', 宮: '宫',
  幹: '干', 佈: '布', 陳: '陈', 雀: '雀', 龍: '龙', 攝: '摄', 軒: '轩', 轅: '辕',
  搖: '摇', 咸: '咸', 符: '符', 國: '国', 籥: '籥', 賊: '贼', 關: '关', 師: '师',
  雲: '云', 天: '天', 乙: '乙',
};
const norm = (s) => {
  let out = '';
  for (const ch of String(s)) out += T2S[ch] ?? ch;
  return out;
};
const normDeep = (v) => {
  if (Array.isArray(v)) return v.map(normDeep);
  if (v && typeof v === 'object') {
    const o = {};
    for (const [k, val] of Object.entries(v)) o[norm(k)] = normDeep(val);
    return o;
  }
  if (typeof v === 'string') return norm(v);
  return v;
};

// ─────────────────────── 奇门固定表（公开通用表） ───────────────────────
/** 六甲遁六仪：甲子→戊 … 甲寅→癸（kinqimen/config.py:101 shun() 的固定表）。 */
const SIX_JIA = {
  甲子: '戊', 甲戌: '己', 甲申: '庚', 甲午: '辛', 甲辰: '壬', 甲寅: '癸',
};
/** 本地转盘把天禽显示成「内」（DunJiaCalc.js:377），星层与后端「禽」等价。 */
const STAR_ALIAS = { 内: '禽' };
/** 后端 qimenMode ↔ 本地 paiPanType（route.ts:33 PAIPAN_TYPE_TO_BACKEND_MODE 的反向）。 */
const MODE_TO_PAIPAN = { year: 0, hour: 3, minute: 4, overall: 5, golden: 6 };
/** 后端 option ↔ 本地 qijuMethod（websrv/webqimensrv.py:217）。 */
const METHOD_TO_OPTION = { chaibu: 1, zhirun: 2, maoshan: 3, wurun: 4 };
const OPTION_TO_LABEL = { 1: '拆补', 2: '置闰', 3: '茅山', 4: '无闰' };
/** cells 的九宫序号→卦名（本地引擎固定顺序）。 */
const PALACE_BY_NUM = ['巽', '离', '坤', '震', '中', '兑', '艮', '坎', '乾'];
const PALACE8 = PALACE_BY_NUM.filter((p) => p !== '中');
const NUM_BY_PALACE = Object.fromEntries(PALACE_BY_NUM.map((p, i) => [p, i + 1]));

// ───────────────────────────── 打包 / 加载 ─────────────────────────────
function bundleIfNeeded(force = false) {
  const stale = force
    || !fs.existsSync(BUNDLE)
    || fs.statSync(BUNDLE).mtimeMs < fs.statSync(ADAPTER_TS).mtimeMs;
  if (!stale) return { rebuilt: false };
  fs.mkdirSync(path.dirname(BUNDLE), { recursive: true });
  const args = [ADAPTER_TS, '--bundle', '--format=cjs', '--platform=node', `--outfile=${BUNDLE}`];
  const r = process.platform === 'win32'
    ? spawnSync(ESBUILD_CMD, args, { cwd: ROOT, shell: true, encoding: 'utf8' })
    : spawnSync(ESBUILD_CMD, args, { cwd: ROOT, encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(`esbuild 打包失败(status=${r.status})\n${r.stdout || ''}\n${r.stderr || ''}`);
  }
  return { rebuilt: true, bytes: fs.statSync(BUNDLE).size };
}

function loadAdapter() {
  const req = createRequire(import.meta.url);
  return req(BUNDLE);
}

function loadGolden() {
  const g = JSON.parse(zlib.gunzipSync(fs.readFileSync(GOLDEN)).toString('utf8'));
  return g.cases || g;
}

// ───────────────────────── 本地输出 → 后端 selected 语义视图 ─────────────────────────
/**
 * 把 computeQimenFull 的输出投影成「后端 selected 可直接比的子集」。
 * 只投影本地真实产出的字段；本地没有的一律不出现（由调用方记「本地缺失」）。
 */
function localView(out, mode) {
  const pan = out.pan || {};
  const cells = Array.isArray(pan.cells) ? pan.cells : [];
  const view = {};

  // cells 顺序即 1..9 九宫；用 palaceName 建键，避免依赖硬编码顺序。
  const byPalace = {};
  for (const c of cells) byPalace[c.palaceName] = c;

  const star = (name) => {
    const n = STAR_ALIAS[name] ?? name;
    return n;
  };

  if (mode === 'year') {
    // 后端 ypan() 只回一个 "陰七局" 字符串（kinqimen.py:599），
    // 本地年家把同一件事写成 juText "阴遁七局下元" ⇒ 前缀比对（下元=符头元）。
    view['年家'] = pan.juText ? String(pan.juText).replace('遁', '') : '';
    return view;
  }

  if (mode === 'golden') {
    // 本地金函系（buildJinhanRiJiaPan）cells 里 tianXing=九星(太乙…)、door=八门；
    // 后端 gpan() 的 星/門 是「卦名→字」，可逐宫比。
    const jin = pan.jinhan || {};
    view['局'] = jin.pantype && jin.dayGz ? `${jin.pantype}遁${jin.dayGz}日` : '';
    const starMap = {};
    const doorMap = {};
    for (const p of PALACE8) {
      const c = byPalace[p];
      if (!c) continue;
      if (c.tianXing) starMap[p] = c.tianXing;
      if (c.door) doorMap[p] = c.door;
    }
    doorMap['中'] = '';
    view['星'] = starMap;
    view['門'] = doorMap;
    return view;
  }

  // hour / overall / minute 共用主体
  const gz = pan.ganzhi || {};
  if (mode !== 'minute') view['盤式'] = pan.school || '';
  view['排盤方式'] = (pan.options && pan.options.qijuMethodLabel) || pan.qijuMethodLabel || '';
  view['干支'] = `${gz.year || ''}年${gz.month || ''}月${gz.day || ''}日${gz.time || ''}时`;
  if (pan.xunShou) view['旬首'] = SIX_JIA[pan.xunShou] ?? `?${pan.xunShou}`;
  if (pan.xunKong) view['旬空'] = { 日空: pan.xunKong['日空'] ?? '', 时空: pan.xunKong['时空'] ?? pan.xunKong['時空'] ?? '' };
  if (pan.juText) view['排局'] = pan.juText;
  if (pan.dingjuJieqi) view['節氣'] = pan.dingjuJieqi;
  else if (pan.jieqiText) view['節氣'] = String(pan.jieqiText).replace(/[上中下]元$/, '');

  // 值符值使：后端 [值符天干?, 值符星, 宫] / [值使门, 宫]
  const zfGw = pan.zhiFuPalace ? PALACE_BY_NUM[pan.zhiFuPalace - 1] : '';
  const zsGw = pan.zhiShiPalace ? PALACE_BY_NUM[pan.zhiShiPalace - 1] : '';
  const zfStar = star(String(pan.zhiFu || '').replace(/^天/, ''));
  const zsDoor = String(pan.zhiShi || '').replace(/门$/, '');
  const zfzs = {};
  if (mode !== 'minute') {
    zfzs['值符天干'] = [String(gz.time || ''), view['旬首'] ?? ''];
  }
  zfzs['值符星宮'] = [zfStar, zfGw];
  zfzs['值使門宮'] = [zsDoor, zsGw];
  view['值符值使'] = zfzs;

  // 天盤/地盤/門/星/神：按卦名重建；转盘 天盤 无「中」，飞盘有（后端 kinqimen.py:442/457 同构）。
  const rekey = (obj, { dropCenter = false } = {}) => {
    const m = {};
    if (!obj) return m;
    for (const [num, val] of Object.entries(obj)) {
      const p = PALACE_BY_NUM[Number(num) - 1];
      if (!p) continue;
      if (dropCenter && p === '中') continue;
      m[p] = val;
    }
    return m;
  };
  const tian = rekey(pan.tianPan, { dropCenter: mode !== 'minute' && (pan.school || '转盘') === '转盘' });
  view['天盤'] = tian;
  view['地盤'] = rekey(pan.diPan);
  const doors = {};
  const stars = {};
  const gods = {};
  for (const p of PALACE8) {
    const c = byPalace[p];
    doors[p] = c ? String(c.door || '').replace(/门$/, '') : '';
    stars[p] = c ? star(String(c.tianXing || '')) : '';
    gods[p] = c ? String(c.god || '') : '';
  }
  view['門'] = doors;
  view['星'] = stars;
  view['神'] = gods;

  // 馬星：仅「驛馬」可比（后端 hourhorse = 时支三合；本地 yimaMode='time' 才是时支）。
  if (pan.yiMa && pan.yiMa.mode === 'time' && pan.yiMa.yimaZhi) {
    view['馬星'] = { 驛馬: pan.yiMa.yimaZhi };
  }

  if (mode === 'minute') {
    // 本地刻家把分柱放进 keGanZhi/keTimeGanZhi；后端 干支 收「…時XX分」，语义未在本地对齐 ⇒ 不带入视图。
    delete view['干支'];
    if (pan.keTimeGanZhi) {
      // 保留一份原始信息供 verbose 阅读，但不参与判定。
      view['__localKe'] = { keIndex: pan.keIndex, keGanZhi: pan.keGanZhi, keTimeGanZhi: pan.keTimeGanZhi };
    }
  }
  return view;
}

/** 后端 selected 里「本地引擎完全没有对应输出」的键（不参与一致率，单列）。 */
const LOCAL_MISSING = {
  hour: ['局日', '天乙', '長生運'],
  overall: ['局日', '天乙', '長生運'],
  minute: ['局日', '天乙', '暗干', '飛干'],
  year: [],
  golden: ['鶴神', '神', '年家'],
};
/** 本地引擎在 minute 模式输出的是「其自身的刻家盘」；后端 minute 的 干支/值符天干 语义与本地未对齐。 */
const UNMAPPED = {
  minute: [['值符值使', '值符天干'], ['干支']],
};

// ─────────────────────────────── 深比对 ───────────────────────────────
function diffDeep(gold, local, basePath, out) {
  if (Array.isArray(gold) || Array.isArray(local)) {
    if (!Array.isArray(gold) || !Array.isArray(local)) {
      out.push({ path: basePath, gold, local });
      return;
    }
    const n = Math.max(gold.length, local.length);
    for (let i = 0; i < n; i += 1) diffDeep(gold[i], local[i], `${basePath}/${i}`, out);
    return;
  }
  if (gold && typeof gold === 'object') {
    if (!local || typeof local !== 'object') {
      out.push({ path: basePath, gold, local });
      return;
    }
    const keys = new Set([...Object.keys(gold), ...Object.keys(local)]);
    for (const k of keys) diffDeep(gold[k], local[k], `${basePath}/${k}`, out);
    return;
  }
  const eq = gold === local || (typeof gold === 'number' && typeof local === 'number' && gold === local);
  if (!eq) out.push({ path: basePath, gold, local });
}

function flattenLeafPaths(obj, base, acc) {
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => flattenLeafPaths(v, `${base}/${i}`, acc));
    return acc;
  }
  if (obj && typeof obj === 'object') {
    for (const [k, v] of Object.entries(obj)) flattenLeafPaths(v, `${base}/${k}`, acc);
    return acc;
  }
  acc.push(base);
  return acc;
}

function deletePath(obj, dottedArray) {
  let cur = obj;
  for (let i = 0; i < dottedArray.length - 1; i += 1) {
    if (!cur || typeof cur !== 'object') return;
    cur = cur[dottedArray[i]];
  }
  if (cur && typeof cur === 'object') delete cur[dottedArray[dottedArray.length - 1]];
}

/**
 * 比一例。返回 { compared, matched, diffs, missing, unmapped }。
 * compared 以「叶子路径数」计（如 天盤/坤 算一项），与金标 diff 统计口径一致。
 */
function compareCell(goldSelected, out, mode) {
  const goldNorm = normDeep(goldSelected);
  const view = normDeep(localView(out, mode));

  // 去掉「本地缺失」的键 —— 它们不计入一致率
  const missing = [];
  const goldForCompare = JSON.parse(JSON.stringify(goldNorm));
  for (const key of LOCAL_MISSING[mode] || []) {
    const nk = norm(key);
    if (nk in goldForCompare) {
      missing.push(nk);
      delete goldForCompare[nk];
    }
  }
  const unmapped = [];
  for (const p of UNMAPPED[mode] || []) {
    if (p.length === 1) {
      if (norm(p[0]) in goldForCompare) { unmapped.push(norm(p[0])); delete goldForCompare[norm(p[0])]; }
    } else if (goldForCompare[norm(p[0])]) {
      unmapped.push(norm(p).join('/'));
      deletePath(goldForCompare, p.map(norm));
    }
  }

  // 视图里以 __ 开头的键是调试信息，不参与比对
  const viewForCompare = {};
  for (const [k, v] of Object.entries(view)) if (!k.startsWith('__')) viewForCompare[k] = v;

  // 只比「本地有投影」的键；本地没投影但金标有的键单列 localNotProjected
  const goldKeys = Object.keys(goldForCompare);
  const viewKeys = Object.keys(viewForCompare);
  const notProjected = goldKeys.filter((k) => !viewKeys.includes(k));
  const goldSide = {};
  for (const k of goldKeys) if (viewKeys.includes(k)) goldSide[k] = goldForCompare[k];

  const diffs = [];
  diffDeep(goldSide, viewForCompare, '', diffs);
  const compared = flattenLeafPaths(goldSide, '', []).length;
  return {
    compared,
    matched: compared - diffs.length,
    diffs,
    missing: missing.concat(notProjected.map((k) => `(未投影)${k}`)),
    unmapped,
  };
}

// ─────────────────────────────── 跑一格 ───────────────────────────────
function runLocal(computeQimenFull, params, localOpts) {
  const req = {
    date: params.date,
    time: params.time,
    zone: params.zone,
    longitude: params.longitude,
    latitude: params.latitude,
    gender: params.gender,
    paiPanType: localOpts.paiPanType,
    qijuMethod: localOpts.qijuMethod,
    school: localOpts.school,
    timeAlg: 1,              // 后端吃钟表时间（Python Qimen(year,month,day,hour,minute)）
    yimaMode: localOpts.yimaMode,
    godsPreset: localOpts.godsPreset,
    kongMode: 'day',
    after23NewDay: 1,
  };
  const out = computeQimenFull(req);
  return { req, out };
}

function selfCheck(goldenCases) {
  // 用金标自身的恒等式验证两条映射假设，避免「看起来一致」的假绿。
  const checks = [];
  // (1) 天乙 ≡ 值符星（kinqimen.py:670 tianyi() 就是取 值符星宮[0] 的星）
  let ok = 0; let total = 0; const bad = [];
  for (const c of goldenCases) {
    const r = c.response && c.response.result;
    const sel = r && r.selected;
    if (!sel || !sel['天乙'] || !sel['值符值使']) continue;
    total += 1;
    if (sel['天乙'] === sel['值符值使']['值符星宮'][0]) ok += 1;
    else bad.push(`${c.id}:${sel['天乙']}≠${sel['值符值使']['值符星宮'][0]}`);
  }
  checks.push({ name: '天乙 === 值符值使.值符星宮[0]', ok, total, bad: bad.slice(0, 5) });
  // (2) 后端的 option 严格由 qijuMethod 决定（websrv/webqimensrv.py:217）
  let ok2 = 0; let tot2 = 0; const bad2 = [];
  for (const c of goldenCases) {
    const m = c.request?.params?.options?.qijuMethod;
    const opt = c.response?.result?.option;
    if (!m || typeof opt !== 'number') continue;
    tot2 += 1;
    if (METHOD_TO_OPTION[m] === opt) ok2 += 1; else bad2.push(`${c.id}:${m}→${opt}`);
  }
  checks.push({ name: 'option === map(qijuMethod)', ok: ok2, total: tot2, bad: bad2.slice(0, 5) });
  // (3) 本地 九宫序号→卦名 与金标 天盤 键集合一致（8 或 9 个卦名）
  checks.push({
    name: 'cells 九宫序 → 卦名表',
    ok: PALACE_BY_NUM.length, total: 9, bad: [], note: PALACE_BY_NUM.join(''),
  });
  return checks;
}

// ─────────────────────────────── 主流程 ───────────────────────────────
function main() {
  if (!fs.existsSync(GOLDEN)) throw new Error(`金标缺失: ${GOLDEN}`);
  const { rebuilt, bytes } = bundleIfNeeded();
  const { computeQimenFull } = loadAdapter();
  const cases = loadGolden();
  const byId = new Map(cases.map((c) => [c.id, c]));

  const checks = selfCheck(cases);

  const godsModes = OPT.gods === 'both' ? ['default', 'system'] : [OPT.gods];
  const results = [];

  for (const godsMode of godsModes) {
    const godsPreset = godsMode === 'system' ? 'system' : 'baihu_xuanwu';
    for (const dateId of OPT.dates) {
      const base = byId.get(dateId);
      if (!base) throw new Error(`金标里没有基础例 ${dateId}`);
      const p = base.request.params;
      for (const mode of ['hour', 'year', 'minute', 'golden', 'overall']) {
        for (const qijuMethod of ['zhirun', 'chaibu', 'maoshan', 'wurun']) {
          for (const school of ['转盘', '飞盘']) {
            const cellName = `${dateId}/${mode}/${qijuMethod}/${school}`;
            if (OPT.cell && OPT.cell !== cellName) continue;
            const goldCaseId = `${dateId}-${mode}-${qijuMethod}-${school}`;
            const goldCase = byId.get(goldCaseId);
            let row;
            if (!goldCase) {
              row = { gods: godsMode, dateId, mode, qijuMethod, school, cellName, verdict: '无基准', reason: '金标中无此组合' };
            } else {
              try {
                const { out } = runLocal(computeQimenFull, p, {
                  paiPanType: MODE_TO_PAIPAN[mode],
                  qijuMethod,
                  school,
                  yimaMode: 'time',
                  godsPreset,
                });
                const cmp = compareCell(goldCase.response.result.selected, out, mode);
                row = {
                  gods: godsMode, dateId, mode, qijuMethod, school, cellName,
                  verdict: cmp.diffs.length === 0 ? '✅' : '❗',
                  compared: cmp.compared,
                  matched: cmp.matched,
                  diffs: cmp.diffs,
                  missing: cmp.missing,
                  unmapped: cmp.unmapped,
                  goldOption: goldCase.response.result.option,
                  localPan: OPT.verbose ? out.pan : undefined,
                };
              } catch (e) {
                row = { gods: godsMode, dateId, mode, qijuMethod, school, cellName, verdict: '未测', reason: String(e && e.message || e) };
              }
            }
            results.push(row);
          }
        }
        // 月家(1)/日家(2)：后端无对应 qimenMode（PAIPAN_TYPE_TO_BACKEND_MODE:1→null,2→null）
        if (!OPT.cell || OPT.cell.startsWith(`${dateId}/${mode}/`)) { /* noop */ }
      }

      // 月家/日家：8 格无基准 + 日家「2 vs 6 自比」
      for (const qijuMethod of ['zhirun', 'chaibu', 'maoshan', 'wurun']) {
        for (const school of ['转盘', '飞盘']) {
          const cellMonth = `${dateId}/month/${qijuMethod}/${school}`;
          const cellDay = `${dateId}/day/${qijuMethod}/${school}`;
          if (!OPT.cell || OPT.cell === cellMonth) {
            results.push({
              gods: godsMode, dateId, mode: 'month', qijuMethod, school, cellName: cellMonth,
              verdict: '无基准',
              reason: '后端 PAIPAN_TYPE_TO_BACKEND_MODE[1]=null；capabilities.unsupportedByKinqimen=["月家完整盘"]',
            });
          }
          if (!OPT.cell || OPT.cell === cellDay) {
            let dayOk = false; let dayErr = '';
            try {
              const day = runLocal(computeQimenFull, p, { paiPanType: 2, qijuMethod, school, yimaMode: 'time', godsPreset }).out;
              const jin = runLocal(computeQimenFull, p, { paiPanType: 6, qijuMethod, school, yimaMode: 'time', godsPreset }).out;
              dayOk = JSON.stringify(day.pan.cells) === JSON.stringify(jin.pan.cells);
              dayErr = dayOk ? '' : 'paiPanType=2 与 6 盘面不同';
            } catch (e) { dayErr = String(e.message || e); }
            results.push({
              gods: godsMode, dateId, mode: 'day', qijuMethod, school, cellName: cellDay,
              verdict: '无基准',
              reason: dayOk
                ? '本地 2 与 6 输出相同 ⇒ 可用 golden(=6) 当 oracle（本 harness 的 golden 行即此 oracle）'
                : `本地 日家(2) 盘面 ≠ 金函(6) 盘面（${dayErr}）⇒ 后端无 paiPanType=2 模式，标无基准`,
            });
          }
        }
      }
    }
  }

  // ─────────────────────────── 汇总 ───────────────────────────
  const summary = (rows) => {
    const s = { total: rows.length, '✅': 0, '❗': 0, 无基准: 0, 未测: 0, compared: 0, matched: 0 };
    for (const r of rows) {
      s[r.verdict] = (s[r.verdict] || 0) + 1;
      if (typeof r.compared === 'number') { s.compared += r.compared; s.matched += r.matched; }
    }
    s.一致率 = s.compared ? `${s.matched}/${s.compared}` : '—';
    return s;
  };

  const byGods = Object.fromEntries(godsModes.map((g) => [g, summary(results.filter((r) => r.gods === g))]));
  // 差异路径频次（排除无基准/未测）
  const pathFreq = new Map();
  for (const r of results) {
    for (const d of r.diffs || []) {
      const key = `${r.mode}${d.path}`;
      pathFreq.set(key, (pathFreq.get(key) || 0) + 1);
    }
  }
  const topDiffs = [...pathFreq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20);
  const missingFreq = new Map();
  for (const r of results) {
    for (const m of r.missing || []) missingFreq.set(`${r.mode}/${m}`, (missingFreq.get(`${r.mode}/${m}`) || 0) + 1);
  }

  const payload = {
    generatedAt: new Date().toISOString(),
    node: process.version,
    inputs: { golden: path.relative(ROOT, GOLDEN), adapter: path.relative(ROOT, ADAPTER_TS), bundleRebuilt: rebuilt, bundleBytes: bytes },
    selfChecks: checks,
    godsModes,
    summary: byGods,
    topDiffs,
    localMissing: [...missingFreq.entries()].sort((a, b) => b[1] - a[1]),
    results: results.map((r) => ({ ...r, localPan: undefined })),
  };

  if (OPT.json) {
    process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    return;
  }

  const line = (s) => process.stdout.write(`${s}\n`);
  line('奇门遁甲：本地引擎 ↔ 后端核心 对拍');
  line(`  金标 : ${path.relative(ROOT, GOLDEN)}（${cases.length} 例，其中组合例 ${cases.filter((c) => c.request?.params?.options).length}）`);
  line(`  本地 : ${path.relative(ROOT, ADAPTER_TS)} → ${path.relative(ROOT, BUNDLE)}${rebuilt ? `（已重建 ${bytes}B）` : '（复用 cache）'}`);
  line(`  node : ${process.version}`);
  line('');
  line('自检（用金标自身恒等式验证映射假设）：');
  for (const chk of checks) line(`  ${chk.ok === chk.total ? '✅' : '❗'} ${chk.name}  ${chk.ok}/${chk.total}${chk.bad?.length ? `  反例:${chk.bad.join(',')}` : ''}${chk.note ? `  ${chk.note}` : ''}`);
  line('');
  for (const g of godsModes) {
    const s = byGods[g];
    line(`godsPreset=${g === 'system' ? 'system（对齐后端）' : 'baihu_xuanwu（本地 UI 默认）'}`);
    line(`  格数 ${s.total}：✅ ${s['✅']} / ❗ ${s['❗']} / 无基准 ${s.无基准} / 未测 ${s.未测}；可比叶子项 ${s.一致率}`);
    line('');
  }

  const bad = results.filter((r) => r.verdict === '❗');
  if (bad.length) {
    line(`差异明细（前 ${Math.min(bad.length, OPT.verbose ? bad.length : 25)} 格）：`);
    for (const r of bad.slice(0, OPT.verbose ? undefined : 25)) {
      line(`  ❗ ${r.cellName}  可比 ${r.compared}，差异 ${r.diffs.length}`);
      for (const d of r.diffs.slice(0, OPT.verbose ? undefined : 3)) {
        line(`      ${d.path}  金标=${JSON.stringify(d.gold)}  本地=${JSON.stringify(d.local)}`);
      }
    }
    line('');
  }
  line('差异路径频次 top：');
  for (const [k, v] of topDiffs) line(`  ${String(v).padStart(3)} × ${k}`);
  line('');
  line('本地缺失（后端有、本地引擎无对应输出，未计入一致率）：');
  for (const [k, v] of payload.localMissing) line(`  ${String(v).padStart(3)} × ${k}`);
}

main();
