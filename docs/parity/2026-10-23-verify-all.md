# verify-all：一条命令跑完全部本地验证

> 入口 `node scripts/ci/verify-all.mjs`（零依赖 node 22，13 条门禁）· 报告 2026-10-23
> 环境：Windows + node v22.20.0 + JDK 17 + VS2022 link.exe；cargo 在 `~/.cargo/bin`（不在 PATH，脚本自解析）

## 1. 与 m0.sh 的分工

- `scripts/ci/m0.sh` = CI 硬门：少而重，含 web typecheck/build（可选 4474 测试），全绿才放行。
- `scripts/ci/verify-all.mjs` = 本地总览：全而杂，外加 m0 没有的 d-run / payment-parity / shadow-parity / cloud-smoke。
- verify-all 只编排，不改任何门禁脚本内部逻辑；新增门禁先加进 `GATES`，再决定是否进 m0。

## 2. 三分钟版（默认档，实测 13.9s）

实测 `node scripts/ci/verify-all.mjs` → **13 条 · PASS 10 / SKIP 3 / FAIL 0 · 13.9s**。

- 静态 7 条（gen-openapi、gen-ts-client、schema-parity、cloud-spring-shape、technique-dod、renderer-dod、alignment-scorecard）：0.1–1.8s
- 参考工程 d-run（`DPHASE_REF`）：1.2s；JDK+mvn payment-parity：7.5s（首跑 28.2s，Maven 冷启）
- 起栈 shadow-parity：默认 SKIP；端到端 cloud-smoke（cloud-node 单进程自挑空闲端口）：1.3s
- 慢门 verify-goldens、conclusion-assertions：默认 SKIP

## 3. 全量版（`--slow`，实测 422.6s ≈ 7 分钟）

- `verify-goldens` **379.2s** PASS：1,168/1,168 例、39 kind（`cargo run -p xtask --offline -- verify-goldens`）。
- `conclusion-assertions` **393.3s** PASS：1,168 例 × 冻结字段（`cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test conclusion_assertions`）。
- 冷 target 首次 +3~5min（编译）。首次并行链接偶发 `LNK1104`（link.exe 抢 `%TEMP%\lnk{GUID}.tmp`）：这两条各带一次自动重试，成功时备注写「LNK1104 重试 1 次后通过」。

## 4. SKIP 语义表（SKIP 不是绿：只表示这台机器上没验证）

| 门禁 | 为什么 SKIP | 解锁方式 |
| --- | --- | --- |
| shadow-parity | 需同时起 Spring 8088 + 旧核心 + Node 候选 8091 | 起栈后自动真跑；`HOROSA_SHADOW_PARITY=1` 强制 |
| cloud-smoke | 缺 `scripts/e2e/cloud-smoke.mjs` / 语法未闭合（node --check 不过） | 脚本在树上即真跑（已落地，本机 PASS） |
| verify-goldens · conclusion-assertions | 慢门，默认档不跑 | `--slow` |
| renderer-dod | 参考工程不在本机（脚本自己打印 SKIPPED） | `RENDERER_DOD_REF_ROOT` 指向参考树 |
| d-run | 有族缺参考工程（脚本如实记 SKIP） | `DPHASE_REF` 指向参考 astrostudyui/src |
| payment-parity | exit 2 = 环境缺失（mvn/JDK 不可用） | `PARITY_MVN` 指定 mvn 路径 |

## 5. 用法 / 退出码 / 机读报告

```bash
pnpm verify          # 默认档；pnpm verify:slow 等价 --slow
node scripts/ci/verify-all.mjs --only=technique-dod,renderer-dod   # 单条快速迭代
node scripts/ci/verify-all.mjs --json=.artifacts/verify-all.json    # 机读报告
node scripts/ci/verify-all.mjs --help                               # 列 13 条门禁
```

退出码：`0` = 无 FAIL（含全 SKIP）；`1` = 至少一条 FAIL；`2` = 参数错 / 未知门禁名。
JSON：`{tool,node,slow,only,startedAt,finishedAt,durationSeconds,exitCode,summary,gates:[{name,status,seconds,cmd,desc,note,tail}]}`。

## 6. 编排护栏（只在编排层，不动门禁内部）

- **副作用还原**：`technique-dod --check` / `renderer-dod --check` 会重写自己的 `.artifacts/*.json`（内部逻辑如此）。编排层跑前快照、跑后按字节（含 mtime）还原，顺序不再互相污染。
- **假红已从源头修掉（0567f8b）**：`alignment-scorecard --check` 以前逐字符比全文，而上游产物每被重跑就刷新自身 `generatedAt`（数字没变），于是谁跑一次 dod `--check` 就把 scorecard 弄红 —— 那是把时间戳抖动当成数字漂移。现在比对前只抹 `@YYYY-MM-DDTHH:MMZ` 这一个 token，其余数字/状态/路径仍逐字符比；仅时间戳变化时输出带后缀的成功提示。负例验证：手改 22/40→23/40 仍 FAIL 并打印首个差异行。
- **不吞错**：FAIL 一律附最后 12 行非空输出；FAIL 文案优先取脚本自己的 `FAIL ...` 行（stdout/stderr 都看）。
- **残留副作用**：直接跑 `node scripts/audit/technique-dod.mjs`（绕过本编排）会把产物 ts 推到当前时刻；现在不再弄红 scorecard，但盘上记分卡的时间列会显旧，跑一次 `--write` 即刷新。

## 7. 当前树上的红

**无**。2026-10-23 复跑：13 条 · PASS 10 / SKIP 3 / FAIL 0 · 13.9s；`--slow` 档 verify-goldens 1,168/1,168、conclusion-assertions 全绿。
3 条 SKIP 见 §4，均需外部栈或慢门开关，不代表通过。
