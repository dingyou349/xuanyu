# lingqijing 金标探针（D0 legacy 栈实测）

日期：2026-10-22（本机时间 2026-10-22T16:09Z 录制，Asia/Shanghai 2026-10-23 00:08 复核）
执行：teammate `apps-deploy`（task-13，只读探针）；仓库脚本一行未改，`rust/server-rs/tests/goldens/` 未被触碰。
产物目录：`.artifacts/lingqijing-probe/`

## 1. 一句话结论

`lingqijing` **不能**用 `scripts/generate-bff-goldens.py` 录制，因为 legacy Spring BFF 根本没有这个 kind：`GET /api/v1/modules` 只返回 39 条（不含 `lingqijing`），`POST /api/v1/charts/calculate {kind:"lingqijing"}` 直接 400 `INVALID_INPUT`。
因此本项走 **(a) 参考 JS 对拍**（并对 BFF-golden 层明确标 N/A）；且在动手前必须先修一个**当前真实断裂**：Rust 引擎的源码金标测试 `include_str!` 指向不存在的文件（见 §6.3）。

## 2. 环境与前置状态（实测）

- 核心指纹（`.runtime/active-core.json`）：`90269b7e14cece298898d9c408e8f687feba5ae0a9a0bc04cb055cc1936dbc30`；`.runtime/core/<fp>/manifest.json` 的 `importedAt`=`2026-10-01T16:04:02Z`，`files` 含 `java/horosa-core.jar` size=337017374、sha256=`2c91df83…`。
- 启动入口 `scripts/start-local.ps1`（154 行）：4 个组件、4 个固定端口。
  - `:15` 默认 jar `backend\target\local-runtime\build\horosa-mobile-backend.jar`（实测存在，103029578 字节）
  - `:49-52` 端口 `19089,19099,8088,5173` 任一占用即抛 `Port already in use`
  - `:101` `HOROSA_CHART_PORT=19089`；`:113-122` `HOROSA_CORE_URL=http://127.0.0.1:19099`、`HOROSA_CORE_PYTHON_URL=http://127.0.0.1:19089`、`HOROSA_CORE_VERSION=active.fingerprint`、`HOROSA_CORS_ALLOWED_ORIGINS=https://appassets.androidplatform.net,https://horosa.local,http://127.0.0.1:5173`
  - `:105` core-python：`python\python.exe -X utf8 scripts/core-runner.py --snapshot <snap> --workspace <ws> --port 19089`
  - `:106-108` core-java：`spacex.astrostudyboot.AstroStudyProgram --server.port=19099 --astrosrv=http://127.0.0.1:19089`
  - `:126` api：`java -jar <jar> --server.address=127.0.0.1 --server.port=8088`；`:128-138` vite `--port 5173 --strictPort`
  - 没有「只起 core+api、不起 web」的开关；探针因此顺带起了 vite（不影响金标，只占 5173）。
- 本次实测 PID：8088=44636、19089=18808、19099=28128、5173=26684；日志 `.data/logs/<name>.out.log|err.log`，进程记录 `.data/owned-processes.json`，停止入口 `scripts/stop-local.ps1`。

## 3. 可复制命令（全部只读，未改仓库脚本）

```powershell
# 1) 起 legacy 栈（-SkipBuild 复用已构建 jar；首次勿在短超时任务里起，父进程被杀会带走整棵树）
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\start-local.ps1 -SkipBuild -SkipCoreVerification

# 2) 健康 + kind 目录
curl.exe -sS http://127.0.0.1:8088/api/v1/health
curl.exe -sS -o .artifacts\lingqijing-probe\modules.json http://127.0.0.1:8088/api/v1/modules

# 3) 直接点 lingqijing（对照组：geomancy）
curl.exe -sS -o .artifacts\lingqijing-probe\probe-calculate-lingqijing.json -X POST http://127.0.0.1:8088/api/v1/charts/calculate ^
  -H "Content-Type: application/json" -d "{\"kind\":\"lingqijing\",\"name\":\"golden-lingqijing-b01\",\"params\":{\"date\":\"1990-01-01\",\"time\":\"12:00:00\"}}"

# 4) 用仓库录制器（OUT 被重定向到 .artifacts，仓库脚本不改）
python -X utf8 .artifacts\lingqijing-probe\record.py lingqijing   # 预期失败
python -X utf8 .artifacts\lingqijing-probe\record.py nongli       # 对照：预期成功
python -X utf8 .artifacts\lingqijing-probe\compare.py             # 与 repo 金标逐字节比对

# 5) 收尾
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\stop-local.ps1
```

