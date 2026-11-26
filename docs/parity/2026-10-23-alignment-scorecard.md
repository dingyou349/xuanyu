# 40 技法 × 面对齐记分卡（2026-10-23）

> 本文件由 `node scripts/audit/alignment-scorecard.mjs --write` **程序化生成，禁止手改**；
> `--check` 会重新生成全文并逐字符比对，不一致 exit 1。
> 只读聚合既有看板产物（不重跑金标/测试）；缺产物 → `UNKNOWN` + WARN，**不编数字**。
> 时间列全部取自产物自带 `generatedAt` 或文件 mtime（不用墙钟），故同一批产物生成结果稳定。

## 1. 面 × 进度总表

| # | 面 | 进度 | 状态 | 出处（产物时间） |
| --- | --- | --- | --- | --- |
| ① | 契约分发（kind 可达） | 40/40 | OK | .artifacts/technique-dod.json@2026-11-08T21:10Z（CATALOG 40 kind） |
| ② | kind 级金标（实跑） | 39/40 kind · 802/1168 例 | WARN | rust/server-rs/tests/goldens/SUMMARY.json@2026-10-22T18:57Z · .artifacts/bff-golden-report.json@2026-11-15T11:00Z · xtask GOLDEN_TOTAL=1168 |
| ③ | 专属测试（kind 一个测试入口） | 40/40 | OK | .artifacts/technique-dod.json@2026-11-08T21:10Z kinds[].test |
| ④ | 拆分（一技法一文件，dispatch 已切） | 40/40 | OK | 实测 kinds/<bucket>/<kind>.rs 存在且 dispatch.file 指向（判据同 technique-dod.mjs:282）；另有 0 个文件已建未接线 |
| ⑤ | 端点级金标（回放） | 115/115 例通过 | OK | rust/server-rs/tests/endpoints/SUMMARY.json@2026-10-22T19:31Z · .artifacts/endpoint-golden-report.json@2026-10-24T01:06Z（`cargo test --test endpoint_goldens` 回放后自写；分端点 predict-pd 14/14 / pc-operations 39/39 / predict-native 62/62） · .artifacts/endpoint-gap-matrix.json@2026-10-23T00:29Z（归因用；生成器不在仓库内，failing=114 可能已过时） · docs/parity/2026-10-23-endpoint-goldens-replay.md |
| ⑥ | 渲染面（入口/面板/取数/结论字段） | 40/40 行 PASS · 字段满额 27/40 | OK | .artifacts/renderer-dod.json@2026-10-26T13:35Z（frozen 门 8/8） |
| ⑦ | 跨平台 ABI（native vs wasm32） | 611/1022 例逐字节相等 | WARN（报告标 stale） | .artifacts/abi-parity/report.json@2026-10-23T03:08Z · 39 kind 抽样 |
| ⑧ | 历史影子对拍（Spring 8088 vs Node 8091，已退役） | 不一致 0/38（一致 35 + 有意差 1 + 不可比 2） | HISTORICAL | .artifacts/shadow-parity/report-merged.json@2026-10-23T03:53Z · head f68ac64 · 角色守卫 probe 5 条 5 一致 |
| ⑨ | 云边缘契约（cloud-node） | 41 operation / 35 path（静态快照） | STATIC | docs/contract/openapi.v1.json@2026-11-13T15:13Z · backend/cloud-node/test/contract-routes.test.ts（静态检查；本轮未执行 vitest） |

口径：`HISTORICAL` 为旧服务历史证据，`STATIC` 仅为静态快照，均不代表当前运行通过；WARN 明细见脚本运行输出。

## 2. 40 行 kind 表

