# 结论级断言 Rust 硬门禁（188 条）

日期：2026-10-23
范围：`rust/server-rs/tests/conclusion_assertions.rs`、`scripts/conclusion-assertions/{emit-expected.mjs,expected.json}`、本文件
前置：`docs/parity/2026-10-22-conclusion-assertions.md`（188 条断言的生成口径与展示表）、`docs/parity/2026-10-22-golden-coverage-audit.md`（40 kinds / 端点覆盖）

## 0. 结论

- 188 条结论字段（182 条 kind 级 + 6 条 `lingqijing` 参考 oracle）已从「JS 脚本自查」升级为 **cargo test 硬门禁**：`cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions` 4 个测试、15.25s 内跑完，全绿。
- 期望值不是测试时从金标现取（否则等于自己比自己）：`node scripts/conclusion-assertions/emit-expected.mjs` 把当前结论**冻结**成入库夹具 `scripts/conclusion-assertions/expected.json`（39 kinds / 182 行 / 46186 bytes / sha256 `24394470f0955b545d5ab910969b97c8c614df569c315178dfd115f0412f7aa6`）。重录金标或改 `spec.json` 后必须重跑该脚本并 review diff，否则测试变红——这是刻意设计。
- 除逐条等值外还验证**跨 case 反例种数**（`distinctAcrossCases`）与「常量」标记（`constantAcrossCases`），所以「首例不变、其他 case 结论漂移」同样会红。
- 端点级样本 8 条（`/qimen/pan`、`/taiyi/pan`、`/jinkou/pan`、`/taixuan/pan`、`/jingjue/pan`、`/beiji/pan`、`/nanji/pan`、`/geomancy/reading`），每条钉死「CATALOG path → 某个 kind 的某条 golden case → 该 case 的结论字段值」；8 条样本全部取自与首例结论不同的 case。
- 面积断言：冻结件的 kind 集合 ∪ `EXPECTED_WITHOUT_GOLDEN`（`lingqijing`）== `horosa_contract::catalog()` 的 40 条，双向且不相交；`spec.json` 与冻结件的路径列表逐 kind 顺序一致。新增 kind/漏 kind 都会红。

## 1. 文件与职责

| 文件 | 行数 | 职责 |
| --- | --- | --- |
| `scripts/conclusion-assertions/spec.json` | 262 | 人工维护的 `kind -> [字段路径]` 清单（39 kinds / 182 路径），**没有期望值**，是「该断言什么」的唯一声明 |
| `scripts/conclusion-assertions/emit-expected.mjs` | 139 | 从金标 + oracle 抽取精确期望值与跨 case 统计，写 `expected.json`；端点级样本表 `ENDPOINTS` 定义在 :30-39 |
| `scripts/conclusion-assertions/expected.json` | 1662 | 入库冻结夹具：`kinds[39]`、`lingqijing.assertions[6]`、`endpoints[8]`（含 `goldenFile`/`caseId`/`distinctAcrossCases`/`constantAcrossCases`） |
| `rust/server-rs/tests/conclusion_assertions.rs` | 441 | 4 个测试：面积对账、182 条 kind 级、6 条 lingqijing、8 条端点级 |
| `scripts/conclusion-assertions/{build.mjs,verify.mjs}` | 173 / 111 | 旧链路（生成 `docs/parity/2026-10-22-conclusion-assertions.md` + `.artifacts/conclusion-assertions.json`）；本任务不改它们，Rust 侧从 `expected.json` 取真值 |
| `rust/server-rs/tests/bff_goldens.rs` | 225 | 逐 kind 跑引擎比金标的更强门禁；本任务的 188 条是「结论字段子集」的冻结，两者互补不重复 |

## 2. 188 条如何映射到 Rust 测试

### 2.1 真值三段式

