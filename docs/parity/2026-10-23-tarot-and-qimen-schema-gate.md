# tarot 金标门禁与 qimen 多 schema 断言（task-40）

日期：2026-10-23
范围：`scripts/conclusion-assertions/`、`rust/server-rs/tests/`、`scripts/ci/m0.sh`、`rust/horosa-tarot/test-data/`（只读消费）
前置：`docs/parity/2026-10-23-conclusion-assertions-all-cases.md`（全 779 例结论断言首版，遗留 253→240 个 qimen 哨兵）

## 0. 结论

- qimen 的 240 个哨兵已归零：`spec.json:147` 的 `qimen` 条目从「一组路径」改为 `{selector, default, groups}`，按 `request.params.options.qimenMode` 分成 `default`(84 例) / `year`(24 例) / `golden`(24 例)，三组路径分别断言。全量 779 例的哨兵从 253 降到 **13**，qimen 贡献 **0**。
- 冻结件重录后：`scripts/conclusion-assertions/expected-all.json` = **216803 字节 / 9866 行 / sha256 `a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef`**，totals `kinds=39 cases=779 rows=3675 missing=13 non200=1`。
- tarot crate 内 oracle 现在有独立门禁：`rust/server-rs/tests/tarot_conclusions.rs` 用 crate 公开 API 回放 **429 例抽牌 + 290 例洗牌 + 29 例 legacy**，并钉参考 JS 源 sha256；`scripts/ci/m0.sh:67-75` 新增一步。实测 `3 passed ... finished in 0.34s`。
- 两条负例都实红并已记录：篡改 qimen golden 组冻结值 → `778/779`、失败点 `result.selected.局`；篡改 tarot draw 的 `cardId` → `2 passed; 1 failed`，panic 落在 `tarot_conclusions.rs:113`（`draws 与原始 oracle 不一致`，left cardId 2 / right 999）。
- 未改 `rust/server-rs/tests/goldens/**` 任何一个字节；未 `git add/commit`。

## 1. 背景：两类「断言不到」的缺口

### 1.1 qimen：同一个 kind 三种响应 schema

首版全用例断言给每个 kind 一条路径表，但 qimen 的响应结构随 `qimenMode` 变：

| 组 | 触发 `qimenMode` | 例数 | 顶层结构 |
| --- | --- | --- | --- |
| default | `hour` / `minute` / `overall` / 缺省 | 84 | 5 段，含 `selected.排盤方式/旬首/值符值使.值符星宮/值使門宮/節氣` |
| year | `year` | 24 | 4 段（起盘 / 金函玉镜 / 刻家奇门 / 年家），无 `selected.排盤方式` 等键 |
| golden | `golden` | 24 | 5 段（起盘 / 金函玉镜 / 刻家奇门 / 年家 / 九宫），`selected` 下是 `局/星/神/年家` |

用同一组 `selected.排盤方式…` 路径去解析 `year` 与 `golden` 例，48 例 × 5 路径全部落空 → 240 个哨兵。这不是引擎缺字段，而是断言口径没覆盖多 schema。

### 1.2 tarot：oracle 只在 crate 单测里

`horosa-tarot` 的 21 个 `test-data/*-original-oracle.json` 由 crate 自己的 `#[cfg(test)]` 消费；`m0.sh` 只跑 `cargo test --manifest-path rust/server-rs/Cargo.toml --test ...`（`scripts/ci/m0.sh:65,75`），永远编译不到 crate 的测试模块。后果：oracle 被替换、参考 JS 漂移、引擎语义回退，m0 都静默放过。`tarot_conclusions.rs:1-16` 的模块注释写的就是这条动机。

## 2. qimen：mode → 路径组

### 2.1 spec 形状

`scripts/conclusion-assertions/spec.json:147` 起，`qimen` 值为对象：

```json
{
  "selector": "request.params.options.qimenMode",
  "default": ["selected.排盤方式", "selected.旬首", "selected.值符值使.值符星宮", "selected.值符值使.值使門宮", "selected.節氣"],
  "groups": {
    "year":   ["selected.年家", "sections[1].rows[0].value", "sections[1].rows[1].value", "sections[2].rows[2].value", "sections[3].rows[0].value"],
    "golden": ["selected.局", "selected.星.坎", "selected.神.子", "selected.年家", "sections[1].rows[7].value"]
  }
}
```

