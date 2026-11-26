# 40 kind 阶段验收看板（机器化自检）

本文由 `node scripts/audit/technique-dod.mjs --write` 生成，数字全部来自脚本对真值源的实测；手改无效（`--check` 判 FAIL）。

## 0. 口径（每条写死真值源）

1. **type / bucket**：`rust/xtask/src/main.rs` 的 `KINDS_A..D`；bucket 目录名取 `docs/architecture/2026-10-23-type-migration-plan.md:43-58`（A 对应 a-java-native 等）。
2. **当前实现位置**：解析 `rust/horosa-contract/src/lib.rs` 的 `calculate_legacy_at` 分派表后映射到目标 crate 文件并定位 fn 行，不抄记忆值。
3. **目标模块路径**：`rust/horosa-contract/src/kinds/<bucket>/<kind>.rs`，存在性由脚本 stat 判定（本轮 40/40 已拆分）。
4. **金标例数**：`rust/server-rs/tests/goldens/<kind>.json.gz` 的 cases.length，与 SUMMARY.json 合计 1168 交叉校验；lingqijing 无 BFF 金标记 N/A（走 `web/src-tauri/test-data/lingqi-original-oracle.json`）。
5. **单技法门禁**：PASS 当且仅当该 kind 有金标文件（`HOROSA_GOLDEN_KINDS` 过滤需要它，见 `rust/server-rs/tests/bff_goldens.rs:188-199`）；参数本身已存在（`rust/xtask/src/main.rs:219-265`），lingqijing 被 `:193-196` 的前置 assert 挡住故记 BLOCKED（--type D 同因不可用）。
6. **专属测试**：按冻结表解析 file:fn 并校验上文含 #[test]/#[tokio::test]；解析不到即 MISSING，不猜。
7. **结论断言行数**：kind 级取 `scripts/conclusion-assertions/expected.json`（39 kind 共 182 行，lingqijing 6 行）；例级取 `scripts/conclusion-assertions/expected-all.json` 的 totals.rows=5500。
8. **D 类 sha 钉死**：`scripts/parity/lingqi-ref.mjs:31-34` 的 PINNED_SHA256，并与 `web/src-tauri/test-data/lingqi-original-oracle.json` 的 sourceAlgorithmSha256 / sourceCorpusSha256 互校。

## 1. 主表（40 kind）

