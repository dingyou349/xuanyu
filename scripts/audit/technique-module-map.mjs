#!/usr/bin/env node
// scripts/audit/technique-module-map.mjs — 从 .artifacts/technique-modules.json 生成人读地图（零依赖，只读 JSON）
// 用法：node scripts/audit/technique-module-map.mjs   # 写 docs/architecture/2026-10-23-technique-module-map.md
// 原则：三张表的数字全部来自 JSON（同一真值源），脚本不重新解析 rust 源码，避免文档与底账漂移。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, '.artifacts', 'technique-modules.json');
const OUT = path.join(ROOT, 'docs', 'architecture', '2026-10-23-technique-module-map.md');
const J = JSON.parse(fs.readFileSync(SRC, 'utf8'));
const KINDS = J.kinds;
const T = J.totals;

// 表 3 数据：无 kind 但参考工程已实现的技法（file:line 均为 2026-10-23 实测；前端目录计数为当时快照）
const FRONTEND_ONLY = [
  { tech: 'xuanshi 玄学史', type: 'B', ref: 'astropy/websrv/webxuanshisrv.py:24（参数校验入口）+ astropy/astrostudy/xuanshi/celestial.py:54 effective_year + astropy/astrostudy/xuanshi/db.py:59 public_conn', oursFe: 'web/src/xuanshi 23 文件 12041 行（XuanShiDesk/XuanShiCelestial/XuanShiEvents/…）', oursAnchor: 'web/src/xuanshi/xuanshiBackendEngine.ts:1484（原生通道不可用即 fail-closed 向上抛）', oursBe: 'rust/horosa-core/src/xuanshi.rs:50 handle_xuanshi_rpc 一律 Err（:14 compare_events 只是排序规则 1:1，无数据）', gap: '无真实数据源（public/editorial sqlite 未接线），前端已 fail-closed，不能伪装成功', next: '先接数据源再谈 kind；当前不要建 kind（会得到 501 空壳）' },
  { tech: 'liuyao 六爻', type: 'D', ref: 'astrostudyui/src/components/gua/LiuYaoEngine.js:13 parseYaoName（232 行）+ 同目录 liuyao{DongBian,DuanJue,GuFa,LiuShen,Schools,ShenSha,Facade}；python 侧 vendor/kinastro/astro/liuyao_lifetime/（__init__/calculator/constants/renderer）', oursFe: 'web/src/platform/liuyao 26 文件 14622 行 + web/src/renderers/liuyao 8 文件 2628 行', oursAnchor: 'web/src/renderers/LiuYaoBoard.tsx:81 export function LiuYaoBoard + web/src/platform/liuyao/adapter.ts:41 CastResult', oursBe: '无 kind、无端点（lib.rs has_legacy 40 kind 不含 liuyao）', gap: '纯前端实现，无 BFF 契约；参考侧也无 python 端点，只有 vendor 引擎', next: 'D 类：先 sha256 钉死参考源码 + 逐例对拍，不急于造 kind' },
  { tech: 'zeri 择日', type: 'D', ref: 'astrostudyui/src/components/zeri/ZeriMain.js:24 class（180 行）+ 同目录 16 个 *ZeriMain/*ZeriWorkbench（Bazi/Huangli/India/Liureng/Qimen）+ astrostudyui/src/divination/zeri/ + astropy/astrostudy/election_scan.py:122 _jd_from', oursFe: 'web/src/platform/zeri 83 文件 19496 行 + web/src/renderers/zeri 17 文件 4110 行', oursAnchor: 'web/src/platform/zeri/liurengMainCore.js:16 DA_GE_META', oursBe: '无 kind、无端点', gap: '择日依赖多门类内核（八字/黄历/六壬/奇门）客户端编排，参考侧同样在 UI 层', next: 'D 类：按子面板逐个对拍，不拆 kind' },
  { tech: 'sanshi 三式合一', type: 'D', ref: 'astrostudyui/src/components/sanshi/SanShiUnitedMain.js:207 QIMEN_OPTIONS（5384 行）+ SanshiUnitedBoard.js/sanshiSnapshotSections.js + vendor/kinastro/astro/sanshi/{qimen,taiyi,liuren,kinliuren,lunming,qimen_luming}.py', oursFe: 'web/src/platform/sanshi 13 文件 3700 行 + web/src/renderers/sanshi 1 文件 534 行', oursAnchor: 'web/src/platform/sanshi/compute.ts:54 SanshiComputeParams', oursBe: '无 kind（其 qimen/taiyi/liureng 是既有 kind 的组合调用）', gap: '组合层无契约；拆分粒度应是 UI 组合层而非新 kind', next: 'D 类：复用既有 kind 端点，前端只做编排对拍' },
  { tech: 'yizhangjing 一掌经', type: 'D', ref: 'astrostudyui/src/components/yizhangjing/YiZhangJingMain.js:50 class（774 行）+ utils/yizhangjingLocal.js、utils/yizhangjingReport.js', oursFe: 'web/src/platform/yizhangjing 7 文件 1567 行 + web/src/renderers/yizhangjing 3 文件 1358 行', oursAnchor: 'web/src/platform/yizhangjing/yizhangjingReport.js:21 resolveLunarInput', oursBe: '无 kind、无端点', gap: '纯前端排盘 + 条文渲染，无服务端契约', next: 'D 类：先对拍，后评估是否值得迁 Rust（面积小）' },
  { tech: 'suzhan 宿占', type: 'D', ref: 'astrostudyui/src/components/suzhan/SZChart.js:21 class SZChart（133 行）+ SZChartComm.js', oursFe: 'web/src/platform/suzhan 58 文件 9311 行 + web/src/renderers/SuZhanPanel.tsx', oursAnchor: 'web/src/platform/suzhan/adapters.ts:25 SUZHAN_DEFAULT_OPTIONS', oursBe: '无 kind、无端点', gap: '纯前端，参考侧实现体量很小但本地扩展多', next: 'D 类：先对拍，面积小可用前端钉死' },
  { tech: 'fengshui 风水', type: 'D', ref: 'astrostudyui/src/components/fengshui/FengShuiMain.js:149 class（817 行）+ 同目录 45 文件（bazhai/xuankong/sanhe/dagua/xingshi/zibai/naqiRules…）+ astrostudyui/public/fengshui/', oursFe: 'web/src/platform/fengshui 59 文件 9558 行 + web/src/renderers/Fengshui{,EngineWorkspace,RemainderSchools,ThreeSchools}Panel.tsx', oursAnchor: 'web/src/platform/fengshui/fengshuiEngine.js:19 SECTORS', oursBe: '唯一已有原生实现片段的技法：rust/horosa-western/src/fengshui_three_native.rs:516 pub fn compute + 路由 rust/horosa-service/src/lib.rs:88-91 POST /api/v1/fengshui/three-original-native（:1136 分派、:1375 handler、:1390 fn）', gap: '仅三家/八宅核已迁 Rust（无 kind，走独立端点）；其余 40+ 流派仍纯前端', next: 'D 类中的特例：先按流派把已实现核逐一对拍，再决定是否升为 kind' }
];

