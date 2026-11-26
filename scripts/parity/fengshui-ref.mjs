#!/usr/bin/env node
// 风水（八宅/八卦核心）· 参考 JS ↔ 我方副本 逐例对拍（只读参考工程）。
// 参考: <REF>/components/fengshui/{bazhai.js:43 dayouNian/:59 guaRelation/:74 bazhai,
//       baguaCore.js:71 degreeToGua/:96 composeHexagram/:14 guaBySectorNum}
// 我方: web/src/platform/fengshui/{bazhai,baguaCore}.js（bazhai 正文逐字，diff 仅头注释与
//       import 归一化；baguaCore 同源）。我方新增 attachPointerInteraction 在 fengshuiEngine.js，
//       属移动端交互增量，不在本对拍面内（见 web/tests/fengshui-touch-pointer.test.tsx）。
// 判等: bazhai 整对象深比较（19 键 + palaces[8]）；degreeToGua/composeHexagram/guaBySectorNum 整对象。
// 用法: node scripts/parity/fengshui-ref.mjs  退出码 0 PASS / 1 FAIL / 2 SKIP（参考不存在）
import { checkPinned, loadRef, loadOur, compareCases, report } from './d-ref-shared.mjs';

const FAMILY = 'fengshui';
const REF_BAZHAI = 'components/fengshui/bazhai.js';
const REF_BAGUA = 'components/fengshui/baguaCore.js';
const OUR_BAZHAI = 'web/src/platform/fengshui/bazhai.js';
const OUR_BAGUA = 'web/src/platform/fengshui/baguaCore.js';
const PINNED = {
  [REF_BAZHAI]: '63ec86b5313a4334443651be696486355f80e4af5a7cc9804abf1925ef529b31',
  [REF_BAGUA]: 'a1842265a36bb5377a9eb123b21fd9b3d3ef5a474d1ca89df5397c28c51892d5',
  // bazhai/baguaCore 的查表依赖，一并钉死（换表=换结果）。
  'components/fengshui/liqiCore.js': '8acc07cf5b5d487155f51c8a6273a33694f4bacf66ed1182e58437f144681af5',
  'components/fengshui/fengshuiData.js': 'fcc6b7a7911c800928891db902e634e919e7e64c597e6c31fa1b151914a35cc6',
  'components/fengshui/fengshuiGeom.js': '1494b251c863e65c195459a15aac8ae13a5311117a40251744215bc9ffc24a07',
};

const pin = checkPinned(FAMILY, PINNED);
if (pin.exit !== undefined) { process.exit(pin.exit); }
const RB = (await loadRef([REF_BAZHAI]))[REF_BAZHAI];
const RG = (await loadRef([REF_BAGUA]))[REF_BAGUA];
const OB = (await loadOur([OUR_BAZHAI]))[OUR_BAZHAI];
const OG = (await loadOur([OUR_BAGUA]))[OUR_BAGUA];

// 12 例见审计 §2.6 E6（bazhai 8 例含 mode:ju/门主灶/无效坐卦；baguaCore 4 例含 359.9 边界）
const RAW = [
  { id: 'C01-坎宅乾命', input: { zuoGua: '坎', ming: '乾' }, bazhai: { zuoGua: '坎', ming: '乾', mode: 'zhai' } },
  { id: 'C02-乾宅坤命', input: { zuoGua: '乾', ming: '坤' }, bazhai: { zuoGua: '乾', ming: '坤', mode: 'zhai' } },
  { id: 'C03-震宅巽命', input: { zuoGua: '震', ming: '巽' }, bazhai: { zuoGua: '震', ming: '巽', mode: 'zhai' } },
  { id: 'C04-艮宅兑命', input: { zuoGua: '艮', ming: '兑' }, bazhai: { zuoGua: '艮', ming: '兑', mode: 'zhai' } },
  { id: 'C05-坤宅坎命', input: { zuoGua: '坤', ming: '坎' }, bazhai: { zuoGua: '坤', ming: '坎', mode: 'zhai' } },
  { id: 'C06-modeJu', input: { zuoGua: '坎', ming: '乾', mode: 'ju' }, bazhai: { zuoGua: '坎', ming: '乾', mode: 'ju' } },
  { id: 'C07-门主灶', input: { zuoGua: '巽', ming: '离', doorGua: '震', mainGua: '坎', stoveGua: '乾' }, bazhai: { zuoGua: '巽', ming: '离', mode: 'zhai', doorGua: '震', mainGua: '坎', stoveGua: '乾' } },
  { id: 'C08-无效坐卦X', input: { zuoGua: 'X', ming: '乾' }, bazhai: { zuoGua: 'X', ming: '乾', mode: 'zhai' } },
  { id: 'C09-degree0', input: 0, bagua: (M) => M.degreeToGua(0) },
  { id: 'C10-degree359_9', input: 359.9, bagua: (M) => M.degreeToGua(359.9) },
  { id: 'C11-compose乾_坤', input: ['乾', '坤'], bagua: (M) => M.composeHexagram('乾', '坤') },
  { id: 'C12-guaBySectorNum1', input: 1, bagua: (M) => M.guaBySectorNum(1) },
];

const cases = RAW.map((c) => (c.bazhai
  ? { id: c.id, input: c.input, ref: () => RB.bazhai(c.bazhai), our: () => OB.bazhai(c.bazhai) }
  : { id: c.id, input: c.input, ref: () => c.bagua(RG), our: () => c.bagua(OG) }));
const rows = await compareCases(cases);
process.exit(report(FAMILY, rows, 'bazhai 整对象（palaces[8]）+ baguaCore 三函数'));