重定向手法（`.artifacts/lingqijing-probe/record.py`）：`importlib.util.spec_from_file_location` 加载 `scripts/generate-bff-goldens.py`（其 `main()` 在 `__main__` 保护内，不会自动执行）→ `mod.OUT = .artifacts/lingqijing-probe/goldens` → `mod.main()`。因 `generate-bff-goldens.py:31` 的 `OUT` 是模块级常量且**没有 `--out` 参数**，这是不修改仓库脚本的唯一办法。

## 4. 实测输出（逐条可核对）

| 请求 | 结果 | 证据 |
| --- | --- | --- |
| `GET /api/v1/health` | 200 | `{"status":"UP","coreVersion":"90269b7e…dbc30","apiVersion":"v1","coreConfigured":true}`（.artifacts/lingqijing-probe/health.json） |
| `GET /api/v1/modules` | 200，15202 字节，**39 条 kind** | 见 .artifacts/lingqijing-probe/modules.json；kinds 全表 39 个，**无 lingqijing** |
| `POST /api/v1/charts/calculate` kind=lingqijing | **400** | `{"message":"请求参数不正确","code":"INVALID_INPUT"}`（44 字节，.artifacts/lingqijing-probe/probe-calculate-lingqijing.json） |
| 同端点 kind=geomancy（对照） | 200，154062 字节 | 正常盘面（.artifacts/lingqijing-probe/probe-calculate-geomancy.json） |
| `record.py lingqijing` | 退出码 1 | stdout：`unknown kinds: ['lingqijing']`，卡在 `generate-bff-goldens.py:230-235` 的 catalog 校验，**未发出任何 POST** |
| `record.py nongli`（对照） | 退出码 0 | `{"kind":"nongli","cases":12,"status":{"200":12},"deterministic":true}` |

对照 diff（`compare.py`）：

- 录到 `nongli.json.gz`：cases=12、全 200、deterministic=True、fingerprint `90269b7e14ce`、81447 字节。
- 与 repo `rust/server-rs/tests/goldens/nongli.json.gz` 的 cases（规范化 JSON 的 sha256）**完全相等**；`coreFingerprint` 相等。
- 差异仅 `generatedAt`：repo `2026-10-19T15:20:47.370798+00:00` vs 本次 `2026-10-22T16:09:47.523468+00:00`。
- 含义：legacy 栈本身是**可复现**的，录制器今天仍能逐字节重放 3 天前录的金标。阻塞点纯粹是「legacy BFF 没有 lingqijing 这个 kind」，不是环境或工具问题。

## 5. 录制器为什么拒绝 lingqijing（源码链路）

1. `scripts/generate-bff-goldens.py:223-226` 先 `GET /api/v1/health` 且要求 `coreConfigured`（本次为 true）。
2. `:227-229` `GET /api/v1/modules` 取 catalog；`:230-235` 若 `--kinds` 里有不在 catalog 的项 → `raise SystemExit(f"unknown kinds: {sorted(unknown)}")`。这就是本次的唯一失败点。
3. `:240-259` 只会 `POST /api/v1/charts/calculate`（body `{kind,name,params}`），**没有**按 archetype endpoint（`/lingqijing/pan` 之类）录制的分支。
4. `:102-162` `cases_for(kind)` 对 `lingqijing` 没有特判 → 即使放开 catalog 闸门，也只会退化成 `:162` 的 12 个默认出生样例；而 `lingqijing` 的输入域是 `{counts|faces|seed|seedMode,date,time}`（`rust/horosa-qimen/src/lingqi_engine.rs:154-199`），12 个「出生样例」并不能覆盖棋面/种子/手掷三条路径。
5. 结论：**不要**改录制器去支持 lingqijing（拿不到 legacy 真值，改了也只能录到 400）。

## 6. lingqijing 的三重缺口（这是本报告最重要的部分）

### 6.1 legacy 侧：完全没有实现

- `backend/src` 全目录 grep `lingqijing` = 0 命中；grep `lingqi|灵棋` = 0 命中。
- 运行期证据：`/api/v1/modules` 不含该 kind；`/charts/calculate` 返回 `INVALID_INPUT`（见 §4）。