| kind          | type | 现位置 file:fn@line                               | 目标 kinds/<bucket>/      | 金标   | 门禁    | 专属测试                            | 断言 kind/例 | 缺口 |
|---|---|---|---|---|---|---|---|---|
| bazi          | A    | hc/kinds/a-java-native/bazi.rs:bazi@13            | a-java-native/bazi.rs     | 18     | PASS    | astrostudycn/tests/goldens.rs:155   | 5/90        | — |
| ziwei         | A    | hc/kinds/a-java-native/ziwei.rs:ziwei@15          | a-java-native/ziwei.rs    | 21     | PASS    | astrostudycn/tests/goldens.rs:162   | 5/105       | — |
| liureng-gods  | A    | hc/kinds/a-java-native/liureng-gods.rs:legacy@286 | a-java-native/liureng-gods.rs | 24     | PASS    | horosa-contract/src/kinds/a-java-native/liureng-gods.rs:384 | 5/120       | — |
| nongli        | A    | hc/kinds/a-java-native/nongli.rs:nongli@11        | a-java-native/nongli.rs   | 24     | PASS    | horosa-contract/src/kinds/a-java-native/nongli.rs:30 | 5/120       | — |
| calendar      | A    | hc/kinds/a-java-native/calendar.rs:calendar@13    | a-java-native/calendar.rs | 24     | PASS    | horosa-contract/src/kinds/a-java-native/calendar.rs:64 | 5/120       | — |
| qimen         | B    | hc/kinds/b-vendor-python/qimen.rs:legacy@7        | b-vendor-python/qimen.rs  | 148    | PASS    | horosa-engine/tests/qimen_core_golden.rs:33 | 5/740       | — |
| taiyi         | B    | hc/kinds/b-vendor-python/taiyi.rs:legacy@15       | b-vendor-python/taiyi.rs  | 76     | PASS    | horosa-engine/tests/taiyi_oracle.rs:152 | 5/380       | — |
| jinkou        | B    | hc/kinds/b-vendor-python/jinkou.rs:legacy@51      | b-vendor-python/jinkou.rs | 39     | PASS    | horosa-contract/src/kinds/b-vendor-python/jinkou.rs:89 | 5/195       | — |
| wangji        | B    | hc/kinds/b-vendor-python/wangji.rs:wangji@1348    | b-vendor-python/wangji.rs | 18     | PASS    | horosa-contract/src/kinds/b-vendor-python/wangji.rs:1415 | 5/90        | — |
| wuzhao        | B    | hc/kinds/b-vendor-python/wuzhao.rs:legacy@58      | b-vendor-python/wuzhao.rs | 40     | PASS    | kinwuzhao/tests/stage_all.rs:8      | 5/200       | — |
| taixuan       | B    | hc/kinds/b-vendor-python/taixuan.rs:taixuan@390   | b-vendor-python/taixuan.rs | 29     | PASS    | horosa-contract/src/kinds/b-vendor-python/taixuan.rs:755 | 5/145       | — |
| jingjue       | B    | hc/kinds/b-vendor-python/jingjue.rs:jingjue@393   | b-vendor-python/jingjue.rs | 29     | PASS    | horosa-contract/src/kinds/b-vendor-python/jingjue.rs:475 | 5/145       | — |
| shenyishu     | B    | hc/kinds/b-vendor-python/shenyishu.rs:shenyishu@410 | b-vendor-python/shenyishu.rs | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/shenyishu.rs:789 | 5/120       | — |
| geomancy      | B    | hc/kinds/b-vendor-python/geomancy.rs:legacy@2140  | b-vendor-python/geomancy.rs | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/geomancy.rs:2552 | 5/120       | — |
| shaozi        | B    | hc/kinds/b-vendor-python/shaozi.rs:shaozi@271     | b-vendor-python/shaozi.rs | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/shaozi.rs:590 | 5/120       | — |
| tieban        | B    | hc/kinds/b-vendor-python/tieban.rs:legacy@543     | b-vendor-python/tieban.rs | 24     | PASS    | kintieban/src/lib.rs:893            | 4/96        | — |
| fendjing      | B    | hc/kinds/b-vendor-python/fendjing.rs:fendjing@77  | b-vendor-python/fendjing.rs | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/fendjing.rs:229 | 4/96        | — |
| beiji         | B    | hc/kinds/b-vendor-python/beiji.rs:beiji@223       | b-vendor-python/beiji.rs  | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/beiji.rs:626 | 5/120       | — |
| nanji         | B    | hc/kinds/b-vendor-python/nanji.rs:nanji@304       | b-vendor-python/nanji.rs  | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/nanji.rs:654 | 4/96        | — |
| chunzi        | B    | hc/kinds/b-vendor-python/chunzi.rs:pan@1119       | b-vendor-python/chunzi.rs | 24     | PASS    | horosa-contract/src/kinds/b-vendor-python/chunzi.rs:1485 | 5/120       | — |
| xianqin       | B    | hc/kinds/b-vendor-python/xianqin.rs:xianqin@649   | b-vendor-python/xianqin.rs | 21     | PASS    | horosa-contract/src/kinds/b-vendor-python/xianqin.rs:943 | 5/105       | — |
| qizhengkin    | B    | hc/kinds/b-vendor-python/qizhengkin.rs:legacy@537 | b-vendor-python/qizhengkin.rs | 21     | PASS    | horosa-contract/src/kinds/b-vendor-python/qizhengkin.rs:932 | 5/105       | — |
| astrology     | C    | hc/kinds/c-python-core/astrology.rs:astrology@36  | c-python-core/astrology.rs | 25     | PASS    | horosa-contract/src/kinds/c-python-core/astrology.rs:134 | 5/125       | — |
| synastry      | C    | hc/kinds/c-python-core/synastry.rs:synastry@25    | c-python-core/synastry.rs | 18     | PASS    | horosa-contract/src/kinds/c-python-core/synastry.rs:97 | 4/72        | — |
| composite     | C    | hc/kinds/c-python-core/composite.rs:composite@22  | c-python-core/composite.rs | 18     | PASS    | horosa-contract/src/kinds/c-python-core/composite.rs:72 | 4/72        | — |
| analysis      | C    | hc/kinds/c-python-core/analysis.rs:legacy@12      | c-python-core/analysis.rs | 31     | PASS    | horosa-contract/src/kinds/c-python-core/analysis.rs:21 | 5/155       | — |
| solarreturn   | C    | hc/kinds/c-python-core/solarreturn.rs:solarreturn@27 | c-python-core/solarreturn.rs | 22     | PASS    | horosa-contract/src/kinds/c-python-core/solarreturn.rs:34 | 4/88        | — |
| lunarreturn   | C    | hc/kinds/c-python-core/lunarreturn.rs:lunarreturn@8 | c-python-core/lunarreturn.rs | 22     | PASS    | horosa-contract/src/kinds/c-python-core/lunarreturn.rs:15 | 4/88        | — |
| harmonic      | C    | hc/kinds/c-python-core/harmonic.rs:harmonic@13    | c-python-core/harmonic.rs | 34     | PASS    | horosa-western/src/astro_original_derived_goldens.rs:195 | 4/136       | — |
| draconic      | C    | hc/kinds/c-python-core/draconic.rs:draconic@12    | c-python-core/draconic.rs | 25     | PASS    | horosa-western/src/astro_original_derived_goldens.rs:251 | 4/100       | — |
| relocation    | C    | hc/kinds/c-python-core/relocation.rs:relocation@9 | c-python-core/relocation.rs | 20     | PASS    | horosa-western/src/astro_original_derived_goldens.rs:357 | 5/100       | — |
| germany       | C    | hc/kinds/c-python-core/germany.rs:germany@200     | c-python-core/germany.rs  | 28     | PASS    | horosa-contract/src/kinds/c-python-core/germany.rs:397 | 4/112       | — |
| india         | C    | hc/kinds/c-python-core/india.rs:india_at@33       | c-python-core/india.rs    | 14     | PASS    | horosa-contract/src/kinds/c-python-core/india.rs:64 | 5/70        | — |
| secondary     | C    | hc/kinds/c-python-core/secondary.rs:legacy@55     | c-python-core/secondary.rs | 29     | PASS    | horosa-service/tests/predict_native_secondary_source.rs:37 | 5/145       | — |
| profection    | C    | hc/kinds/c-python-core/profection.rs:profection@22 | c-python-core/profection.rs | 28     | PASS    | horosa-contract/src/kinds/c-python-core/profection.rs:68 | 4/112       | — |
| solararc      | C    | hc/kinds/c-python-core/solararc.rs:solararc@9     | c-python-core/solararc.rs | 25     | PASS    | horosa-contract/src/kinds/c-python-core/solararc.rs:16 | 5/125       | — |
| planetaryarc  | C    | hc/kinds/c-python-core/planetaryarc.rs:planetaryarc@10 | c-python-core/planetaryarc.rs | 31     | PASS    | horosa-contract/src/kinds/c-python-core/planetaryarc.rs:28 | 4/124       | — |
| zodiacalrelease | C    | hc/kinds/c-python-core/zodiacalrelease.rs:zodiacalrelease@17 | c-python-core/zodiacalrelease.rs | 42     | PASS    | horosa-contract/src/kinds/c-python-core/zodiacalrelease.rs:80 | 4/168       | — |
| chart3d       | C    | hc/kinds/c-python-core/chart3d.rs:legacy@9        | c-python-core/chart3d.rs  | 32     | PASS    | horosa-western/src/chart3d_state.rs:350 | 5/160       | — |
| lingqijing    | D    | hc/kinds/d-frontend-js/lingqijing.rs:lingqijing@12 | d-frontend-js/lingqijing.rs | N/A    | BLOCKED | horosa-core-abi/tests/abi_goldens.rs:402 | 6/0         | 无金标 |