1. `spec.json`：`{ "bazi": ["result.bazi.fourColumns.year.ganzi", ...], ... }`，路径前缀 `result.` 表示「金标 `case.response.result` 之下」。
2. `emit-expected.mjs:63-86`：对每个 kind 读 `rust/server-rs/tests/goldens/<kind>.json.gz`，取 `cases[0].response.result` 按路径解析出 `value`；再遍历全部 cases 用 `JSON.stringify` 去重，记 `distinctAcrossCases` 与 `constantAcrossCases = cases>=8 && distinct==1`（与 `build.mjs:65-77` 同口径）。
3. `expected.json`：`kinds[*].assertions[*] = {path, value, distinctAcrossCases, constantAcrossCases}`；`lingqijing.assertions[6]` 取自 `web/src-tauri/test-data/lingqi-original-oracle.json`（路径前缀 `oracle.`，列表见 `emit-expected.mjs:87-95`，与 `build.mjs:18-25` 逐条相同）。

### 2.2 四个测试

| 测试（`conclusion_assertions.rs`） | 行 | 断言内容 |
| --- | --- | --- |
| `frozen_expectations_cover_catalog_without_golden_whitelist` | :180 | CATALOG==40、kind 集合 ∪ 白名单双向相等、spec 与冻结件逐 kind 路径顺序一致、182+6==188、端点样本 ≥8 且 kind 不重复、契约 path 与端点一致 |
| `golden_conclusions_match_frozen_values` | :293 | 39 个金标逐 kind：首例 id 一致、182 条路径逐条 `value_eq`、跨全部 cases 重算 `distinct`/`constant` 并与冻结值比 |
| `lingqijing_conclusions_match_reference_oracle` | :365 | 6 条 oracle 断言逐条 `value_eq`（oracle 全文为根，路径去 `oracle.` 前缀） |
| `endpoint_samples_pin_kind_level_only_goldens` | :390 | 8 条样本：`find_module(kind).path == endpoint`、case 存在且 `status==200`、`request.kind == kind`、结论字段逐条 `value_eq` |

### 2.3 相等语义（与 `bff_goldens.rs` 对齐）

- `value_eq`（`conclusion_assertions.rs:101`）：对象键集合与值全等、数组长度与元素全等、字符串逐字、数字按 f64 比（`number()` 在 :67，兼容 `arbitrary_precision` 下 `1` 与 `1.0`、`-0.0` 与 `0.0` 视为同值），其余（bool/null）直接相等。对应 `bff_goldens.rs:56-59,61-103` 的 `number`/`diff`。
- 跨 case 统计用 `canon()`（:118）：数字归一成 f64 Debug 且 `0.0` 吸收 `-0.0`、对象键排序后再比较，避免 serde 与 JS 的序列化差异造成假红。
- 失败信息固定格式（`record_failure` :147）：
  ```
  kind 级结论断言 失败 1 条（最多打印 20）:
  kind=bazi case=b01 :: result.bazi.fourColumns.year.ganzi
      期望: "__CORRUPTED__"
      实际: "己巳"
  ```
  即 kind / case / 路径 / 期望 / 实际 五要素齐全。

## 3. 覆盖边界（明确「测到了什么、没测什么」）

- **是结论冻结，不是输出全等**：只校验 188 个字段（约 39 kinds × 4-5 条），不校验响应里其他键；全量输出等值仍由 `bff_goldens.rs`（779 例）承担。
- **kind 级只取 `cases[0]` 的值**，但用 `distinctAcrossCases`/`constantAcrossCases` 覆盖「其余 case 的结论分布」；不是逐 case 深比（逐 case 全比是 `bff_goldens` 的职责）。
- **端点级样本证明的是「契约 path ↔ 金标 case ↔ 结论值」三者绑定**，不证明 HTTP 路由/请求编码：路由由 `rust/horosa-service/src/lib.rs` 的 handler 测试与 `cargo xtask verify-goldens` 覆盖。
- **不覆盖负例/错误码**：负例矩阵在 `bff_goldens.rs`（`negative_probes_reject_unknown_kinds_and_bad_params`，40 kind×3 探针）。
- **不覆盖 `lingqijing` 的其他字段**：只有 6 条（计数/卦名/爻辞/三才/时间种子），完整对拍在 `rust/horosa-qimen/src/lingqi_engine.rs:211-280` 的 8 个测试与 `scripts/parity/lingqi-ref.mjs`（oracle 10 个顶层键）。
- **`tarot` 不在 CATALOG**：其源码级金标在 `rust/horosa-tarot/test-data/`（21 个 oracle），不属本门禁。

## 4. 端点级样本（8 条，来自哪个 golden 的哪条 case）