### 6.2 新契约/Rust 侧：有实现、有独立端点

- `rust/horosa-contract/src/lib.rs:258` `module("lingqijing", true, "/lingqijing/pan", &[])`（在 40 条 CATALOG 中）。
- `rust/horosa-contract/src/lib.rs:784` `| "lingqijing"`（calculate 分派允许表）；`:798` `"lingqijing" => horosa_qimen::lingqi_engine::compute_lingqi(&v.params)`。
- `rust/horosa-service/src/lib.rs:516` `| "lingqijing/pan"`；`:537-538` `if endpoint == "lingqijing/pan" { horosa_qimen::lingqi_engine::compute_lingqi(&params) }`；注释 `:536` 说明与 Tauri `universal_backend_rpc("lingqijing/pan")` 共用同一引擎。
- 即：**实现齐全，缺的只是"独立真值"**。

### 6.3 源码金标测试当前编译不过（真实缺口，必须先修）

- `rust/horosa-qimen/src/lingqi_engine.rs:200-205`：`#[cfg(test)] mod tests { fn original()->Value { serde_json::from_str(include_str!("../test-data/lingqi-original-oracle.json")).unwrap() } }`
  → 解析到 **`rust/horosa-qimen/test-data/lingqi-original-oracle.json`**。
- 该文件**既不在磁盘也不在 git**：`Test-Path` 为 False；`Get-ChildItem -Recurse -Filter lingqi-original-oracle.json` 全仓只命中 `web\src-tauri\test-data\lingqi-original-oracle.json`；`git ls-files | Select-String lingqi` 无 `rust/horosa-qimen/test-data/*`。
- 而 oracle 的**权威生成器**写的是另一个路径：`scripts/import-lingqi-original.mjs:103` `const oracle = path.resolve(root, '../web/src-tauri/test-data/lingqi-original-oracle.json')`（`:104-105` 写入 `{generatedAt, seededCases, structuralCases, timeCases, wuCases, verseCases}`）。
- 影响：`cargo test -p horosa-qimen` 会在测试目标编译期报 `couldn't read ../test-data/lingqi-original-oracle.json`；**生产构建不受影响**（同文件 `:9` 的 `include_str!("lingqi_gua_source.json")` 指向 `rust/horosa-qimen/src/lingqi_gua_source.json`，git 已跟踪）。
- 说明：本条为静态证据（`include_str!` 是编译期展开 + 文件缺失 + `Cargo.toml` 无 `build.rs`），未跑 `cargo test`（只读约束）。

### 6.4 现存的 5 个 lingqijing 测试（修好 6.3 即可运行）

`rust/horosa-qimen/src/lingqi_engine.rs`：`:207` `all_125_original_gua_and_sancai_match`、`:221` `reference_js_sha256_mulberry_casts_match_all_seeds`、`:230` `original_manual_coin_positions_survive_even_for_identical_counts`、`:240` `original_verse_splitting_wu_day_and_time_seed_oracles`、`:262` `manual_time_and_missing_settings_have_defined_behavior`。
配套 125 条原文语料：`rust/horosa-qimen/src/lingqi_gua_source.json`（`:9` include_str + `:7-11` `corpus()` 断言 125 条）。

## 7. 结论：三选一 → 选 (a)，并对 BFF-golden 层标 N/A

| 选项 | 判定 | 依据 |
| --- | --- | --- |
| (a) 参考 JS 对拍，Node 跑 `lingqiCast/` 固定用例生成期望值，与 Rust `lingqijing` 比对 | **推荐（作为 D2 采集器）** | legacy 无真值（§6.1）；参考实现完整且已存在导出函数；项目里已有先例与工具链（§7.1、§7.2） |
| (b) 标 N/A 并写明「legacy 核心无此 kind，参考真值在前端 JS」 | **正确但要成对使用** | N/A 只对 BFF-golden 层成立（§4）；不能据此认为 lingqijing 已验证（§6.3 当前测试跑不起来） |
| (c) 另建采集器 | **不必要** | 采集器已存在：`scripts/import-lingqi-original.mjs:103-105` 生成 oracle；`web/src-tauri/test-data/lingqi-original-oracle.json`（git 跟踪）就是它的产物 |