合计：kinds=40，金标 kind=39，金标例=1168，门禁 PASS=39，专属测试=40，kind 级断言行=182，例级断言行=5500。

## 2. 按类型小结

| type | bucket | 技法数 | 已拆分 | 有专属测试 | 金标例数 | kind 级断言 | 门禁可用 | 仍缺 |
|---|---|---|---|---|---|---|---|---|
| A | a-java-native | 5 | 5 | 5 | 111 | 25 | 5/5 | — |
| B | b-vendor-python | 17 | 17 | 17 | 613 | 82 | 17/17 | — |
| C | c-python-core | 17 | 17 | 17 | 444 | 75 | 17/17 | — |
| D | d-frontend-js | 1 | 1 | 1 | 0 | 6 | 0/1 | 无金标：lingqijing |

## 3. frozen 自检（7 条）

| 门 | 断言 | 结果 | 实测 |
|---|---|---|---|
| G1 | 40 kind 且类型分布 A5/B17/C17/D1 | PASS | kinds=40 types={"A":5,"B":17,"C":17,"D":1} |
| G2 | 40/40 在 calculate_legacy_at 定位到 文件:fn | PASS | located=40/40 |
| G3 | 金标 39 kind / 1168 例，与 SUMMARY、xtask GOLDEN_TOTAL 三方一致 | PASS | goldenKinds=39 cases=1168 summary=1168 catalog=39 |
| G4 | 单技法门禁：xtask 有 --kinds/--type；PASS=39，仅 lingqijing BLOCKED 且白名单登记 | PASS | pass=39 blocked=lingqijing |
| G5 | 专属测试 40/40（analysis / jinkou 已补，证据 file:line 实时复核） | PASS | pass=40 missing= |
| G6 | 结论断言：kind 级 39（182 行）+ lingqijing 6 行，例级 5500 行 / 1168 例 | PASS | kindRows=182 lingqijing=6 caseRows=5500 |
| G7 | D 类参考 sha 钉死 2 个 64-hex，且与 lingqi oracle 的 source*Sha256 一致 | PASS | pins=2 oracleMatch=true |

