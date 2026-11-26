# 全用例结论断言：779 例 / 3675 字段（qimen 双 schema 已分组）

日期：2026-10-23
范围：`scripts/conclusion-assertions/{emit-expected-all.mjs,expected-all.json}`、`rust/server-rs/tests/conclusion_assertions.rs`、`scripts/ci/m0.sh`、本文件
前置：`docs/parity/2026-10-23-conclusion-assertions-rust.md`（188 条「首例 + 跨例分布」门禁）、`docs/parity/2026-10-22-conclusion-assertions.md`（字段路径来源与 5 个稀薄 kind）

## 0. 结论

- 结论断言已从「每 kind 只比 `cases[0]`」扩到**全部 779 个金标用例**：新增冻结件 `scripts/conclusion-assertions/expected-all.json`（39 kind / 779 例 / 3675 字段 / 13 哨兵 / 1 非 200 例），`216803` bytes、sha256 `a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef`，远低于 3MB 目标。
- `qimen` 的 240 个历史哨兵已消掉：spec.json 引入「按 `request.params.options.qimenMode` 的路径组」（`year`→年家、`golden`→九宫金函玉镜，其余 mode 回落 default），`qimen` 132 例逐例分组断言，missing 240 → 0（`groupCounts={default:84,year:24,golden:24}`）。
- 新增测试 `all_golden_cases_match_frozen_conclusions`（`rust/server-rs/tests/conclusion_assertions.rs:462`）逐例调用 `horosa_server::calculate_at(&request, (2026,10,19))` 真实执行引擎，再按 spec.json 路径逐字段比较。实测 **779/779 例通过、3675 字段、13 哨兵**，单测约 176s；与旧 4 个测试同二进制共 **5 passed / 176.65s**。
- 非 200 例也进门禁：`secondary/b01-tloc` 断言 `status=400` 且 `code=INVALID_INPUT`（不再因「无 result」被跳过）。
- 缺失字段不静默：统一哨兵 `@@MISSING@@`，13 个字段-例组合全部计数并断言总数；emit 侧还会拒绝「真实值恰好等于哨兵」的碰撞。
- 负例演示（qimen 分组路径）：把 `qimen/b01-golden-chaibu-转盘` 的 `values[0]`（`result.selected.局`）冻结值改成 `__CORRUPTED__` → `778/779`、打印 `kind=qimen case=b01-golden-chaibu-转盘 :: result.selected.局`；重跑 emit 后 sha256 回到 `a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef`。
- m0.sh 的 conclusion_assertions 步骤仍是同一条命令（同一个 test binary），注释同步了两级计数。

## 1. 口径

### 1.1 为什么新增文件而不是改 `expected.json`

`expected.json`（1662 行 / 46186 B）被旧 4 个测试消费，承载 188 条「首例 + 跨例分布」断言；把 779 例塞进同一文件会让旧门禁的「188 行」面积断言失效、也让 review 的 diff 无法阅读。因此保持旧文件不动（task 要求旧测试不删），新增：

| 文件 | 生成器 | 内容 | 消费者 |
| --- | --- | --- | --- |
| `expected.json` | `emit-expected.mjs` | 每 kind 首例值 + 跨例 distinct/constant | `golden_conclusions_match_frozen_values` 等 4 个旧测试 |
| `expected-all.json` | `emit-expected-all.mjs` | 每 kind 全部用例的字段值序列（按 id 排序） | `all_golden_cases_match_frozen_conclusions` |

### 1.2 冻结内容与排序

- 每 kind：`paths`（spec.json 给的 `result.*` 路径，顺序即 spec 顺序）、`cases`（**按 case.id 字典序**，供「有序指纹序列 + 逐例 id 对照」逐位比对）。
- 每个 case：`{id, status, values[]}`；非 200 例额外带 `code`，且 `values` 全为哨兵（语义上「无 result 可断言」）。
- 多 schema kind（当前仅 `qimen`）：spec 条目改为 `{selector, default, groups}`。`selector="request.params.options.qimenMode"`，`groups` 含 `year`/`golden` 两组路径；selector 取不到或值不在 groups 内时回落 `default`。冻结件该 kind 额外带 `selector`/`groups`/`groupCounts`，每个 case 带 `group`（回落组记字符串 `"default"`），且 `groupCounts` 之和必须 == 例数。
- 哨兵：路径解析失败（键不存在 / 数组越界）一律 `"@@MISSING@@`"，按 kind 汇总成 `missing` 计数；emit 若发现真实值 == 哨兵字符串会直接抛错，避免歧义。
- 单例 200 但某路径确实为 JSON `null` 时冻结 `null`（不是哨兵）：`null` 是「字段存在且值为空」，哨兵是「字段不存在」。

