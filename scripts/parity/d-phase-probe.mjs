#!/usr/bin/env node
// D 阶段底账探针：验证参考工程 7 个 JS 技法能否在纯 node 下 import 并出数。
// 用法: node scripts/parity/d-phase-probe.mjs    （环境变量 DPHASE_REF 可覆盖参考根）
// 输出: 每技法一行 OK/FAIL + 3 个实测值；suzhan 预期 FAIL（参考侧函数在 JSX 内）。
// 退出码: 通过数 >= 6 时 0，否则 1。
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { registerHooks } from 'node:module';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const REF = process.env.DPHASE_REF || 'C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src';
if (!fs.existsSync(REF)) { console.error('REF not found: ' + REF); process.exit(2); }
const REF_URL = pathToFileURL(REF + '/').href;
const data = (s) => 'data:text/javascript;base64,' + Buffer.from(s, 'utf8').toString('base64');
const STUBS = {
  antd: data("const n=()=>{};const a={success:n,error:n,info:n,warning:n,loading:n,config:n};export const message=a;export const notification=a;export const Modal={confirm:n};export default {message,notification,Modal};"),
  umi: data("const n=()=>{};export const history={push:n,replace:n,location:{pathname:'/',search:''},listen:()=>n};export const Link=()=>null;export const useLocation=()=>({pathname:'/'});export default {history,Link};"),
  'print-js': data("export default function printJS(){}"),
  dva: data("const n=()=>{};export const fetch=()=>Promise.reject(new Error('probe-stub'));export const connect=(f)=>f;export const routerRedux={push:n};export default {fetch,connect};"),
  'js-rsa': data("const R={key:null,encrypt:()=>'',decrypt:()=>''};export default R;export const encrypt=R.encrypt;export const decrypt=R.decrypt;"),
  'node-forge': pathToFileURL(path.join(HERE, 'lingqi-ref-forge.mjs')).href,
};
// 参考工程自身没有 node_modules：lunar-javascript 借用本仓 web/node_modules（存在才映射）。
const LUNAR = path.join(ROOT, 'web/node_modules/lunar-javascript/index.js');
if (fs.existsSync(LUNAR)) STUBS['lunar-javascript'] = pathToFileURL(LUNAR).href;
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {}, clear: () => {} };
globalThis.sessionStorage = globalThis.localStorage;
registerHooks({
  resolve(spec, ctx, next) {
    if (STUBS[spec]) return { url: STUBS[spec], shortCircuit: true };
    if (spec.startsWith('.') && !/\.(m|c)?js$/.test(spec) && !/\.json$/.test(spec) && ctx.parentURL && ctx.parentURL.startsWith(REF_URL)) {
      const t = new URL(spec + '.js', ctx.parentURL);
      if (fs.existsSync(fileURLToPath(t))) return { url: t.href, shortCircuit: true };
    }
    return next(spec, ctx);
  },
  load(url, ctx, next) {
    if (url.startsWith(REF_URL)) {
      const p = fileURLToPath(url);
      if (url.endsWith('.json')) return { format: 'module', source: 'export default ' + fs.readFileSync(p, 'utf8') + ';', shortCircuit: true };
      if (/\.(m|c)?js$/.test(url)) return { format: 'module', source: fs.readFileSync(p, 'utf8'), shortCircuit: true };
    }
    return next(url, ctx);
  }
});
const imp = (rel) => import(pathToFileURL(path.join(REF, rel)).href);
const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
const short = (v) => { if (v === undefined) return 'undefined'; const s = typeof v === 'object' ? JSON.stringify(v) : String(v); return s.length > 40 ? s.slice(0, 37) + '...' : s; };
const bazi = { gender: 'Male', nongli: { yearGZByLunar: '庚午', monthNum: 6, dayNum: 15, clockTime: '12:00', shengXiaoLunar: '马' }, fourColumns: { year: { ganzi: '庚午' }, month: { ganzi: '癸未' }, day: { ganzi: '甲子' }, time: { ganzi: '庚午' } } };
const CASES = [
  { name: 'liuyao', rel: 'components/gua/liuyaoFacade.js', pick: ['gua.name', 'palaceType.palace', 'yongShen.key'], run: (m) => m.analyzeLiuyao(m.guaFromLines([1, 1, 1, 0, 0, 0]), [1], { dayGan: '甲', dayZhi: '子', monthZhi: '寅', yearGan: '甲', yearZhi: '子' }, {}) },
  { name: 'zeri', rel: 'divination/zeri/baziZeriScanEngine.js', pick: ['four.year.ganzi', 'four.day.ganzi', 'nongli.monthNum'], run: (m) => m.computeBaziScanPan({ zone: 'Asia/Shanghai', lon: 116.4, lat: 39.9, ad: 1 }, { timeAlg: 0 }, '1990-01-01', '12:00') },
  { name: 'sanshi', rel: 'components/taiyi/core/TaiYiCore.js', pick: ['calc', 'wufu', 'bigyo'], run: (m) => ({ calc: m.findCal('阳', 42), wufu: m.getWufu(724), bigyo: m.getBigYo(724) }) },
  { name: 'yizhangjing', rel: 'utils/yizhangjingReport.js', pick: ['pillars.0.star', 'chart.dir', 'timeStar'], run: (m) => m.buildYizhangjingModel(bazi, {}) },
  { name: 'fengshui', rel: 'components/fengshui/bazhai.js', pick: ['zhaiGroup', 'palaces.0.name', 'palaces.1.key'], run: (m) => m.bazhai({ zuoGua: '坎', ming: '乾', mode: 'zhai' }) },
  { name: 'lingqijing', rel: 'components/lingqi/data/lingqiJing.js', pick: ['length', '0.name', '1.counts'], run: (m) => { const t = m.default || m.LINGQI_GUA || m.LINGQI_JING || []; return { length: t.length, 0: t[0], 1: t[1] }; } },
  { name: 'suzhan(预期红)', rel: 'components/suzhan/SuZhanMain.js', pick: [], expectFail: true, run: (m) => m.buildHouseObjectLines({ houses: [], objects: [] }) },
];
let ok = 0;
const failed = [];
for (const c of CASES) {
  try {
    const m = await imp(c.rel);
    const out = c.run(m);
    const vals = c.pick.map((p) => p + '=' + short(get(out, p))).join('  ');
    console.log('OK   ' + c.name.padEnd(16) + ' | ' + vals);
    ok += 1;
  } catch (e) {
    const tag = c.expectFail ? 'RED  ' : 'FAIL ';
    console.log(tag + c.name.padEnd(16) + ' | ' + String(e.message).split('\n')[0].slice(0, 90));
    if (!c.expectFail) failed.push(c.name);
  }
}
const expected = CASES.filter((c) => !c.expectFail).length;
console.log('-'.repeat(60));
console.log('PASS ' + ok + '/' + expected + ' （suzhan 预期红：参考函数在 JSX 文件内）');
process.exit(ok >= 6 ? 0 : 1);