其余 38 个 kind 仍是「字符串数组」，语义不变：`kindSpec()` 把数组归一成 `{selector:null, default:数组, groups:{}}`（`emit-expected-all.mjs:76`）。

### 2.2 选组与守卫

- 选组：`pickGroup()`（`emit-expected-all.mjs:89`）从金标 `request` 里按 selector 取字符串，命中 `groups` 键才算分组，否则落 `default`；不猜、不兜底成「全路径并集」。
- 守卫 1：每个声明的组至少要有 1 例命中，否则 `throw`（`emit-expected-all.mjs:165`）——防 selector 写错导致整组静默消失。
- 守卫 2：每条组路径在该组内至少解析成功 1 次，否则 `throw`（`emit-expected-all.mjs:167`）——防路径拼错后落成 24 个哨兵还看不出。
- 守卫 3：各组例数之和必须等于该 kind 总例数（`emit-expected-all.mjs:172`）。
- Rust 侧对称断言：分组计数逐键相等且和 == 例数（`conclusion_assertions.rs:646`、`:649`），每例用 `paths_for(group)` 取组路径（`:533`、`:587`）。

### 2.3 兼容旧脚本

`emit-expected.mjs`、`build.mjs`、`verify.mjs` 仍按「条目可能是数组或 `.default`」取值。实测重跑 `emit-expected.mjs` 后 `expected.json` 字节不变（`cmp` 无差异）；`verify.mjs` 输出 `PASS kinds=39 rows=188 mdLines=260 constants=20`，sha256 `24394470f0955b545d5ab910969b97c8c614df569c315178dfd115f0412f7aa6` 未变。

## 3. tarot：crate oracle 回放门禁

### 3.1 真值来源与钉子

| 常量 | 值 | 证据 |
| --- | --- | --- |
| `DRAW_ORACLE` | `rust/horosa-tarot/test-data/tarot-draw-original-oracle.json` | `tarot_conclusions.rs:23` |
| `SHUFFLE_ORACLE` | `rust/horosa-tarot/test-data/tarot-shuffle-original-oracle.json` | `tarot_conclusions.rs:24` |
| `DRAW_CASES` | 429 | `tarot_conclusions.rs:26` |
| `SHUFFLE_CASES` / `SHUFFLE_LEGACY` | 290 / 29 | `:27-28` |
| `SPREADS` / `CARDS` | 71 / 78 | `:29-30` |
| `SPREADS_SHA256` | `e25f7b64cae9ae1503553899e1010a91347a0e2ba2783558974fbb7052c66499` | `:33`（= oracle `originalSpreadsSha256`，参考 spreads.js） |
| `SHUFFLE_SHA256` | `a93c4a8a856ceba059f883e2f7b502971dcfcc37fe49d948a6ebbbdc64bd587f` | `:34`（= oracle `sourceSha256`，参考 `tarot\engine\shuffle.js`） |

来源文档：`docs/parity/2026-10-10-tarot-reading-core-source-golden.md:20-22`（spreads.js）、`docs/parity/2026-10-10-lingqi-tarot-source-golden.md:56`（shuffle.js）。

### 3.2 三个测试

| 测试 | 断言 | 位置 |
| --- | --- | --- |
| `tarot_draw_429_original_cases_match_crate_oracle` | oracle 两个 sha 钉子相等、例数 429；每例 `compute_tarot_spread_draw` 逐字段比 `draws`（position/cardId/isReversed）、spreadType/seed 回显；同参数二次调用相等；面积 71 牌阵 / 78 张牌 | `tarot_conclusions.rs:70` |
| `tarot_shuffle_290_and_legacy_29_match_crate_oracle` | `sourceFile` 与 `sourceSha256` 钉子、例数 290；整对象比 `{order,reversed}`；legacy 29 例只给 seed（缺省 78 张/反转开）；尺寸集合必须含 78 | `:139` |
| `tarot_oracle_override_must_exist` | 起子进程并设 `TAROT_ORACLE_OVERRIDE=/nonexistent-tarot-oracle-dir`，必须失败——防止门禁被改成「读不到就跳过」 | `:200` |