18 个技法 kind 原本只有 `/api/v1/charts/calculate` 的 kind 级金标、没有任何端点级对照（`docs/parity/2026-10-22-golden-coverage-audit.md` §4 末段）。本门禁先补 8 个结论字段丰富的 kind：

| 端点（= CATALOG path） | kind | 取自 golden / case | 该 kind 金标例数 | 断言数 | 钉住的结论字段 |
| --- | --- | --- | --- | --- | --- |
| `/qimen/pan` | qimen | `qimen.json.gz` / `b03-overall-wurun-飞盘` | 132 | 3 | `selected.排盤方式`、`selected.值符值使.值使門宮`、`selected.節氣` |
| `/taiyi/pan` | taiyi | `taiyi.json.gz` / `b02-s5-t3` | 60 | 3 | `taiyiPalace`、`raw.太乙落宮`、`raw.主算[0]` |
| `/jinkou/pan` | jinkou | `jinkou.json.gz` / `b02-yjzs` | 27 | 4 | `difen`、`yuejiang`、`yongYao.label`、`rows[0].content` |
| `/taixuan/pan` | taixuan | `taixuan.json.gz` / `b01-s2147483647` | 17 | 3 | `taixuan.guaNumber`、`taixuan.gua.text`、`ganzhi.year` |
| `/jingjue/pan` | jingjue | `jingjue.json.gz` / `b01-s123456789` | 17 | 3 | `jingjue.method`、`jingjue.key`、`jingjue.gua` |
| `/beiji/pan` | beiji | `beiji.json.gz` / `b12` | 12 | 4 | `beiji.yearStem`、`beiji.keValue`、`beiji.queries[0].palaceName`、`beiji.verseCount` |
| `/nanji/pan` | nanji | `nanji.json.gz` / `b12` | 12 | 3 | `nanji.mode`、`nanji.palaceSection`、`nanji.palaceEntries[0].verse` |
| `/geomancy/reading` | geomancy | `geomancy.json.gz` / `b02-q` | 18 | 3 | `reading.ascendantFigure.nameZh`、`reading.judge.nameZh`、`figures[0].nameZh` |

- case 选择规则（`emit-expected.mjs:30-39`）：优先取**结论与 `cases[0]` 不同**的 case，实测 8/8 满足（脚本输出 `endpoint cases differing from first case: 8/8`），避免样本退化成首例复制。
- 未补的 10 个技法 kind：`wangji`/`wuzhao`/`shenyishu`/`shaozi`/`tieban`/`fendjing`/`chunzi`/`xianqin`/`qizhengkin`/`lingqijing`（前 9 个有金标可直接按同模板扩；`lingqijing` 无 BFF 金标，走 oracle 第 3 个测试）。

## 5. 为什么 5 个「字段稀薄」kind 没有端点级样本

`liureng-gods` / `profection` / `solararc` / `synastry` / `zodiacalrelease` 在 kind 级**仍然有断言**（5/4/4/4/4 条，见 `spec.json` 与 `expected.json`），但**不加端点级样本**，原因是它们的 `result` 里没有该技法专属的结论字段，端点级样本只会重复校验通用盘面包装：

- `liureng-gods`：`spec.json` 取的是 `liureng.nongli.dayGanZi`、`liureng.xun.旬首/旬空`、`liureng.gods.禄勋`、四柱日干支——全是四柱/旬空/神煞旁证，响应里 `keCuang=null`，没有三传四课（`build.mjs:13` 的 partial 说明）。端点 `/liureng/gods` 唯一能钉的结论就是这些旁证，样本价值低。
- `profection`：`result` 键只有 `date/chart/lots`，无「年主星 / 年宫」显式字段（`build.mjs:15`），年主须前端推算；端点样本只能钉 `chart.objects[0].lon`，与 `astrology` 样本无差别。
- `solararc`：`result` 键只有 `date/chart/natalChart/lots`，无弧值（`build.mjs:14`），弧数要由两盘位置差反推。
- `synastry`：`result` 只有 `inner`/`outer` 两张本命盘，无跨盘相位/合盘评分（`build.mjs:12`），端点 `/modern/relative` 与 `composite` 共用，钉结论等于钉两张盘的 `objects[0]`。
- `zodiacalrelease`：`result` 只有三级 `zr[].sign/level/date/days + sublevel`（`build.mjs:16`），是时间线不是断语；且它已有 28 例 kind 级金标覆盖首段/子段，再加端点样本重复度高。

