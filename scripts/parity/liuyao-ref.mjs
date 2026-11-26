#!/usr/bin/env node
// 六爻 · 参考 JS ↔ 我方 vendor 副本 逐例对拍（只读参考工程）。
// 参考: <REF>/components/gua/liuyaoFacade.js（导出 analyzeLiuyao:45 / guaFromLines:289）
// 我方: web/src/platform/liuyao/liuyaoFacade.js（vendored 副本，diff 仅 import 归一化）
// 判等: analyzeLiuyao 整对象深比较（29 键，含 gua/palaceType/yaos/yongShen/dongBian/shenSha/
//       duanJue/gufa/yingqi/tianshi…）；非法输入按哨兵 {invalid:true} 或错误语义比对。
// 参考文件 sha256 钉死：漂移即 FAIL（防静默换源），可用 DPHASE_REF 覆盖参考根。
// 用法: node scripts/parity/liuyao-ref.mjs
// 退出码: 0 PASS / 1 FAIL / 2 SKIP（参考工程不存在，非绿）
import { checkPinned, loadRef, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'liuyao';
const REF_ENTRY = 'components/gua/liuyaoFacade.js';
const OUR_ENTRY = 'web/src/platform/liuyao/liuyaoFacade.js';
const PINNED = {
  [REF_ENTRY]: '88f58fd7c4ea8c5f5534cbc33b455ec83adca8973e19caedf3b2d280299feff3',
};

const pin = checkPinned(FAMILY, PINNED);
if (pin.exit !== undefined) { process.exit(pin.exit); }
const R = (await loadRef([REF_ENTRY]))[REF_ENTRY];
const O = (await loadOur([OUR_ENTRY]))[OUR_ENTRY];

const CTX = { dayGan: '甲', dayZhi: '子', monthZhi: '寅', yearGan: '甲', yearZhi: '子' };
const lctx = (over) => Object.assign({}, CTX, over || {});
function run(M, lines, moves, ctx) {
  const gua = M.guaFromLines(lines);
  return gua ? M.analyzeLiuyao(gua, moves, lctx(ctx), {}) : { invalid: true };
}

// 12 例（.artifacts/d-phase-samples.json techniques.liuyao，与 docs/parity/2026-10-23-d-phase-audit.md §2.1 E6 同表）
const RAW = [
  { id: 'C01-乾坤basic', input: { lines: [1, 1, 1, 0, 0, 0], moving: [] }, lines: [1, 1, 1, 0, 0, 0], moves: [] },
  { id: 'C02-坤乾动初', input: { lines: [0, 0, 0, 1, 1, 1], moving: [1] }, lines: [0, 0, 0, 1, 1, 1], moves: [1] },
  { id: 'C03-离坎动1_6', input: { lines: [1, 0, 1, 0, 1, 0], moving: [1, 6] }, lines: [1, 0, 1, 0, 1, 0], moves: [1, 6] },
  { id: 'C04-坎离动2_4', input: { lines: [0, 1, 0, 1, 0, 1], moving: [2, 4] }, lines: [0, 1, 0, 1, 0, 1], moves: [2, 4] },
  { id: 'C05-巽震动3', input: { lines: [1, 1, 0, 0, 1, 1], moving: [3] }, lines: [1, 1, 0, 0, 1, 1], moves: [3] },
  { id: 'C06-六爻全动', input: { lines: [1, 1, 1, 1, 1, 1], moving: [1, 2, 3, 4, 5, 6] }, lines: [1, 1, 1, 1, 1, 1], moves: [1, 2, 3, 4, 5, 6] },
  { id: 'C07-行数不足6', input: { lines: [1, 1, 1, 0, 0], moving: [] }, lines: [1, 1, 1, 0, 0], moves: [] },
  { id: 'C08-含非二进制2', input: { lines: [2, 1, 0, 1, 0, 1], moving: [] }, lines: [2, 1, 0, 1, 0, 1], moves: [] },
  { id: 'C09-空ctx', input: { lines: [1, 1, 1, 0, 0, 0], moving: [], ctx: {} }, lines: [1, 1, 1, 0, 0, 0], moves: [], ctx: {} },
  { id: 'C10-癸亥月子', input: { lines: [1, 0, 0, 1, 1, 0], moving: [2], ctx: '癸亥月子' }, lines: [1, 0, 0, 1, 1, 0], moves: [2], ctx: { dayGan: '癸', dayZhi: '亥', monthZhi: '子', yearGan: '癸', yearZhi: '亥' } },
  { id: 'C11-重复动线', input: { lines: [1, 1, 1, 0, 0, 0], moving: [1, 1, 1] }, lines: [1, 1, 1, 0, 0, 0], moves: [1, 1, 1] },
  { id: 'C12-空输入null', input: { lines: null, moving: [] }, lines: null, moves: [] },
];

const cases = RAW.map((c) => ({
  id: c.id,
  input: c.input,
  ref: () => run(R, c.lines, c.moves, c.ctx),
  our: () => run(O, c.lines, c.moves, c.ctx),
}));
const rows = await compareCases(cases);
process.exit(report(FAMILY, rows, '整对象深比较（analyzeLiuyao 29 键）'));
