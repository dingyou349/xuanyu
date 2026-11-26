#!/usr/bin/env node
// 八字择日 · 参考 JS ↔ 我方 vendor 副本 逐例对拍（只读参考工程）。
// 参考: <REF>/divination/zeri/baziZeriScanEngine.js:23 computeBaziScanPan（166 行）
// 我方: web/src/platform/zeri/baziZeriScanEngine.js:30（+7 行 vendored 头，正文逐字）
// 判等: computeBaziScanPan(geo, options, dateStr, timeStr) 整对象深比较
//       （four 17 键 / nongli 15 键 / godKeyPos / phaseType）；C11 非法日期要求两侧同抛。
// 用法: node scripts/parity/zeri-ref.mjs     退出码 0 PASS / 1 FAIL / 2 SKIP（参考不存在）
import { checkPinned, loadRef, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'zeri';
const REF_ENTRY = 'divination/zeri/baziZeriScanEngine.js';
const REF_DEP = 'utils/baziLunarLocal.js';
const OUR_ENTRY = 'web/src/platform/zeri/baziZeriScanEngine.js';
const PINNED = {
  [REF_ENTRY]: 'a00dcbf8ab368eec21adfa9f2dd818677a303bbfc914e5afc03ab49654f86b28',
  // 起盘四柱/农历全部由 baziLunarLocal 出数，一并钉死（原版 sha 与我方 vendored 头声明一致）。
  [REF_DEP]: '4dab08d885efc3ae1db599080144586e72469328c1d564a058d3b55e025d71b6',
};

const pin = checkPinned(FAMILY, PINNED);
if (pin.exit !== undefined) { process.exit(pin.exit); }
const R = (await loadRef([REF_ENTRY]))[REF_ENTRY];
const O = (await loadOur([OUR_ENTRY]))[OUR_ENTRY];

const GEO = { zone: 'Asia/Shanghai', lon: 116.4, lat: 39.9, ad: 1 };
// 12 例见 .artifacts/d-phase-samples.json techniques.zeri / 审计 §2.2 E6
const RAW = [
  { id: 'C01-1990-01-01', input: { geo: GEO, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' }, geo: GEO, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' },
  { id: 'C02-闰日2000-02-29', input: { geo: GEO, opt: { timeAlg: 0 }, d: '2000-02-29', t: '00:00' }, geo: GEO, opt: { timeAlg: 0 }, d: '2000-02-29', t: '00:00' },
  { id: 'C03-年末23_59', input: { geo: GEO, opt: { timeAlg: 0 }, d: '2024-12-31', t: '23:59' }, geo: GEO, opt: { timeAlg: 0 }, d: '2024-12-31', t: '23:59' },
  { id: 'C04-1969-07-20', input: { geo: GEO, opt: { timeAlg: 0 }, d: '1969-07-20', t: '20:17' }, geo: GEO, opt: { timeAlg: 0 }, d: '1969-07-20', t: '20:17' },
  { id: 'C05-1900-01-01', input: { geo: GEO, opt: { timeAlg: 0 }, d: '1900-01-01', t: '00:00' }, geo: GEO, opt: { timeAlg: 0 }, d: '1900-01-01', t: '00:00' },
  { id: 'C06-2038-01-19', input: { geo: GEO, opt: { timeAlg: 0 }, d: '2038-01-19', t: '03:14' }, geo: GEO, opt: { timeAlg: 0 }, d: '2038-01-19', t: '03:14' },
  { id: 'C07-晚子after23NewDay0', input: { geo: GEO, opt: { timeAlg: 0, after23NewDay: 0 }, d: '1990-01-01', t: '23:30' }, geo: GEO, opt: { timeAlg: 0, after23NewDay: 0 }, d: '1990-01-01', t: '23:30' },
  { id: 'C08-晚子lateZi0', input: { geo: GEO, opt: { timeAlg: 0, lateZiHourUseNextDay: 0 }, d: '1990-01-01', t: '23:30' }, geo: GEO, opt: { timeAlg: 0, lateZiHourUseNextDay: 0 }, d: '1990-01-01', t: '23:30' },
  { id: 'C09-timeAlg1', input: { geo: GEO, opt: { timeAlg: 1 }, d: '1990-01-01', t: '12:00' }, geo: GEO, opt: { timeAlg: 1 }, d: '1990-01-01', t: '12:00' },
  { id: 'C10-geo空', input: { geo: {}, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' }, geo: {}, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' },
  { id: 'C11-非法日期', input: { geo: GEO, opt: { timeAlg: 0 }, d: '2024-13-45', t: '12:00' }, geo: GEO, opt: { timeAlg: 0 }, d: '2024-13-45', t: '12:00' },
  { id: 'C12-重复C01', input: { geo: GEO, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' }, geo: GEO, opt: { timeAlg: 0 }, d: '1990-01-01', t: '12:00' },
];

const cases = RAW.map((c) => ({
  id: c.id,
  input: c.input,
  ref: () => R.computeBaziScanPan(c.geo, c.opt, c.d, c.t),
  our: () => O.computeBaziScanPan(c.geo, c.opt, c.d, c.t),
}));
const rows = await compareCases(cases);
process.exit(report(FAMILY, rows, '整对象深比较（four/nongli/godKeyPos/phaseType；C11 双侧同抛）'));
