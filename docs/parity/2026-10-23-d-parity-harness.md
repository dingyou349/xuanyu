# 阶段 D 对拍轨道：6 个前端自算技法 + 奇门（2026-10-23）

## 1. 目的与边界

阶段 A/B/C 迁移的多是「后端出数」的技法；阶段 D 剩下的 6 族（六爻、八字择日、三式/太乙、
一掌经、宿占、风水）是**前端纯函数自算**，既没有 Java 端点金标，也没有 Rust 引擎金标。
本轨道用同一套机器判据补上对拍：**钉死参考 JS 入口的 sha256 → 从参考纯函数现算真值 →
与我方 `web/src/platform/<tech>/*` 副本逐例深比较**。

- 参考工程（只读，仓库外）：`C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src`，
  可用 `DPHASE_REF` 覆盖（`scripts/parity/d-ref-shared.mjs:22-23`）。
- 不改参考工程、不改 `rust/` 与 `backend/`；真值全部现算，禁止手抄期望值。

## 2. 入口

```bash
node scripts/parity/d-run.mjs              # 聚合 7 族；0=无 FAIL，1=任一族 FAIL
node scripts/parity/<tech>-ref.mjs         # 单族；0 PASS / 1 FAIL / 2 SKIP（参考缺失）
```

| 文件 | 行数 | 作用 |
| --- | --- | --- |
| `scripts/parity/d-ref-shared.mjs` | 211 | 加载钩子 + sha256 钉死 + 逐例深比较/字段路径差异 + 报告 |
| `scripts/parity/d-run.mjs` | 64 | 7 族子进程、解析 `RESULT` 行、汇总表、退出码 |
| `scripts/parity/{liuyao,zeri,sanshi,yizhangjing,suzhan,fengshui}-ref.mjs` | 54/49/51/65/115/53 | 每族 12 例（suzhan 949） |
| `scripts/parity/lingqi-ref.mjs` | 323 | 既有奇门样板（本轮尾部 +1 行 `RESULT`） |

加载钩子（`d-ref-shared.mjs:installHooks`）对**参考根与我方 web 根同时**生效：相对 spec 缺扩展名补
`.js`、`.json` 转 `export default`、`.js` 强制 ESM、第三方模块用 data:URL 桩
（antd/umi/print-js/dva/js-rsa/node-forge/lunar-javascript）——参考树没有 `package.json`、没有
`node_modules`、import 普遍省扩展名，不套钩子无法在纯 node 下 import。

## 3. 判据

1. **sha256 钉死**：每族把参考 compute 入口（及其数据表）的 sha256 写死在脚本里；文件变化即
   `[FAIL] <family> 参考源漂移` 并 exit 1（打印新 sha），不会静默换源。
2. **真值现算**：每例同时调用参考模块与我方模块，期望值不落盘、不手抄。
3. **深比较**：对象全键、数组按位；差异报首个字段路径（`a.palaces[3].star` 之类）；
   双侧抛错按错误串比对（非法输入要求「同抛同文案」）。
4. 输出每族一行 `RESULT <family> PASS|FAIL|SKIP <p/t>`，供 `d-run` 聚合。

## 4. 七族口径与实测（2026-10-23，本机）

