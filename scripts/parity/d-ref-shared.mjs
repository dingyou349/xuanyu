#!/usr/bin/env node
// D 阶段参考 JS 对拍共享底座（只读参考工程，不安装任何包）。
//
// 供 scripts/parity/{liuyao,zeri,sanshi,yizhangjing,fengshui,suzhan}-ref.mjs 复用：
//  1) 只读 import 参考工程 astrostudyui/src：它没有 package.json type:module，且 import 常省略
//     .js 扩展名 —— 本钩子补扩展名、强制 ESM、把 .json 转成 export default。
//  2) 依赖垫片：node-forge→同目录 lingqi-ref-forge.mjs；antd/umi/print-js/dva/js-rsa→inline
//     data:URL 桩；lunar-javascript→本仓 web/node_modules（存在才映射）；localStorage 桩。
//  3) 同一套钩子也用于 import 我方 web/src/platform/<tech>/*（.js 强制 ESM，.json 同转）。
//  4) 指纹校验：钉死参考文件 sha256，漂移即 FAIL 并打印期望/实测（防静默换源）。
//  5) 判等：整对象 JSON 深比较，差异给出首个字段路径 + 期望/实测；双侧都抛错按「错误语义」比对。
//
// 参考根可用 DPHASE_REF 覆盖；参考工程不在仓库内，缺失时各技法脚本以 SKIP(2) 退出，不算绿。
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const REF_DEFAULT = 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src';
export const REF = path.resolve(process.env.DPHASE_REF || REF_DEFAULT).replace(/\\/g, '/');
export const WEB = path.join(ROOT, 'web', 'src').replace(/\\/g, '/');
export const REF_AVAILABLE = fs.existsSync(REF) && fs.statSync(REF).isDirectory();
export const REF_URL = pathToFileURL(REF + '/').href;
export const WEB_URL = pathToFileURL(WEB + '/').href;

export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export const sha256File = (p) => sha256(fs.readFileSync(p));
export const sha256Text = (s) => sha256(Buffer.from(s, 'utf8'));

const data = (s) => 'data:text/javascript;base64,' + Buffer.from(s, 'utf8').toString('base64');
const STUBS = {
  antd: data("const n=()=>{};const a={success:n,error:n,info:n,warning:n,loading:n,config:n};export const message=a;export const notification=a;export const Modal={confirm:n};export default {message,notification,Modal};"),
  umi: data("const n=()=>{};export const history={push:n,replace:n,location:{pathname:'/',search:''},listen:()=>n};export const Link=()=>null;export const useLocation=()=>({pathname:'/'});export default {history,Link};"),
  'print-js': data('export default function printJS(){}'),
  dva: data("const n=()=>{};export const fetch=()=>Promise.reject(new Error('d-ref-stub'));export const connect=(f)=>f;export const routerRedux={push:n};export default {fetch,connect};"),
  'js-rsa': data("const R={key:null,encrypt:()=>'',decrypt:()=>''};export default R;export const encrypt=R.encrypt;export const decrypt=R.decrypt;"),
  'node-forge': pathToFileURL(path.join(HERE, 'lingqi-ref-forge.mjs')).href,
};
const LUNAR = path.join(ROOT, 'web/node_modules/lunar-javascript/index.js');
if (fs.existsSync(LUNAR)) STUBS['lunar-javascript'] = pathToFileURL(LUNAR).href;

// 参考/我方模块顶层会读 localStorage（如 suzhan 的 SZConst.js:22/:33），先挂内存桩。
if (typeof globalThis.localStorage === 'undefined') {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(String(k)) ? store.get(String(k)) : null),
    setItem: (k, v) => { store.set(String(k), String(v)); },
    removeItem: (k) => { store.delete(String(k)); },
    clear: () => store.clear(),
  };
  globalThis.sessionStorage = globalThis.localStorage;
}

let hooksInstalled = false;
export function installHooks() {
  if (hooksInstalled) { return; }
  hooksInstalled = true;
  const roots = [REF_URL, WEB_URL];
  registerHooks({
    resolve(spec, ctx, next) {
      if (STUBS[spec]) { return { url: STUBS[spec], shortCircuit: true }; }
      const parent = ctx.parentURL || '';
      const inRoots = roots.some((r) => parent.startsWith(r));
      if (inRoots && spec.startsWith('.') && !/\.(m|c)?js$/.test(spec) && !/\.json$/.test(spec)) {
        const target = new URL(spec + '.js', parent);
        if (fs.existsSync(fileURLToPath(target))) { return { url: target.href, shortCircuit: true }; }
      }
      return next(spec, ctx);
    },
    load(url, ctx, next) {
      const inRoots = roots.some((r) => url.startsWith(r));
      if (inRoots) {
        const p = fileURLToPath(url);
        if (url.endsWith('.json')) {
          return { format: 'module', source: 'export default ' + fs.readFileSync(p, 'utf8') + ';', shortCircuit: true };
        }
        if (/\.(m|c)?js$/.test(url)) {
          return { format: 'module', source: fs.readFileSync(p, 'utf8'), shortCircuit: true };
        }
      }
      return next(url, ctx);
    },
  });
}