## 4. 下一步工单候选（按性价比排序，每条带验收命令）

1. **A/B/C 类拆分**（40/40 → 40/40）：按 `type-migration-plan.md:43-58` 建 `kinds/<bucket>/<kind>.rs`；验收 `node scripts/audit/technique-dod.mjs --check` 且主表「未拆分」缺口清零。
2. **D 类门禁修复**：`rust/server-rs/tests/bff_goldens.rs:188-199` 的过滤前置 assert 对无金标 kind 放行（或补 lingqijing 金标）；验收 `cargo xtask verify-goldens --type D` 不再 panic。
3. **analysis / jinkou 补专属测试**：这两个 kind 实测只有 bff_goldens 通用回放；补完后 G5 的 missing 应为空。
4. **断言面同步**：金标扩例后同步 `npm run -s check:conclusion`，保证 G6 的 5500/1168 不漂移。
5. **D 类 sha 对拍入门禁**：pin 已与 oracle 一致，建议把 G7 的对拍并入 CI（当前只在本脚本内）。

## 5. 复跑与产物

```
node scripts/audit/technique-dod.mjs           # 打印看板 + 写 .artifacts/technique-dod.json
node scripts/audit/technique-dod.mjs --write   # 另生成本文
node scripts/audit/technique-dod.mjs --check   # 7 门 + 文档一致性，不一致 exit 1
```

产物：`.artifacts/technique-dod.json`（schema `horosa.technique-dod/1`）、`docs/parity/2026-10-23-technique-dod-board.md`（本文）。