| kind | 类型 | kind 金标(例) | 专属测试 | 拆分文件 | 渲染面 | 端点覆盖 | 结论字段 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| bazi | A | 18 | astrostudycn/goldens.rs:155 | ✓ | ✓ | GOLDEN+COVERED | 1/5 |
| ziwei | A | 21 | astrostudycn/goldens.rs:162 | ✓ | ✓ | GOLDEN | 5/5 |
| liureng-gods | A | 24 | horosa-contract/liureng-gods.rs:384 | ✓ | ✓ | GOLDEN | 5/5 |
| nongli | A | 24 | horosa-contract/nongli.rs:30 | ✓ | ✓ | GOLDEN+COVERED | 3/5 |
| calendar | A | 24 | horosa-contract/calendar.rs:64 | ✓ | ✓ | GOLDEN+COVERED | 5/5 |
| qimen | B | 148 | horosa-engine/qimen_core_golden.rs:33 | ✓ | ✓ | — | 7/15 |
| taiyi | B | 76 | horosa-contract/taiyi.rs:19 | ✓ | ✓ | — | 5/5 |
| jinkou | B | 39 | horosa-contract/jinkou.rs:107 | ✓ | ✓ | — | 5/5 |
| wangji | B | 18 | horosa-contract/wangji.rs:1413 | ✓ | ✓ | — | 5/5 |
| wuzhao | B | 40 | kinwuzhao/stage_all.rs:8 | ✓ | ✓ | — | 2/5 |
| taixuan | B | 29 | horosa-contract/taixuan.rs:561 | ✓ | ✓ | — | 5/5 |
| jingjue | B | 29 | horosa-contract/jingjue.rs:475 | ✓ | ✓ | — | 5/5 |
| shenyishu | B | 24 | horosa-contract/shenyishu.rs:815 | ✓ | ✓ | — | 5/5 |
| geomancy | B | 24 | horosa-contract/geomancy.rs:2762 | ✓ | ✓ | — | 5/5 |
| shaozi | B | 24 | horosa-contract/shaozi.rs:592 | ✓ | ✓ | — | 5/5 |
| tieban | B | 24 | kintieban/lib.rs:901 | ✓ | ✓ | — | 3/4 |
| fendjing | B | 24 | horosa-contract/fendjing.rs:245 | ✓ | ✓ | — | 1/4 |
| beiji | B | 24 | horosa-contract/beiji.rs:678 | ✓ | ✓ | — | 1/5 |
| nanji | B | 24 | horosa-contract/nanji.rs:709 | ✓ | ✓ | — | 2/4 |
| chunzi | B | 24 | horosa-contract/chunzi.rs:1508 | ✓ | ✓ | — | 2/5 |
| xianqin | B | 21 | horosa-contract/xianqin.rs:968 | ✓ | ✓ | — | 3/5 |
| qizhengkin | B | 21 | horosa-contract/qizhengkin.rs:930 | ✓ | ✓ | — | 3/5 |
| astrology | C | 25 | horosa-contract/astrology.rs:257 | ✓ | ✓ | GOLDEN | 5/5 |
| synastry | C | 18 | horosa-contract/synastry.rs:117 | ✓ | ✓ | GOLDEN | 4/4 |
| composite | C | 18 | horosa-contract/composite.rs:227 | ✓ | ✓ | GOLDEN | 4/4 |
| analysis | C | 31 | horosa-contract/analysis.rs:21 | ✓ | ✓ | GOLDEN | 5/5 |
| solarreturn | C | 22 | horosa-contract/solarreturn.rs:34 | ✓ | ✓ | GOLDEN+COVERED | 4/4 |
| lunarreturn | C | 22 | horosa-contract/lunarreturn.rs:15 | ✓ | ✓ | GOLDEN+COVERED | 4/4 |
| harmonic | C | 34 | horosa-western/astro_original_derived_goldens.rs:326 | ✓ | ✓ | GOLDEN | 4/4 |
| draconic | C | 25 | horosa-western/astro_original_derived_goldens.rs:382 | ✓ | ✓ | GOLDEN | 4/4 |
| relocation | C | 20 | horosa-western/astro_original_derived_goldens.rs:491 | ✓ | ✓ | GOLDEN | 5/5 |
| germany | C | 28 | horosa-contract/germany.rs:567 | ✓ | ✓ | GOLDEN | 4/4 |
| india | C | 14 | horosa-contract/india.rs:64 | ✓ | ✓ | GOLDEN | 3/5 |
| secondary | C | 29 | horosa-service/predict_native_secondary_source.rs:37 | ✓ | ✓ | GOLDEN | 5/5 |
| profection | C | 28 | horosa-contract/profection.rs:76 | ✓ | ✓ | GOLDEN | 4/4 |
| solararc | C | 25 | horosa-contract/solararc.rs:16 | ✓ | ✓ | GOLDEN | 5/5 |
| planetaryarc | C | 31 | horosa-contract/planetaryarc.rs:28 | ✓ | ✓ | GOLDEN | 4/4 |
| zodiacalrelease | C | 42 | horosa-contract/zodiacalrelease.rs:80 | ✓ | ✓ | GOLDEN | 4/4 |
| chart3d | C | 32 | horosa-western/chart3d_state.rs:360 | ✓ | ✓ | GOLDEN+COVERED | 5/5 |
| lingqijing | D | — | horosa-core-abi/abi_goldens.rs:402 | ✓ | ✓ | — | 0/0 |

