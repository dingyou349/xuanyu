#!/usr/bin/env node
// 三式（太乙）· 参考 JS ↔ 我方副本 逐例对拍（只读参考工程）。
// 参考: <REF>/components/taiyi/core/TaiYiCore.js 的 findCal:295 / getWufu:354 / getBigYo:414 / getSmallYo:420
// 我方: web/src/platform/taiyi/TaiYiCore.js（与参考 sha256 完全相同 = 逐字节同源；另有
//       web/src/platform/sanshi/core/TaiYiCore.js 一行再导出 shim）
// 判等: 数组按位、标量按值（findCal 返回 [a,b,c]；wufu/bigyo/smallYo 返回数字）。
// 用法: node scripts/parity/sanshi-ref.mjs   退出码 0 PASS / 1 FAIL / 2 SKIP（参考不存在）
import { checkPinned, loadRef, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'sanshi';
const REF_ENTRY = 'components/taiyi/core/TaiYiCore.js';
const OUR_ENTRY = 'web/src/platform/taiyi/TaiYiCore.js';
const PINNED = {
  [REF_ENTRY]: 'db92d10f9cc4c6673a0f4b4244e663154142780aee9e20e6f2b11247451a4947',
};

const pin = checkPinned(FAMILY, PINNED);
if (pin.exit !== undefined) { process.exit(pin.exit); }
const R = (await loadRef([REF_ENTRY]))[REF_ENTRY];
const O = (await loadOur([OUR_ENTRY]))[OUR_ENTRY];

const FN = {
  findCal: (M, a) => M.findCal(a[0], a[1]),
  getWufu: (M, y) => M.getWufu(y),
  getBigYo: (M, y) => M.getBigYo(y),
  getSmallYo: (M, y) => M.getSmallYo(y),
};
// 12 例见审计 §2.3 E6（findCal 阳1/42/49/72、阴1/72；getWufu(-100/724/9999)、getBigYo(634/724)、getSmallYo(724)）
const RAW = [
  { id: 'C01-findCal阳1', fn: 'findCal', arg: ['阳', 1], input: { yy: '阳', n: 1 } },
  { id: 'C02-findCal阳42', fn: 'findCal', arg: ['阳', 42], input: { yy: '阳', n: 42 } },
  { id: 'C03-findCal阳49', fn: 'findCal', arg: ['阳', 49], input: { yy: '阳', n: 49 } },
  { id: 'C04-findCal阳72', fn: 'findCal', arg: ['阳', 72], input: { yy: '阳', n: 72 } },
  { id: 'C05-findCal阴1', fn: 'findCal', arg: ['阴', 1], input: { yy: '阴', n: 1 } },
  { id: 'C06-findCal阴72', fn: 'findCal', arg: ['阴', 72], input: { yy: '阴', n: 72 } },
  { id: 'C07-getWufu724', fn: 'getWufu', arg: 724, input: { year: 724 } },
  { id: 'C08-getBigYo724', fn: 'getBigYo', arg: 724, input: { year: 724 } },
  { id: 'C09-getSmallYo724', fn: 'getSmallYo', arg: 724, input: { year: 724 } },
  { id: 'C10-getWufu-100', fn: 'getWufu', arg: -100, input: { year: -100 } },
  { id: 'C11-getWufu9999', fn: 'getWufu', arg: 9999, input: { year: 9999 } },
  { id: 'C12-getBigYo634', fn: 'getBigYo', arg: 634, input: { year: 634 } },
];

const cases = RAW.map((c) => ({
  id: c.id,
  input: c.input,
  ref: () => FN[c.fn](R, c.arg),
  our: () => FN[c.fn](O, c.arg),
}));
const rows = await compareCases(cases);
process.exit(report(FAMILY, rows, 'findCal 数组按位 + wufu/bigyo/smallYo 标量'));