| 族 | 参考入口（sha256） | 我方副本 | 例数 | 判等 | 实测 |
| --- | --- | --- | --- | --- | --- |
| liuyao | `components/gua/liuyaoFacade.js` `88f58fd7c4ea…` | `web/src/platform/liuyao/liuyaoFacade.js` | 12 | `analyzeLiuyao` 整对象（29 键） | PASS 12/12 |
| zeri | `divination/zeri/baziZeriScanEngine.js` `a00dcbf8ab36…` + `utils/baziLunarLocal.js` `4dab08d885ef…` | `web/src/platform/zeri/baziZeriScanEngine.js` | 12 | `computeBaziScanPan` 整对象 | PASS 12/12 |
| sanshi | `components/taiyi/core/TaiYiCore.js` `db92d10f9cc4…` | `web/src/platform/taiyi/TaiYiCore.js`（与参考 sha 完全相同） | 12 | `findCal` 数组 + `getWufu/getBigYo/getSmallYo` 标量 | PASS 12/12 |
| yizhangjing | `utils/yizhangjingReport.js` `05c6a5f5f52a…` + 引擎/日界/3 张数据表共 6 文件 | `web/src/platform/yizhangjing/yizhangjingReport.js` | 12 | `buildYizhangjingModel` 整对象 | PASS 12/12 |
| suzhan | `components/suzhan/SuZhanMain.js` `90e39d52a4a1…` | `web/src/platform/suzhan/suzhanCore.js` | 949 | 逐字节 JSON（NaN→`"__NaN__"`） | PASS 949/949 |
| fengshui | `components/fengshui/{bazhai,baguaCore,liqiCore,fengshuiData,fengshuiGeom}.js` 5 文件 | `web/src/platform/fengshui/{bazhai,baguaCore}.js` | 12 | `bazhai` 整对象（`palaces[8]`）+ baguaCore 三函数 | PASS 12/12 |
| lingqijing | `core/lingqiCast.js` `25f5060043e…` 等 4 文件 | `web/src/platform/lingqi/*` | 126+125×4+… | oracle 复算 + 逐例 | PASS 全节一致(5节) |

`node scripts/parity/d-run.mjs` 实测：`合计 7 族 | PASS 7 | FAIL 0 | SKIP 0`，exit 0，总耗时约 1.2s。

样本边界（每族 12 例在审计 `docs/parity/2026-10-23-d-phase-audit.md` 同表）：liuyao 空 `lines:null`/
重复动线/空 ctx；zeri 闰日 2000-02-29、1900-01-01、2038-01-19、晚子时两档、`geo:{}`、非法日期
`2024-13-45`；sanshi 极值年 `-100`/`9999` 与 72 局边界；yizhangjing 闰月十五夜半、`dingYue:'jieqi'`、
`bazi:null`、空 `nongli`/`fourColumns`；fengshui 门主灶 + 无效坐卦 `X` + 359.9° 边界。

## 5. suzhan 特例（重要）

宿占的参考纯函数写在 `SuZhanMain.js`（JSX 文件）内部，纯 node 无法 import。该函数体早在
`scripts/generate-suzhan-original-source-oracle.cjs` 里逐字提取并冻结为
`web/tests/fixtures/suzhan-original-source-oracle.json`（128 combos × 949 cases）。
`suzhan-ref.mjs` 因此改为：①钉死 `SuZhanMain.js` 的 sha256；②要求夹具
`meta.extracted.suzhanCore.originalSha256` 等于同一 sha（证明夹具确由该参考源生成）；
③用与我方 `fieldsAdapter.ts:48-71` 等价的适配器重放 949 例。任何一环不符即 FAIL。

## 6. 门禁接入

`scripts/ci/m0.sh` 在 tarot oracle gate 与 `web typecheck` 之间新增一步 `node scripts/parity/d-run.mjs`
（`bash -n` 通过）。行为：

- 参考工程不在本机：6 族打印 `SKIP` 并 exit 2，`d-run` 记为 **SKIP（不计 PASS）** 但整体 exit 0
  —— 不让无参考机的 CI 变红，同时汇总里明确写出「未验证，非绿」。
- 参考源被改动：对应族 FAIL → `d-run` exit 1 → m0 失败。实测（伪 `DPHASE_REF`）：
  `合计 7 族 | PASS 1 | FAIL 0 | SKIP 6`，exit 0；lingqijing 用仓库内自带 oracle，故仍 PASS。
- 想真跑：`DPHASE_REF=<...>/astrostudyui/src node scripts/parity/d-run.mjs`。

## 7. 遗留

- 6 族的 12 例是**抽样**对拍（suzhan 才是全量 949）。参考函数域里仍有未抽样分支（如 zeri 的
  `phaseType` 全档、fengshui 的 `dayouNian/guaRelation` 单独入口），要全量需按
  `scripts/parity/d-phase-probe.mjs` 的方式扩充样本。
- 参考工程只存在于本机，CI 默认 SKIP；参考源的长期保管（sha 清单已写死在各脚本）尚未迁入仓库。
- `lingqi-ref.mjs` 的 `RESULT` 行是本轮新增；其 126/125 级例数口径见该脚本自身输出。