- 读盘：默认 `repo_root()/rust/horosa-tarot/test-data/`（`:37,53`）；env `TAROT_ORACLE_OVERRIDE` 指向目录时读同名文件（`:41-54`），只用于负例演练，且缺文件直接 `assert!` 失败。
- API：`horosa_tarot::tarot_draw_engine::compute_tarot_spread_draw(&Value)`（需 `seed`/`spreadType`，可带 `size`/`usesReversals`/`pReversed`）与 `horosa_tarot::tarot_shuffle_engine::compute_tarot_shuffle(&Value)`（`seed` + 可选 `size`/`usesReversals`/`pReversed`）。
- 依赖：`rust/server-rs/Cargo.toml:13-15` 新增 dev-dependency `horosa-tarot = { path = "../horosa-tarot" }`；`Cargo.lock` 随之变化。该文件不在 task-40 的 writeScopes 内，属必要偏离（否则测试无法引用 crate）。

## 4. 验证命令与实测输出

### 4.1 正向

```bash
node scripts/conclusion-assertions/emit-expected-all.mjs --check
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions
```

真实尾部：

```text
totals kinds=39 cases=779 rows=3675 missing=13 non200=1 bytes=216803 sha256=a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef
expected-all.json 与金标/spec 一致

test result: ok. 5 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 176.65s

test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.34s

# m0 的上游步骤（verify-goldens 会跑 bff_goldens + 负例探针）
cargo xtask verify-goldens
# → test result: ok. 3 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 198.39s
# → verify-goldens: 779/779
# → verify-goldens: all 39 kinds migrated
```

artifacts 报告（`.artifacts/conclusion-assertions-all-report.json`）里 qimen 一行：`{"cases":132,"passed":132,"missing":0,"groups":{"default":84,"golden":24,"year":24}}`。

### 4.2 负例 1：qimen 分组路径真的被执行

把 `expected-all.json` 中 `qimen/b01-golden-chaibu-转盘` 的 `values[0]`（`result.selected.局`）改成 `__CORRUPTED__` 后单跑全用例测试：

```text
all-cases: 778/779 例通过，3675 个字段，13 个哨兵
kind=qimen case=b01-golden-chaibu-转盘 :: result.selected.局
    期望: "__CORRUPTED__"
    实际: "陽遁丙寅日"
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 4 filtered out; finished in 179.45s
```

随后用备份还原并 `emit --check` 复验一致。注意失败点是 `golden` 组的 `selected.局`，不是旧版 bazi 首例路径——证明分组选择生效。

### 4.3 负例 2：tarot oracle 篡改会红

把 draw oracle 复制到仓库内 `.artifacts/tarot-tampered/`（`.gitignore:34` 已忽略），改 `cases[0].expected[0].cardId` 为 `999`，用 **Windows 绝对路径** 传 env 再跑：

```bash
mkdir -p .artifacts/tarot-tampered
cp rust/horosa-tarot/test-data/tarot-{draw,shuffle}-original-oracle.json .artifacts/tarot-tampered/
# 把 .artifacts/tarot-tampered/tarot-draw-original-oracle.json 的 cases[0].expected[0].cardId 改成 999
export TAROT_ORACLE_OVERRIDE="$(cygpath -w "$PWD/.artifacts/tarot-tampered")"
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions
```

真实尾部：

```text
test tarot_oracle_override_must_exist ... ok
test tarot_shuffle_290_and_legacy_29_match_crate_oracle ... ok
test tarot_draw_429_original_cases_match_crate_oracle ... FAILED

thread 'tarot_draw_429_original_cases_match_crate_oracle' panicked at rust\server-rs\tests\tarot_conclusions.rs:113:9:
assertion `left == right` failed: spread=single seed=: draws 与原始 oracle 不一致
  left:  Array [... "cardId": Number(2), ...]
  right: Array [... "cardId": Number(999), ...]
test result: FAILED. 2 passed; 1 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.07s
```

**踩坑（重要）**：Git Bash 的 `/tmp/x` 只对 MSYS 程序有效，`node`/`cargo` 是原生 Windows 程序——`node` 会把 `/tmp/x` 解析成 `C:\tmp\x`，`cp` 却写到 `%TEMP%\x`。第一次做这个负例时篡改的是一份 node 自己新建的文件，cargo 读的仍是 `cp` 复制的那份，于是测试「假通过」。所以 override 目录必须放在同一命名空间（仓库内 `.artifacts/`）并传 `cygpath -w` 结果。