### 7.1 参考实现（Lead 提供的参考工程，已核实）

目录 `…\Horosa-Web-App-comprehensively-improved-Windows\local\workspace\Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c\astrostudyui\src\components\lingqi\`：

| 文件 | 字节 | 作用 |
| --- | --- | --- |
| `LingQiMain.js` | 30449 | 主组件/交互流程（首进入 counts:null, faces:null，不预掷） |
| `core/lingqiCast.js` | 6738 | 算法核心：`:24 castLingqi`、`:45 facesFromCounts`、`:56 computeTimeSeed`、`:75 resolveLingqiSeed`、`:94 pairRelation`、`:103 sanCaiOf`、`:128 isWuDay`、`:139 splitVerse`，常量 `:85 SHU_XING`、`:86 SANCAI_ROLES` |
| `lingqiSnapshot.js` | 7246 | 快照/恢复 |
| `data/lingqiJing.js` | 101563 | 125 条原文语料（对应 rust `lingqi_gua_source.json`） |
| `data/lingqiT2S.js` | 12068 | 繁简映射 |
| `data/lingqiRitual.js` | 2439 | 仪轨文案 |
| `__tests__/lingqiCast.test.js` / `lingqiData.test.js` / `lingqiSnapshot.test.js` / `lingqiStress.test.js` | 5920 / 6065 / 5828 / 8353 | 现成用例（可直接抽成固定 case 表） |

Rust 侧函数一一对应（`rust/horosa-qimen/src/lingqi_engine.rs`）：`:50 faces_from_counts`、`:55 cast_lingqi`、`:72 san_cai_of`、`:95 is_wu_day`、`:103 split_verse`、`:123 time_seed`、`:138 seed_as_js`、`:145 requested_seed`、`:154 compute_lingqi`。**对拍口径清楚：按 seed / counts / faces / seedMode+date+time 四类输入各取固定用例，比较 counts、faces、index、name、yaoci、sanCai。**

### 7.2 已有真值记录（可直接引用，不必重做）

- `docs/parity/2026-10-10-lingqi-tarot-source-golden.md:14-15`：原文卦辞 125/125 键覆盖；SHA-256 种子 + Mulberry32 用「126 组真实独立 JS 种子逐位对照」。
- 同文档 `:24-25`：`lingqiJing.js` SHA-256 `738d8255a64805ea42964d4f5c28a357650fa0f8be9a126e43790e086c3d5e43`；`lingqiCast.js` SHA-256 `25f50600433ebd32b1295262e85cdb0bfc07c062f0b463cbb915ba481b1fae6d`。
- `docs/parity/2026-10-10-starque-rust-comprehensive-audit.md:111`：旧清单把 `lingqijing` 归为「返回硬编码/局部时间字符串生成数据」——已被 2026-10-10 的源码金标推翻，该行是过期描述，勿再引用。

## 8. 对 20 条 MISSING 端点的启示

出处：`docs/parity/2026-10-22-golden-coverage-audit.md:12`（旧 BFF 端点 162 条 → GOLDEN 21 / MISSING 20 / NATIVE 11 / NATIVE-ALIAS 16 / N/A 94）、清单在 `:174-197`、判读在 `:199-201`。

1. **两种「缺」要分开**：`lingqijing` 属于「legacy 无 kind、新契约有实现」（§6.1-6.2）；MISSING 20 里 14 条属于「legacy 有端点、新契约无 kind」（`/calc/*` 4 条、`/predict/pd*` 4 条、`/predict/persianchart`、`/predict/givenyear`、`/gua/desc`、`/gua/meiyi`、`/common/pithy`、`/astroextra/planetreturn`，见 `:199`）。前者要「建真值」，后者要「先决定要不要进契约」。
2. **kind 级金标永远覆盖不了端点级语义**：录制器只 POST `/charts/calculate`（`generate-bff-goldens.py:240-259`），所以端点级差异（如 `/astroextra/returns` 与 `solarreturn`+`lunarreturn` 的拼装、`/common/naying` 与 `bazi.fourColumns.*.naying` 的字段形状）没有真值来源。这 6 条「可挂到 kind」的条目（audit `:178,184,194-197`）只能算**语义冗余**，不是对齐证明。
3. **「有实现」≠「已对齐」**：`/predict/pd` 在 Rust 已有端点（`rust/horosa-service/src/lib.rs:91`，audit `:200`），但契约无 kind、金标无文件——和 lingqijing 同一类悬空实现，最容易被误判为已完成。
4. **BFF 金标的语义边界要写进文档**：它证明的是「Rust 输出 == 旧 Spring+内核快照输出」，不是「算法正确」。lingqijing 这种 legacy 无实现的技法，真值必须来自原始 JS/古籍，层级高于 BFF 回放（本项目已有 qimen 的 oracle 传统：`rust/horosa-qimen/test-data/qimen-*.json` 13 个源金标文件）。
5. **20 条 MISSING 的正确处置建议**：6 条补「kind 语义归属 + 字段形状断言」；14 条逐条决策（进契约 / 明确下线 / 标 N/A 并写原因），不要留在「MISSING」状态——它看起来像待办，实际是未决策。

## 9. 建议的后续动作（供 D2 排期，本报告未改任何代码）

1. **修 6.3**（最小改动）：把 `web/src-tauri/test-data/lingqi-original-oracle.json` 复制/软链到 `rust/horosa-qimen/test-data/`，或把 `rust/horosa-qimen/src/lingqi_engine.rs:204` 改为 `include_str!("../../web/src-tauri/test-data/lingqi-original-oracle.json")`；改完跑 `cargo test -p horosa-qimen lingqi`（应 5/5 通过）。
2. **补 kind 级对拍（选 a）**：用参考 `core/lingqiCast.js` 的 4 个 `__tests__` 提炼固定 case 表，Node 侧生成 JSON，Rust 侧新增一个 `tests/lingqi_source_golden.rs` 回放（**不要**塞进 `bff_goldens.rs` 的 `MIGRATED`，语义不同）。
3. **契约层**：`rust/horosa-contract/src/lib.rs:252` 注释写「39 条」，实际 CATALOG 是 40 条（`:253-298`，含 `:258 lingqijing`、`:290-295 zodiacalrelease`）——注释过期，顺手修正。
4. **测试层**：`rust/server-rs/tests/bff_goldens.rs:166-168` 只断言「MIGRATED 里的 kind 必须有金标文件」，反向（CATALOG 里的 kind 必须有真值来源）无断言 → lingqijing 这种会被静默跳过。建议加一条显式 `EXPECTED_WITHOUT_BFF_GOLDEN = ["lingqijing"]` 白名单，或加断言覆盖 CATALOG−MIGRATED。
5. **文档层**：本文件 §7 可并入 `docs/parity/2026-10-22-golden-coverage-audit.md` 的 lingqijing 行，避免两份口径。

## 10. 产物清单（`.artifacts/lingqijing-probe/`）

| 文件 | 内容 |
| --- | --- |
| `probe-prereq.ps1` / `probe-env.ps1` | 前置（snapshot、jar、端口空闲）与环境（node/python）探针 |
| `probe-state.ps1` / `probe-goldens.ps1` | `.data/owned-processes.json` 遗留进程核查；repo 金标目录清点（40 个 `*.json.gz` = 39 kind + modules-catalog；+SUMMARY.json） |
| `probe-api.ps1` / `probe-calculate.ps1` | health/modules/calculate 三个请求 |
| `health.json` / `modules.json` | §4 的原始响应（modules.json 15202 字节，39 条） |
| `probe-calculate-lingqijing.json` / `probe-calculate-geomancy.json` | 400 与 200 的对照原始体 |
| `record.py` / `compare.py` | §3 的重定向录制器与 diff 工具（仓库脚本未改） |
| `goldens/nongli.json.gz`、`goldens/modules-catalog.json.gz`、`goldens/SUMMARY.json` | 对照组重录产物（nongli 81447 字节，cases 与 repo 金标逐字节一致） |

## 11. 限制与未做

- 未跑 `cargo test` / 未编译 Rust（只读约束）→ §6.3 为静态证据，高置信但未经编译器确认。
- 未验证 Rust `/api/v1/charts/calculate kind=lingqijing` 的实际输出（需要 `server-rs` 构建）。
- 未改 `rust/server-rs/tests/goldens/`、未改 `scripts/generate-bff-goldens.py`、未 git add/commit（工作树脏项与本次无关）。
- legacy 栈为临时启动，探针结束后已由 `scripts/stop-local.ps1` 停止并核对 8088/19089/19099/5173 端口释放。
