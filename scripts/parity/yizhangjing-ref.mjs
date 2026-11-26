#!/usr/bin/env node
// 一掌经 · 参考 JS ↔ 我方 vendor 副本 逐例对拍（只读参考工程）。
// 参考: <REF>/utils/yizhangjingReport.js:47 buildYizhangjingModel（+utils/yizhangjingLocal.js
//       引擎 calcYizhangjing、utils/dayBoundary.js lunarByDayBoundary、utils/data/*.json 三张数据表）
// 我方: web/src/platform/yizhangjing/yizhangjingReport.js:205（与参考逐字节同；其 import 依赖
//       ./yizhangjingLocal、./dayBoundary、./data/*.json 同源 vendored 副本）
// 判等: buildYizhangjingModel(bazi, opts) 整对象深比较（引擎盘/逐柱断语/象义星性/流年总论/
//       交互格/重犯/神煞等）；非法输入两侧同为 null 或同抛。
// 用法: node scripts/parity/yizhangjing-ref.mjs  退出码 0 PASS / 1 FAIL / 2 SKIP（参考不存在）
import { checkPinned, loadRef, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'yizhangjing';
const REF_ENTRY = 'utils/yizhangjingReport.js';
const OUR_ENTRY = 'web/src/platform/yizhangjing/yizhangjingReport.js';
const PINNED = {
  [REF_ENTRY]: '05c6a5f52a6c2538f24625af118db0097d6813fcf07141b4d00c3884a6b2cea0',
  // 模型输出 = 引擎 + 日界 + 三张断语数据表，任一漂移都会改变文案，故一并钉死。
  'utils/yizhangjingLocal.js': 'd523779457220dfb2538a9daa68e04fd052f8f98543e0a7def9b4111dffee4b4',
  'utils/dayBoundary.js': 'e99a4a1449598ae77e9a65fd27f832540a83c45896e20f5ff66a5e57ce0de836',
  'utils/data/yizhangjingData.json': 'fb1655540dff056830e9e93b975ae4fb5145bed0819641623edb6cbed7b149b1',
  'utils/data/yizhangjingShensha.json': '0817d544576ed29faa9c876fe12cd2fd0442f6f3d095e028559cc8c65f753bc8',
  'utils/data/yizhangjingLore.json': '943b2a927ea1b427cd3a313024aede695a5ddcac9d5de60b9c6b5c032f00520d',
};

const pin = checkPinned(FAMILY, PINNED);
if (pin.exit !== undefined) { process.exit(pin.exit); }
const R = (await loadRef([REF_ENTRY]))[REF_ENTRY];
const O = (await loadOur([OUR_ENTRY]))[OUR_ENTRY];

const BASE = {
  gender: 'Male',
  nongli: { yearGZByLunar: '庚午', monthNum: 6, dayNum: 15, clockTime: '12:00', shengXiaoLunar: '马' },
  fourColumns: { year: { ganzi: '庚午' }, month: { ganzi: '癸未' }, day: { ganzi: '甲子' }, time: { ganzi: '庚午' } },
};
const mk = (patch) => {
  const b = JSON.parse(JSON.stringify(BASE));
  if (patch.gender) b.gender = patch.gender;
  if (patch.nongli) Object.assign(b.nongli, patch.nongli);
  if (patch.timeGz) b.fourColumns.time = { ganzi: patch.timeGz };
  return b;
};
// 12 例见 .artifacts/d-phase-samples.json techniques.yizhangjing / 审计 §2.4 E6
const RAW = [
  { id: 'C01-base庚午年六月十五午时', input: { bazi: 'BASE', opts: {} }, b: mk({}), opts: {} },
  { id: 'C02-genderFemale', input: { bazi: 'BASE+g=Female' }, b: mk({ gender: 'Female' }), opts: {} },
  { id: 'C03-monthNum1', input: { bazi: 'BASE+monthNum=1' }, b: mk({ nongli: { monthNum: 1 } }), opts: {} },
  { id: 'C04-monthNum12-dayNum30', input: { bazi: 'BASE+monthNum=12+dayNum=30' }, b: mk({ nongli: { monthNum: 12, dayNum: 30 } }), opts: {} },
  { id: 'C05-dayNum1', input: { bazi: 'BASE+dayNum=1' }, b: mk({ nongli: { dayNum: 1 } }), opts: {} },
  { id: 'C06-clockTime23_30子时', input: { bazi: 'BASE+time=23:30' }, b: mk({ nongli: { clockTime: '23:30' }, timeGz: '丙子' }), opts: {} },
  { id: 'C07-dingYue=jieqi', input: { bazi: 'BASE', opts: { dingYue: 'jieqi' } }, b: mk({}), opts: { dingYue: 'jieqi' } },
  { id: 'C08-leap十五夜半', input: { bazi: 'BASE+leap+day15+00:30', opts: { leapRule: 'midnight' } }, b: mk({ nongli: { leap: true, dayNum: 15, clockTime: '00:30' }, timeGz: '丙子' }), opts: { leapRule: 'midnight' } },
  { id: 'C09-chongfanKou=beta', input: { bazi: 'BASE', opts: { chongfanKou: 'beta' } }, b: mk({}), opts: { chongfanKou: 'beta' } },
  { id: 'C10-bazi=null', input: { bazi: null, opts: {} }, b: null, opts: {} },
  { id: 'C11-空nongli空fourColumns', input: { bazi: '{nongli:{},fourColumns:{}}' }, b: { gender: 'Male', nongli: {}, fourColumns: {} }, opts: {} },
  { id: 'C12-重复C01', input: { bazi: 'BASE', opts: {} }, b: mk({}), opts: {} },
];

const cases = RAW.map((c) => ({
  id: c.id,
  input: c.input,
  ref: () => R.buildYizhangjingModel(c.b, c.opts),
  our: () => O.buildYizhangjingModel(c.b, c.opts),
}));
const rows = await compareCases(cases);
process.exit(report(FAMILY, rows, '整对象深比较（引擎盘+断语+流年+交互格+重犯+神煞）'));