- `kind 金标`：`rust/server-rs/tests/goldens/SUMMARY.json` 例数（带 `!` = 与 technique-dod 快照不一致）；`—` = 无 BFF 金标。
- `专属测试`：`<crate>/<file>:<line>`，来自 technique-dod 的 test 归属。
- `拆分文件`：`✓` = kinds/<bucket>/<kind>.rs 存在且 dispatch 已切；`✓*` = 文件已建但 dispatch 未切（B 阶段在途）；`—` = 未拆。
- `渲染面`：renderer-dod 行状态；`结论字段`：`fields.hit/fields.total`（渲染层实际消费的结论字段数）；`0/0` = 该渲染行未声明结论字段。
- `端点覆盖`：`endpoint-coverage.json` 中该 kind 命中的端点状态集合；`—` = 台账里没有该 kind 的端点。

## 3. 未对齐清单（只列未绿项 + 归属 task）

1. **kind 级金标缺 1 个**：lingqijing（门禁 lingqijing BLOCKED）。legacy /api/v1/modules 只暴露 39 条，lingqijing 无参考端点可录；归属：**未排期**（需先定端点级真值录制方案）。
4. **端点台账 MISSING 3 条**：/predict/persianchart（PredictiveController.java）、/liureng/runyear（LiuRengController.java）、/qizheng/moira（QizhengMoiraController.java）。persianchart 属 B 类前端 TS（并入 **task-63**）；/liureng/runyear、/qizheng/moira 待判决（scripts/audit/endpoint-decisions.json）。
7. **结论字段未满额 12 个 kind**：bazi 1/5、qimen 7/15、wuzhao 2/5、tieban 3/4、fendjing 1/4、beiji 1/5、nanji 2/4、chunzi 2/5、xianqin 3/5、qizhengkin 3/5、india 3/5、nongli 3/5。归属：**task-89**（E12 结果页外壳，in_progress）+ **task-68**（E7 已完成的延伸清单）。
8. **已绿面**：kind 可达、专属测试 40/40、渲染面 40/40 PASS（frozen 门全绿）、云边缘 35 path 的静态契约。

## 4. 复跑命令与新鲜度要求

### 4.1 本记分卡

```bash
node scripts/audit/alignment-scorecard.mjs --write   # 重新生成本文件
node scripts/audit/alignment-scorecard.mjs --check   # 与重生成结果比对，不一致 exit 1
node scripts/audit/alignment-scorecard.mjs           # 只打印摘要 + WARN，不写文件
```

### 4.2 上游产物（本脚本只读，不代跑）

| 产物 | 生成命令 | 新鲜度要求 |
| --- | --- | --- |
| `.artifacts/technique-dod.json` + board | `node scripts/audit/technique-dod.mjs --write` | ≤24h；拆分/门禁/测试变动后必须重跑 |
| `.artifacts/renderer-dod.json` + board | `node scripts/audit/renderer-dod.mjs --write` | ≤24h；web/src 渲染层变动后必须重跑 |
| `rust/server-rs/tests/goldens/SUMMARY.json` | `cargo xtask verify-goldens` | 金标或引擎变动后必须重跑（1168 例） |
| `.artifacts/bff-golden-report.json` | `cargo xtask verify-goldens` | 同上；pass 必须等于 total |
| `rust/server-rs/tests/endpoints/SUMMARY.json` | 录制口径见 `docs/parity/2026-10-23-endpoint-goldens-replay.md` | 端点样本变更后重录；115 例 |
| `.artifacts/endpoint-golden-report.json` | `HOROSA_ENDPOINT_REPLAY=1 cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens`（回放测试在 rust/server-rs/tests/endpoint_goldens.rs:345-350 自写，⑤ 面通过例数取此文件） | 每次回放后自动刷新 |
| `.artifacts/endpoint-gap-matrix.json` | 归因矩阵（生成脚本不在仓库内）；只用于 ⑤ 面的分类名，其 failing 可能过时 | 归因批次后人工刷新 |
| `.artifacts/abi-parity/report.json` | `node scripts/abi/parity-node.mjs` | wasm/native 产物或引擎变动后必须重跑 |
| `.artifacts/shadow-parity/report-merged.json` | 历史 Spring/Node 对拍，运行器已退役 | 历史证据，不作为当前门禁 |
| `docs/contract/openapi.v1.json` | `pnpm check:contract` | 手动维护并校验快照；运行行为另做服务测试 |

巡检约定：任一产物超过 24h，其数字不可当「当前状态」引用；`--check` 在产物陈旧时仍只比对文本，
陈旧判断看 §1 的「产物时间」列与本节要求。