### 1.3 相等语义

沿用 `bff_goldens.rs:56-103`：对象键集合相同、数组长度与元素相同、字符串逐字节、数字按 f64 相等（`-0.0 == 0.0`、`1 == 1.0` 视为同值，属 JSON 序列化差异）。测试里的 `value_eq` 在 `conclusion_assertions.rs:101`，与旧门禁同一实现。

### 1.4 测试实际断言的东西

1. 冻结件 totals 自检：kinds=39、cases=779、rows=3675、missingValues=13、non200Cases=1、sentinel 口径一致。
2. 每 kind：金标 `cases`（按 id 排序后）与冻结件 id 序列**逐位一致**；每例 `request.kind` == 金标 kind。
3. 每例：`status` 相等；200 例逐路径 `value_eq`；非 200 例 `response.code` 相等。
4. 多 schema kind：逐例校验 `group` 合法（`year`/`golden` 或回落 `default`）、按该组路径比对、并断言实际分组例数 == 冻结件 `groupCounts`、分组和 == 例数。
5. 计数闭合：实际检查 779 例、3675 字段、13 哨兵，任何漂移都红。
6. 落盘 `.artifacts/conclusion-assertions-all-report.json`（每 kind cases/passed/missing，qimen 额外带 groups）。

## 2. 产物规模（脚本可复现）

```bash
node scripts/conclusion-assertions/emit-expected-all.mjs          # 写 expected-all.json
node scripts/conclusion-assertions/emit-expected-all.mjs --check  # 只校验，漂移 exit 1
```

```text
totals kinds=39 cases=779 rows=3675 missing=13 non200=1 bytes=216803 sha256=a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef
```

- 体量：`216803` B（约 211.7 KB），目标 <3MB 达成；39 kind 中 26 个 5 路径、13 个 4 路径（spec.json 共 182 条 default 路径；qimen 另带 2 组共 10 条分组路径）。
- 行数：pretty-print 后单文件 9866 行；逐例 id 可选、逐字段值可 review，diff 语义清楚。
- `--check` 已实测：`expected-all.json 与金标/spec 一致`（exit 0）。

## 3. 覆盖矩阵（39 kind × 例数 × 路径 × 哨兵）

| kind | cases | paths | missing | 备注 |
| --- | --- | --- | --- | --- |
| analysis | 19 | 5 | 0 | — |
| astrology | 19 | 5 | 0 | — |
| bazi | 8 | 5 | 0 | — |
| beiji | 12 | 5 | 0 | — |
| calendar | 12 | 5 | 0 | — |
| chart3d | 24 | 5 | 0 | — |
| chunzi | 12 | 5 | 0 | — |
| composite | 12 | 4 | 0 | — |
| draconic | 19 | 4 | 6 | b02/b05/b07/b10/b11/b12 无 conjunctions[0].orb |
| fendjing | 12 | 4 | 0 | — |
| geomancy | 18 | 5 | 0 | — |
| germany | 19 | 4 | 0 | — |
| harmonic | 24 | 4 | 0 | — |
| india | 8 | 5 | 0 | — |
| jingjue | 17 | 5 | 0 | — |
| jinkou | 27 | 5 | 0 | — |
| liureng-gods | 12 | 5 | 0 | — |
| lunarreturn | 16 | 4 | 0 | — |
| nanji | 12 | 4 | 0 | — |
| nongli | 12 | 5 | 0 | — |
| planetaryarc | 22 | 4 | 0 | — |
| profection | 16 | 4 | 0 | — |
| qimen | 132 | 5/组 | 0 | 按 `qimenMode` 分 3 组：`default` 84（时家/刻家/综合）/ `year` 24（selected=年家）/ `golden` 24（selected=局/鶴神/星/門/神/年家）；分组路径见 spec.json |
| qizhengkin | 12 | 5 | 0 | — |
| relocation | 14 | 5 | 0 | — |
| secondary | 16 | 5 | 5 | 唯一非 200 例 b01-tloc（5 路径全哨兵） |
| shaozi | 12 | 5 | 0 | — |
| shenyishu | 12 | 5 | 0 | — |
| solararc | 16 | 5 | 0 | — |
| solarreturn | 16 | 4 | 0 | — |
| synastry | 12 | 4 | 0 | — |
| taixuan | 17 | 5 | 0 | — |
| taiyi | 60 | 5 | 0 | — |
| tieban | 12 | 4 | 0 | — |
| wangji | 12 | 5 | 0 | — |
| wuzhao | 32 | 5 | 0 | — |
| xianqin | 12 | 5 | 0 | — |
| ziwei | 12 | 5 | 0 | — |
| zodiacalrelease | 28 | 4 | 2 | b02-l0 的 zr[0] 无 sublevel，zr[0].sublevel[0].sign/days 不可解析 |
| **合计** | **779** | **182（default 路径种类）** | **13** | **3675 字段-例** |