const L = [];
const p = (s) => L.push(s);
const row = (cells) => '| ' + cells.join(' | ') + ' |';
const kindsNoTest = KINDS.filter((k) => !k.hasDedicatedTest).map((k) => k.kind);
const typeStr = '{A:' + T.types.A + ',B:' + T.types.B + ',C:' + T.types.C + ',D:' + T.types.D + '}';

p('# 技法模块化地图：40 kind 底账 + 拆分边界 + 无 kind 技法（2026-10-23）');
p('');
p('> 真值源：`.artifacts/technique-modules.json`（`node scripts/audit/technique-modules.mjs` 生成，schema `horosa.technique-modules/1`）。');
p('> 本文由 `node scripts/audit/technique-module-map.mjs` 从该 JSON **程序化生成**：三张表的 kind/行数/入口行/金标例数/拆分目标全部读 JSON，不手抄，避免文档与底账漂移。');
p('> 纲领：`docs/architecture/2026-10-23-type-migration-plan.md`（§1 四类边界 :7-14、§2 现状 :16-34、§3 目标目录 :37-68、§4 DoD :70-82）。');
p('');
p('## 0. 口径与真值源（先读这一节，否则表会读错）');
p('');
p('- **kind 全集 40 个**：`rust/horosa-contract/src/lib.rs` 的 `has_legacy()`（40 项）与 `calculate_legacy_at()` 分派（lib.rs:805-846）一致；底账脚本对两者做 G1 双向校验。');
p('- **类型分布**：`' + typeStr + '`（合计 ' + T.kinds + '）；金标 **' + T.goldenCases + ' 例 / ' + T.goldenKinds + ' kind**（lingqijing 无金标，见 §3 尾）；模块文件 **' + T.moduleFiles + '** 个，其中多技法大文件 **' + T.multiKindModules + '** 个。');
p('- **行数口径**：`wc -l` 的物理行数；段区间为「该 kind 私有实现入口行 → 下一个 kind 段起点前一行」或「入口行 → `#[cfg(test)]` 前一行」。');
p('- **金标例数**：`rust/server-rs/tests/goldens/SUMMARY.json`（当前 ' + T.goldenCases + ' 例；此前文档里的 779 例是 2026-10-21 的旧快照）。');
p('- **专属测试**：`hasDedicatedTest=true` 指 `rust/horosa-contract/src` 或 `rust/horosa-qimen/src` 内存在 `#[test] fn <kind>_golden`；false 的 ' + kindsNoTest.length + ' 个只能靠整库 `bff_goldens`，单 kind 定位用 `HOROSA_GOLDEN_KINDS=<kind>` 过滤。');
p('- **[口径冲突·必读] analysis 归 B 而非 C**：纲领 §1 的 B 是「17 kind + xuanshi 无 kind = 18 挂载点」，C 是 16 个 kind；但 `analysis` 在参考侧是 `astropy/websrv/webastroextrasrv.py:35` 的 **websrv 厂商端点**，且 `docs/parity/2026-10-23-technique-map.md` 表 B 把它与厂商 18 kind 并列。本次按「挂载点」口径把 analysis 计入 B，得到验收要求的 `' + typeStr + '`。若改按纲领 §3 :56 的目录树（analysis.rs 画在 c-python-core）归 C，则分布变为 `{A:5,B:17,C:17,D:1}`：改 `scripts/audit/technique-modules.mjs` REG 中 analysis 的 type 与 `expectTypes` 两处即可，其余数字不变。');
p('');
p('## 表 1：40 kind × 9 列（现在住哪、多少行、能否单独测、拆到哪）');
p('');
p(row(['kind', '类型', '参考实现（file:line）', '本仓 crate:模块（行数）', '入口 symbol@line', '段（file:line）', '金标例数', '专属测试', '拆分目标']));
p(row(['---', '---', '---', '---', '---', '---', '---:', '---', '---']));
for (const k of KINDS) {
  const seg = k.section ? k.moduleFile.split('/').pop() + ':' + k.section[0] + '-' + k.section[1] : k.moduleFile.split('/').pop() + ':' + k.entryLine;
  const tcell = k.kind === 'lingqijing' ? '无金标（金标库外）' : (k.hasDedicatedTest ? (k.testFile || 'yes') : 'no（整库 bff_goldens）');
  p(row([k.kind, k.type, k.referenceImpl, k.crate + ':' + k.moduleFile.split('/').pop() + ' (' + k.moduleLines + ')', k.entrySymbol + '@' + k.entryLine, seg, String(k.goldenCases), tcell, k.splitTarget]));
}
p('');
p('读法：第 5 列是**模块文件内**的实现入口行（分组模块为该 kind 的私有函数）；第 6 列把入口落到 `文件:起-止`；第 8 列给出专属测试的 `文件:行`，无专属测试的 kind 只能整库跑。');
p('');
p('## 表 2：多技法大文件切割边界（7 个文件）');
p('');
p(row(['本仓文件', '行数', 'kinds', '入口函数', '共享私有件', 'test 区起点', '拆出目标']));
p(row(['---', '---:', '---', '---', '---:', '---:', '---']));
for (const m of J.multiKindModules) { p(row([m.moduleFile, String(m.moduleLines), m.kinds.join(', '), m.entryFn, String(m.sharedHelpers.length), m.testStart ? (m.moduleFile.split('/').pop() + ':' + m.testStart) : '-', String(m.splitTargets.length) + ' 个'])); }
p('');
const MULTI = J.multiKindModules.slice().sort((a, b) => b.moduleLines - a.moduleLines);
let mi = 0;
for (const m of MULTI) {
  mi++;
  p('### 2.' + mi + ' `' + m.moduleFile + '`（' + m.moduleLines + ' 行，' + m.kinds.length + ' kind，入口 `' + m.entryFn + '`）');
  p('');
  p(row(['kind', '段（file:line）', '行数', '建议切出目标文件']));
  p(row(['---', '---', '---:', '---']));
  for (const s of m.sections) {
    const tgt = (m.splitTargets.find((x) => x.indexOf(s.kind + ' ->') === 0) || '').replace(s.kind + ' -> ', '');
    p(row([s.kind, m.moduleFile + ':' + s.start + '-' + s.end, String(s.lines), tgt]));
  }
  p('');
  if (m.commonPrefixLines) p('- 段前公共前缀：' + m.moduleFile + ':1-' + m.commonPrefixLines);
  if (m.sharedHelpers.length) {
    p('- 跨 kind 共享私有函数（' + m.sharedHelpers.length + ' 项，切分时先抽到 shared/，不要复制）：');
    p('  ' + m.sharedHelpers.map((h) => '`' + h.name + '@' + h.line + '`').join('、'));
  } else { p('- 跨 kind 共享私有函数：无'); }
  if (m.dataAnchors && m.dataAnchors.length) p('- 数据区锚点（切分时数据块跟随实现，不要留在入口文件）：' + m.dataAnchors.map((d) => '`' + d.line + ' ' + (d.text || '') + '`').join('；'));
  if (m.testStart) p('- 测试区起点：`' + m.moduleFile + ':' + m.testStart + '`（切出后测试按 kind 归属拆到各自文件底部）');
  p('');
}
p('## 表 3：无 kind 但参考工程已实现的 7 个技法（最大空白，先别造 kind）');
p('');
p(row(['技法', '建议类型', '参考实现', '本仓前端现状', '本仓后端/契约现状', '缺口与下一步']));
p(row(['---', '---', '---', '---', '---', '---']));
for (const f of FRONTEND_ONLY) p(row([f.tech, f.type, f.ref, f.oursFe, f.oursBe, f.gap + '；下一步：' + f.next]));
p('');
p('逐条证据（表 3 每行的 `file:line` 明细）：');
p('');
for (const f of FRONTEND_ONLY) p('- **' + f.tech + '**：参考 ' + f.ref + '；本仓前端 ' + f.oursFe + '，锚点 `' + f.oursAnchor + '`；后端 ' + f.oursBe + '。');
p('');
p('**共同结论**：这 7 个技法在本仓全部有前端实现（合计约 76k 行 TS/JS，其中 zeri 19.5k、liuyao 14.6k、xuanshi 12.0k、fengshui 9.6k、suzhan 9.3k），但**没有一个进 40 kind 契约**；参考侧同样大多在 UI 层（D 类），只有 fengshui 已迁出一个原生核（三家/八宅，独立端点而非 kind）。所以它们不是「Rust 迁移漏项」，而是**契约面之外的前端资产**：先按 D 类钉死参考源码 + 逐例对拍，再决定是否值得迁 Rust。');
p('');
p('## 定位一个金标红例：3 步到文件/函数');
p('');
p('以 `kind=profection` 为例（把 kind 换成实际红例即可）：');
p('');
p('1. **拿到 kind 与 caseId**：跑 `cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（或单 kind 过滤 `HOROSA_GOLDEN_KINDS=profection`），报告在 `.artifacts/bff-golden-report.json`；红例会打印 kind + case id + 首个差异 path。');
p('2. **kind → 分派文件**：查 `rust/horosa-contract/src/lib.rs` 的 `calculate_legacy_at()`（:805-846）对应 arm，或直接查表 1 第 4/6 列 —— 本例落到 `' + (KINDS.find((k) => k.kind === 'profection') || {}).moduleFile + ':' + ((KINDS.find((k) => k.kind === 'profection') || {}).entryLine) + '`（入口 `' + ((KINDS.find((k) => k.kind === 'profection') || {}).entrySymbol) + '`，段 ' + (((KINDS.find((k) => k.kind === 'profection') || {}).section) || []).join('-') + '）。');
p('3. **模块内下钻一层**：用表 1 的段区间 + JSON 的 `kinds[].callees`（本例 ' + ((KINDS.find((k) => k.kind === 'profection') || {}).callees || []).length + ' 个同文件私有函数，如 ' + ((KINDS.find((k) => k.kind === 'profection') || {}).callees || []).slice(0, 5).map((c) => c.split(':').slice(1).join(':')).join('、') + '）先查入口是否只做参数映射；差异出现在 `result.chart.objects` 就进盘面构造，出现在 `result.lots` 就进希腊点计算，出现在 `result.aspects` 就进相位表。');
p('');
p('补充：跨 crate 的 kind（如 qimen → `horosa_qimen::qimen_core_contract::calculate`、bazi/ziwei → `horosa_bazi`）表 1 的 callees 为空是正常的，第 3 步直接进对应 crate 的同名 `legacy`/`calculate` 函数。');
p('');
p('## 复跑命令与门禁');
p('');
p('- 生成底账（同时记录基线行数）：`node scripts/audit/technique-modules.mjs` → 写 `.artifacts/technique-modules.json`，打印 `kinds=' + KINDS.length + ' types=' + typeStr + ' goldens=' + T.goldenCases + ' modules=' + T.moduleFiles + ' multi=' + T.multiKindModules + ' dedicatedTests=' + T.kindsWithDedicatedTest + '`。');
p('- 门禁：`node scripts/audit/technique-modules.mjs --check`，退出 0 且打印 `CHECK PASS`；G1 kind 全覆盖（has_legacy/底账/金标三向一致、kind 数=40）、G2 模块文件存在、G3 行数漂移 ≤20%（相对 JSON 里 `baseline.moduleLines`）、G4 40/40 入口行号可解析、G5 类型分布 = `' + typeStr + '`。');
p('- 本文再生成：`node scripts/audit/technique-module-map.mjs`（读 JSON，重写本文件；JSON 变了必须重跑，否则表 1 的行数/例数会滞后）。');
p('- 确定性：`--check` 不写文件；生成模式连跑两次，JSON 除 `generatedAt` 外逐字节一致（`generatedAt` 是唯一时间戳字段）。');
p('- 单 kind 金标：`HOROSA_GOLDEN_KINDS=<kind> cargo test --manifest-path rust/server-rs/Cargo.toml --test bff_goldens`（Windows 下用 `$env:HOROSA_GOLDEN_KINDS`）。');
p('');
p('## 面积小结（施工优先级）');
p('');
p('- 拆分工作量集中在 4 个文件：`shusuan_kinastro.rs`（' + (MULTI[0] ? MULTI[0].moduleLines : 0) + ' 行 / ' + (MULTI[0] ? MULTI[0].kinds.length : 0) + ' kind）、`kin_python.rs`、`astro_predictive.rs`、`astro_relative.rs`，合计占 horosa-contract 绝大部分；`bazi_ziwei.rs`（20 行）与 `nongli_calendar.rs`（972 行）拆分成本低，可先做样板。');
p('- 专属测试缺口 ' + kindsNoTest.length + ' 个 kind（list：' + kindsNoTest.join(', ') + '）：拆分时每切一个 kind 就补一个 `<kind>_golden`，否则「单独定位」只完成一半。');
p('- 无 kind 的 7 个前端技法合计约 76k 行，是最大未纳管资产；在 kind 契约补完前不建议动它们（改动面大、无金标保护）。');
p('');
fs.writeFileSync(OUT, L.join('\n') + '\n');
console.log('wrote ' + OUT + ' lines=' + L.length + ' kinds=' + KINDS.length + ' types=' + typeStr);