## 5. m0 影响与时长

`scripts/ci/m0.sh` 现在是（顺序）：

| 行号 | 步骤 | 实测 |
| --- | --- | --- |
| `:49-65` | conclusion assertions（188 行 + 全 779 例两层，一个测试二进制） | 176.65s |
| `:67-75` | tarot oracle gate（429 抽牌 + 290 洗牌 + 29 legacy + override 子进程） | 0.34s |

注释同步写进了 `:54-58`（13 个哨兵、qimen 三组 84/24/24、约 180s）与 `:67-74`（为什么需要独立门禁、负例怎么跑）。tarot 步骤几乎不增加时长（实测 0.30-0.35s，打印 `tarot-draw: 429/429 例通过，3182 次抽牌，71 种牌阵，78 张牌`、`tarot-shuffle: 290/290 例 + 29 legacy 通过，17400 次洗牌，尺寸集合 {1, 22, 36, 54, 78, 97}`）；conclusion 步骤仍是 m0 最慢的一段（约 3 分钟，主要由逐例真实执行引擎造成）。

## 6. 风险与遗留

1. **tarot 只门禁了 2/21 个 oracle**：draw 与 shuffle 覆盖了「抽牌结果」「洗牌顺序」两个核心面；其余 19 个（牌义、牌阵定义、解读文案等）仍只在 crate 单测内消费，m0 看不到。要全量覆盖需按同一模式逐文件加测试，工作量与新增 21 个测试相当。
2. **tarot 默认路径依赖 crate 目录**：oracle 在 `rust/horosa-tarot/test-data/`（`tarot_conclusions.rs:23-24,37`），若 crate 改目录名，门禁与 crate 测试会同时红——这是期望行为，但搬运文件时要同步改常量。
3. **`EMIT` 的分组是声明式**：spec 里没写 `groups` 的 kind 永远只解析 `default`；新增第三种 qimen schema 而忘记加组时会落回默认并产生哨兵，面积断言（`ALL_MISSING_VALUES=13`）会红，但报错信息不如显式组直白。
4. **`expected-all.json` 216KB 进 git**：qimen 任一 mode 的字段变动都会产生大 diff；评审时优先看 `totals` 与 `groupCounts` 的变化，再看具体 kind。
5. **`server-rs/Cargo.toml` 偏离 writeScopes**：新增 `horosa-tarot` dev-dependency（`:15-17`），`Cargo.lock` 被 `cargo test` 自动改写；除此之外未动 `goldens/**`。
6. **conclusion 测试总时长约 3 分钟**：与首版一致；若 CI 拆分，可把「全 779 例」做成夜间任务、m0 只跑 188 行层（需拆测试文件，本次未拆以免影响「一条命令可复现」）。
7. **Windows 默认 %TEMP% 下链接器偶发 LNK1104**：本次 `cargo xtask verify-goldens` 前两次在默认 `%TEMP%` 上因 `LNK1104: 无法打开文件 ...\lnk{...}.tmp` 失败（符号/杀软占用临时文件所致，与金标无关）；把 `TMP`/`TEMP` 指到仓库内隔离目录后 `verify-goldens: 779/779`、`3 passed ... finished in 198.39s`。CI 与本地排障时注意这一环境噪声，别误判成金标漂移。

## 7. 复现清单

```bash
# 1) 冻结件（金标或 spec 改动后）
node scripts/conclusion-assertions/emit-expected-all.mjs --write
node scripts/conclusion-assertions/emit-expected.mjs      # 188 行层，字节应不变
# 2) 校验
node scripts/conclusion-assertions/emit-expected-all.mjs --check
node scripts/conclusion-assertions/verify.mjs
# 3) 门禁
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions
# 4) tarot 负例（应失败；Windows 下 override 必须用 cygpath -w 的绝对路径）
mkdir -p .artifacts/tarot-tampered
cp rust/horosa-tarot/test-data/tarot-{draw,shuffle}-original-oracle.json .artifacts/tarot-tampered/
# 篡改 .artifacts/tarot-tampered/tarot-draw-original-oracle.json 的 cases[].expected[].cardId 后：
export TAROT_ORACLE_OVERRIDE="$(cygpath -w "$PWD/.artifacts/tarot-tampered")"
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test tarot_conclusions
```