- 例数分布 8–132：`bazi`/`india` 各 8 例最薄；`qimen` 132 例最厚（mode：时家 36 / 年家 24 / 刻家 24 / golden 24 / 综合 24，叠加 3 个生日 × 4 种起局法 × 转盘/飞盘），`taiyi` 60、`wuzhao` 32、`zodiacalrelease` 28、`jinkou` 27。
- 每例路径数由 spec.json 的「该例所属组」决定（qimen 三组各 5 条，其余 kind 4/5 条），因此 3675 = Σ cases × paths；这比旧门禁的 182 条「首例断言」覆盖扩大 20 倍。
- qimen 分组面积断言随测试执行：`default=84`、`year=24`、`golden=24`，与冻结件 `groupCounts` 逐键相等，且三组和 == 132。

## 4. 13 个哨兵的账与稀薄字段

| 来源 | 数量 | 说明 |
| --- | --- | --- |
| `secondary` | 5 | 唯一非 200 例 `b01-tloc`（400 INVALID_INPUT），无 `result`，5 路径全哨兵。 |
| `draconic` | 6 | `b02/b05/b07/b10/b11/b12` 的 `result.conjunctions` 为空，`conjunctions[0].orb` 不可解析。 |
| `zodiacalrelease` | 2 | `b02-l0` 的 `zr[0]` 只有 `sign/level/date/days` 四键、**没有 `sublevel`**（末段截断形态），故 `zr[0].sublevel[0].sign`/`days` 落哨兵；其余 27 例齐全。 |

与 `docs/parity/2026-10-22-conclusion-assertions.md` 的「5 个稀薄 kind」（`liureng-gods`/`profection`/`solararc`/`synastry`/`zodiacalrelease`）对齐说明：

- 稀薄的含义是「result 里缺该技法专属结论字段」（响应结构问题），不是「断言缺失」。本门禁对它们逐例执行：`liureng-gods` 12 例、`profection` 16、`solararc` 16、`synastry` 12、`zodiacalrelease` 28，哨兵仅 `zodiacalrelease` 的 2 个。
- 该结论不变：要提升这 5 个 kind 的结论覆盖得先扩 `result`（改契约/引擎），加测试无解。
- `qimen` 的「模式相关稀薄」已修：同一 kind 下 `year`/`golden` 的 `selected` schema 与其余三种不同，已由 spec 的「按 mode 路径组」覆盖（year 取 `selected.年家` + sections 年家行；golden 取 `selected.局/星/神/年家` + sections 九宫行），240 个哨兵归零；分组例数同时被断言，防止某组 case 悄悄消失。

## 5. 测试实现与失败信息