结论：这 5 个 kind 的「部分对齐」是**响应结构缺字段**，不是断言缺失；要提升只能先扩 `result`（改契约/引擎），不是加测试能解决的。文档口径与 `build.mjs:11-17` 的 `LEVEL` 注记一致。

## 6. 维护流程（重录金标 / 改 spec 之后）

```bash
# 1) 重录或更新金标后，重新冻结期望值（会改写 expected.json，需 review diff）
node scripts/conclusion-assertions/emit-expected.mjs
# 2) Rust 硬门禁
export PATH="$HOME/.cargo/bin:$PATH"
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
# 3) 旧 JS 链路自查（文档/机读件口径，仍保留）
node scripts/conclusion-assertions/verify.mjs
# 4) 全量金标门禁
cargo xtask verify-goldens
```

- 改 `spec.json`（增删路径）也必须重跑 `emit-expected.mjs`：测试会断言「spec 路径列表 == 冻结件路径列表（顺序一致）」。
- 新增 CATALOG kind：要么补 `spec.json`+金标+重跑脚本，要么加进 `conclusion_assertions.rs:26` 的 `EXPECTED_WITHOUT_GOLDEN`（并写清真值来源），否则面积断言红。

## 7. 验证实测（2026-10-23）

```text
$ node scripts/conclusion-assertions/emit-expected.mjs
expected.json: kinds 39 / rows 182 + lingqi 6 = 188 / endpoints 8
endpoint cases differing from first case: 8/8
bytes 46186 sha256 24394470f0955b545d5ab910969b97c8c614df569c315178dfd115f0412f7aa6

$ cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
running 4 tests
test frozen_expectations_cover_catalog_without_golden_whitelist ... ok
test golden_conclusions_match_frozen_values ... ok
test lingqijing_conclusions_match_reference_oracle ... ok
test endpoint_samples_pin_kind_level_only_goldens ... ok
test result: ok. 4 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 15.25s
```

**故意改坏一条期望值 → 红（已还原）**：把 `expected.json` 里 `bazi` 首条 `result.bazi.fourColumns.year.ganzi` 从 `"己巳"` 改成 `"__CORRUPTED__"` 后：

```text
test golden_conclusions_match_frozen_values ... FAILED
kind 级结论断言 失败 1 条（最多打印 20）:
kind=bazi case=b01 :: result.bazi.fourColumns.year.ganzi
    期望: "__CORRUPTED__"
    实际: "己巳"
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 3 filtered out; finished in 15.79s
```

还原方式：重跑 `emit-expected.mjs`，sha256 回到 `2439447…`。

```text
$ cargo xtask verify-goldens
test result: ok. 3 passed; 0 failed  # bff_goldens 288.09s
verify-goldens: 779/779
verify-goldens: all 39 kinds migrated
```

## 8. 遗留与风险

1. **`expected.json` 是快照**：金标重录后忘记重跑 `emit-expected.mjs` 会红，报错信息已提示命令；但这要求改金标的人知道该流程（§6）。
2. **端点级只补 8/18**：剩余 9 个有金标的技法 kind 可按 `ENDPOINTS` 同模板扩（`emit-expected.mjs:30`），扩完重跑脚本即可；`lingqijing` 无 BFF 金标只能走 oracle。
3. **kind 级仅比 `cases[0]` 的值**，其余 case 只比结论「分布」（distinct/constant）；逐 case 深比仍看 `bff_goldens`（779 例，约 288-314s，CI 需缓存）。
4. **`tarot`/`lingqijing` 完整结论不在本门禁**：`tarot` 不在 CATALOG（源码级 oracle 在 crate 内），`lingqijing` 只 6 条（完整对拍在 `lingqi_engine.rs` 测试）。
5. `scripts/conclusion-assertions/verify.mjs` 仍校验旧 MD/机读件口径，与 Rust 门禁是两套；本次未合并（避免动已 review 的 2026-10-22 文档），后续若要单一真值源可直接读 `expected.json`。