// ── 指纹校验：参考文件必须存在且 sha256 与钉死值一致 ──
export function checkPinned(family, pinned) {
  if (!REF_AVAILABLE) {
    console.log('[SKIP] ' + family + ' 参考工程不存在: ' + REF + '（可用 DPHASE_REF 覆盖）');
    console.log('RESULT ' + family + ' SKIP 0/0');
    return { exit: 2 };
  }
  installHooks();
  const problems = [];
  const hashes = {};
  for (const [rel, want] of Object.entries(pinned)) {
    const abs = path.join(REF, rel);
    if (!fs.existsSync(abs)) { problems.push('参考文件缺失: ' + rel); continue; }
    hashes[rel] = sha256File(abs);
    if (want && hashes[rel] !== want) {
      problems.push('参考源指纹漂移: ' + rel + '\n    期望 ' + want + '\n    实测 ' + hashes[rel]);
    }
  }
  if (problems.length) {
    console.error('[FAIL] ' + family + ' 参考指纹校验失败（' + problems.length + ' 处）:');
    problems.forEach((p) => console.error('  - ' + p));
    console.log('RESULT ' + family + ' FAIL 0/0');
    return { exit: 1 };
  }
  for (const [rel, got] of Object.entries(hashes)) {
    console.log('[sha] ' + family + ' ' + rel + ' ' + got.slice(0, 12) + '… ✓');
  }
  return { hashes };
}

export async function loadRef(rels) {
  installHooks();
  const out = {};
  for (const rel of rels) { out[rel] = await import(pathToFileURL(path.join(REF, rel)).href); }
  return out;
}
export async function loadOur(rels) {
  installHooks();
  const out = {};
  for (const rel of rels) { out[rel] = await import(pathToFileURL(path.join(ROOT, rel)).href); }
  return out;
}

// ── 判等：整对象深比较，首个差异给出字段路径 ──
// 注意：JSON.stringify 会把 NaN/Infinity/undefined 归一化，对拍前统一走 normalize()。
export function normalize(v) {
  return JSON.parse(JSON.stringify(v === undefined ? null : v));
}
function eq(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}
export function diffPath(a, b, p = '') {
  if (eq(a, b)) { return null; }
  const objA = a && typeof a === 'object';
  const objB = b && typeof b === 'object';
  if (objA && objB) {
    if (Array.isArray(a) !== Array.isArray(b)) { return p + ' | 类型 参考=' + (Array.isArray(a) ? 'array' : typeof a) + ' 实测=' + (Array.isArray(b) ? 'array' : typeof b); }
    if (Array.isArray(a)) {
      if (a.length !== b.length) { return p + '/length | 参考=' + a.length + ' 实测=' + b.length; }
      for (let i = 0; i < a.length; i += 1) {
        const sub = diffPath(a[i], b[i], p + '/' + i);
        if (sub) { return sub; }
      }
      return p;
    }
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) {
      if (!(k in a)) { return p + '/' + k + ' | 参考缺失，实测=' + JSON.stringify(b[k]).slice(0, 80); }
      if (!(k in b)) { return p + '/' + k + ' | 实测缺失，参考=' + JSON.stringify(a[k]).slice(0, 80); }
      const sub = diffPath(a[k], b[k], p + '/' + k);
      if (sub) { return sub; }
    }
    return p;
  }
  return p + ' | 参考=' + JSON.stringify(a) + ' 实测=' + JSON.stringify(b);
}

async function settle(fn) {
  try {
    return { ok: true, value: normalize(await fn()) };
  } catch (e) {
    return { ok: false, error: String((e && e.message) || e).split('\n')[0] };
  }
}
function sameOutcome(a, b) {
  if (a.ok !== b.ok) { return a.ok ? '参考出数，实测抛错(' + b.error + ')' : '参考抛错(' + a.error + ')，实测出数'; }
  if (!a.ok) { return a.error === b.error ? null : '错误语义 | 参考=' + a.error + ' 实测=' + b.error; }
  return diffPath(a.value, b.value);
}

// cases: [{ id, input, ref: () => any, our: () => any }]
export async function compareCases(cases) {
  const rows = [];
  for (const c of cases) {
    const a = await settle(c.ref);
    const b = await settle(c.our);
    const diff = sameOutcome(a, b);
    rows.push({ id: c.id, input: c.input, pass: !diff, diff, outcome: a.ok && b.ok ? 'ok' : (a.ok ? 'ref-ok' : 'both-throw') });
  }
  return rows;
}

// 打印逐族结果并返回退出码（0 PASS / 1 FAIL）
export function report(family, rows, extra = '') {
  const bad = rows.filter((r) => !r.pass);
  const pass = rows.length - bad.length;
  if (!bad.length) {
    console.log('[PASS] ' + family + ' ' + pass + '/' + rows.length + ' 例一致' + (extra ? ' | ' + extra : ''));
  } else {
    console.log('[FAIL] ' + family + ' ' + pass + '/' + rows.length + ' 例一致' + (extra ? ' | ' + extra : ''));
    for (const r of bad.slice(0, 5)) {
      console.log('  - ' + r.id + ' ' + r.diff);
    }
    if (bad.length > 5) { console.log('  … 另有 ' + (bad.length - 5) + ' 例不一致'); }
  }
  console.log('RESULT ' + family + ' ' + (bad.length ? 'FAIL' : 'PASS') + ' ' + pass + '/' + rows.length);
  return bad.length ? 1 : 0;
}

// suzhan 等非对称比对用：行数组逐字节比较
export function compareLines(family, rows) {
  return report(family, rows);
}