- 测试：`rust/server-rs/tests/conclusion_assertions.rs:462` `all_golden_cases_match_frozen_conclusions`；常量 `:34-42`（`ALL_CASES_PATH/ALL_CASES=779/ALL_CASE_ROWS=3675/ALL_MISSING_VALUES=13/ALL_NON200_CASES=1/ALL_SENTINEL/ALL_REPLAY_TODAY=(2026,10,19)`）。
- 多 schema 支持：冻结件 kind 带 `selector`/`groups`/`groupCounts` 时，测试用 `resolve(&gc["request"], selector)` 逐例选组（取不到记 `default`），按该组路径比 `values`，并断言 `groupCounts` 与实测分组数逐键相等、分组和 == 例数；单 schema kind 若出现 `group`/`groupCounts` 直接 panic（防止 schema 悄悄混用）。
- 复用旧辅助：`resolve` :82、`value_eq` :101、`canon` :118、`record_failure` :147、`report` :174；金标解压 `load_gz` :56。
- 回放日固定 `(2026,10,19)`（与 `bff_goldens.rs` 的 `REPLAY_TODAY` 同值）：kintaiyi 等 legacy 计算会把「今天」烙进结果，不能取 `generatedAt` 的运行时日期。
- 三类失败信息（均带 kind / caseId / 字段路径 / 期望 / 实际，最多 20 条）：
  - 字段值不符：`kind=bazi case=b01 :: result.bazi.fourColumns.year.ganzi`（负例实测）；
  - 状态不符：路径记为 `<status>`；
  - 非 200 错误码不符：路径记为 `<error.code>`。
- 打印：每 kind 一行 `{kind}: {passed}/{cases} missing={n}`（多 schema kind 追加 `groups={...}`），末行 `all-cases: 779/779 例通过，3675 个字段，13 个哨兵`。
- 本轮实测（qimen 分组后）：`all_golden_cases_match_frozen_conclusions ... ok`，同二进制 5 tests **176.65s**；`.artifacts/conclusion-assertions-all-report.json` totals = `{cases:779,passed:779,values:3675,missing:13}`，qimen = `{cases:132,passed:132,missing:0,groups:{default:84,golden:24,year:24}}`。

负例实测（改坏 qimen golden 分组的一个冻结值后）：

```text
all-cases: 778/779 例通过，3675 个字段，13 个哨兵
thread 'all_golden_cases_match_frozen_conclusions' panicked at rust\server-rs\tests\conclusion_assertions.rs:175:5:
全用例结论断言 失败 1 条（最多打印 20）:
kind=qimen case=b01-golden-chaibu-转盘 :: result.selected.局
    期望: "__CORRUPTED__"
    实际: "陽遁丙寅日"
test result: FAILED. 0 passed; 1 failed; 0 ignored; 0 measured; 4 filtered out; finished in 179.45s
```

该负例同时证明「分组路径」真的被执行：bazi 首例路径已不再出现在本轮断言里，失败点落在 golden 组的 `selected.局`。还原方式：重跑 `node scripts/conclusion-assertions/emit-expected-all.mjs`，sha256 回到 `a2808dd38caba3b59e195ab63ab015421b66b8eacdb1c764166ea9352d3296ef`。

## 6. m0.sh 影响

- `scripts/ci/m0.sh` 的 conclusion_assertions 步骤命令不变（`cargo test ... --test conclusion_assertions`），同一二进制内 5 个测试；注释已写两级计数（188 条首例门禁 + 779 例全用例门禁、3675 字段、13 哨兵、1 非 200、qimen 三组 84/24/24）。
- m0 新增下一步 `tarot_conclusions`（塔罗 oracle 门禁，详见 `docs/parity/2026-10-23-tarot-and-qimen-schema-gate.md`）；与本步骤共用 server-rs 的 dev-deps 目录，不重复编译引擎。
- 时长：全量 5 tests 实测 **176.65s**（其中全用例测试 >60s，旧版约 15s），比旧版多约 160s；CI 建议保留编译缓存，或把全用例测试拆为 `--test conclusion_assertions_all` 供夜间跑（未做，避免本次扩大改动面）。
- dev-deps 仅 server-rs 侧新增 `horosa-tarot`（tarot 门禁用；纯 path 依赖，不进二进制）；conclusion 测试仍只用 flate2、serde_json、horosa-contract；引擎调用走 `horosa_server::calculate_at`，与 bff_goldens 相同路径。

## 7. 重录/更新流程

```bash
# 1) 金标或 spec.json 变更后重新冻结（会改 expected-all.json / expected.json，需 review diff）
node scripts/conclusion-assertions/emit-expected-all.mjs
node scripts/conclusion-assertions/emit-expected.mjs        # 旧 188 条门禁也要重跑
# 2) 校验冻结件与当前金标一致（可接 CI；漂移 exit 1）
node scripts/conclusion-assertions/emit-expected-all.mjs --check
# 3) Rust 门禁
export PATH="$HOME/.cargo/bin:$PATH"
cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions
# 4) 全量结构门禁（若也改了金标）
cargo xtask verify-goldens
```

- 新增/删除金标用例：`cases` 数量与 id 序列随之变化，测试的面积常量（`ALL_CASES`/`ALL_CASE_ROWS`/`ALL_MISSING_VALUES`/`ALL_NON200_CASES`，`:35-38`）与 m0 注释必须同步，否则测试红——这是刻意的「面积漂移」告警。
- 新增 kind：先在 `spec.json` 加路径，再跑两个 emit；`lingqijing` 仍无 BFF 金标，走 `EXPECTED_WITHOUT_GOLDEN` 白名单与 `lingqijing_conclusions_match_reference_oracle`。
- 新增「同一 kind 多 schema」：spec 条目改对象 `{selector, default, groups}`；emit 会强校验每个 group 至少有 1 例命中、每条路径在该组至少解析成功 1 次（路径写错立刻报错，不落成静默哨兵），Rust 侧再断言分组面积；旧 `emit-expected.mjs`/`build.mjs`/`verify.mjs` 只取 `default`，`expected.json` 字节不变（已实测 `cmp` 一致）。
- 新增非 200 例：emit 会要求 `response.code` 非空字符串，测试自动比对 status+code；若新例 `response` 连 code 都没有，emit 直接报错（不静默）。

## 8. 遗留与风险

1. **运行时长**：全用例测试 >60s（整套 176.65s），m0 的结论步骤从约 15s 涨到约 3 分钟；若要压缩，建议夜间任务跑全用例、m0 只跑旧 188 条（需拆测试文件，本次未拆以免影响「一套命令」的可复现性）。
2. **分组是声明式的**：qimen 的 mode→组映射写在 spec.json 的 `groups` 键里，不是从响应 schema 自动推断；新增/改名 `qimenMode` 时 emit 的「每组至少 1 例 + 每条路径至少 1 次解析」守卫会红，但需要人工改 spec。若未来出现第三种 schema 而忘记加组，它会静默落回 default 并产生哨兵——哨兵总数面积断言会变红，算兜底但报错信息不如显式组清晰。
3. **13 哨兵 ≈ 0.35%**（13/3675）的字段-例组合只断言「仍然缺失」；这防「字段悄悄出现又消失」的漂移，但不验证这些组合的语义正确性。
4. **只断言结论字段**：status+code+spec 路径，不做完整响应比对；完整 779 例响应等值仍由 `bff_goldens.rs`（`cargo xtask verify-goldens`）承担，两者互补。
5. **冻结件需纪律**：金标重录后忘记跑 emit 会红；反过来「先改期望值让它绿」也能过 review，需 review diff 时重点看 values 变化是否符合重录原因。
6. **lingqijing/tarot 不在本门禁**：`lingqijing` 无 BFF 金标（旧测试 6 条 + `lingqi_engine` 8 测试 + `scripts/parity/lingqi-ref.mjs` 对拍）；`tarot` 不在 CATALOG，已由独立的 `tarot_conclusions` 门禁覆盖（crate 内 oracle 429 抽牌 + 290 洗牌 + 29 legacy，见 `docs/parity/2026-10-23-tarot-and-qimen-schema-gate.md`）。

## 9. 修订记录

| 日期 | 变更 | 冻结件 |
| --- | --- | --- |
| 2026-10-23（task-34） | 首版：每 kind 首例断言扩到全 779 例，qimen 240 哨兵记为遗留 | `210331` B / sha256 `3f7d3322…` / 253 哨兵 |
| 2026-10-23（task-40） | spec 引入 mode 路径组（qimen），240 哨兵归零；emit/build/verify 兼容对象 spec；新增 tarot_conclusions 门禁；负例改打 golden 组 `selected.局` | `216803` B / sha256 `a2808dd3…` / 13 哨兵 |
